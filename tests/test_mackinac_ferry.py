import sys
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import mackinac_ferry as ferry
import mackinac_timetables as timetable


class Pages:
    def __init__(self):
        self.html = {
            "": "November 2, 2030 – April 21, 2031",
            "tickets": """Summer Fast Ferry April 22 - October 31, 2031 Mackinaw City &amp; St. Ignace
                Summer Classic Ferry May 22 - September 5, 2031 St. Ignace only""",
            "winter-rates": """
                Adult round trip <span class="original-price"><span>$99.99</span></span> $47.50
                Child (5-12) round trip $34 Children under 4 ride free. Booking fee
                Military rates Adult round trip $36 Child (5-12) round trip $27
                Valid until 4/21/31 Bike: $20""",
            "winter-parking": """
                McGregor lot $16 day $26 overnight Daily parking: $16 Overnight Parking: $26
                Railroad lot FREE DAILY + OVERNIGHT Free for all users
                Valid through April 21, 2031""",
            "summer-ferry-rates": """
                Main Dock from April 22 – October 31, 2031
                Adult round trip | $41 Adult 1 way | $24 Child (5-12) Round Trip | $29
                Child (under 4) round trip | Free All tickets subject to booking fee
                Classic ferry service Classic Dock from May 22 – September 5 2031
                Adult Round Trip | $28 Child (5-12) Round Trip | $20
                Child (under 4) round trip | Free Subject to booking fee
                Military rates Adult round trip | $24 Child (5-12) Round Trip | $16
                Bikes (includes $2 Island fee) | $21""",
            "summer-parking": """
                Standard Parking: $11 / Day Standard Overnight Parking: $21 / Night
                Motorhome Standard Parking: $90 / Day St. Ignace parking Main Dock
                Standard Parking: $12 / Day Standard Overnight Parking: $22 / Night
                Classic Dock Standard Parking: $16 / Day Standard Overnight Parking: $26 / Night
                Valid 4/22/31 – 10/31/31""",
            "classics": "Child (5-12) Round Trip | Free",
            "ticket-options": """
                Basic Adult Roundtrip.... $41.50 during the 2031 season
                Basic Child Roundtrip (Ages 5-12).... $26 during the 2031 season
                Enhanced Adult Roundtrip.... $59 No charge for young passengers under 5
                Military Rates: Adult $24 and Child (5-12) $16 Non E-Bike Transportation.... $22
                Day Parking Pass valid for any day from April 22 through October 30, 2031
                St. Ignace DAY Parking Pass.... $18 St. Ignace Overnight Parking $50/$75 or $29""",
            "travel-faqs": "Round trip ticket for travel for $22 There will be a $2.50 booking fee per ferry ticket",
            "st-ignace-parking": "Standard Overnight Lot Parking ($29/night) St. Ignace day parking ($18)",
        }

    def page(self, operator, slug):
        if slug not in self.html:
            raise OSError("simulated operator outage")
        return ferry.Page(self.html[slug].encode())


class TestMackinacFerry(unittest.TestCase):
    def setUp(self):
        self.source = Pages()

    def test_season_rollover_and_new_prices(self):
        a = ferry.arnold_rates(self.source, "winter-stignace")
        self.assertEqual((a["start"], a["end"]), ("2030-11-02", "2031-04-21"))
        self.assertEqual((a["adult"], a["kid"], a["dayPark"], a["freeLot"]), (47.5, 34, 16, True))
        s = ferry.shepler_rates(self.source, "stignace")
        self.assertEqual((s["adult"], s["fee"], s["nightPark"], s["bike"]), (41.5, 2.5, 29, 22))
        self.assertEqual((s["start"], s["end"]), ("2031-04-22", "2031-10-30"))
        for key, amount in [("arnold-mackinaw", 11), ("arnold-stignace", 12), ("classic-stignace", 16)]:
            r = ferry.arnold_rates(self.source, key)
            self.assertEqual(r["dayPark"], amount)
            self.assertEqual(r["childConflict"], key.startswith("classic"))
            self.assertIsNone(r["fee"])

    def test_mixed_seasons_and_conflicting_rates_are_rejected(self):
        self.source.html["winter-parking"] = self.source.html["winter-parking"].replace("2031", "2030")
        with self.assertRaises(ValueError):
            ferry.arnold_rates(self.source, "winter-stignace")
        self.source.html["ticket-options"] += " Basic Adult Roundtrip.... $49"
        with self.assertRaises(ValueError):
            ferry.shepler_rates(self.source, "stignace")
        self.source.html["summer-parking"] = self.source.html["summer-parking"].replace("10/31/31", "10/31/30")
        with self.assertRaises(ValueError):
            ferry.arnold_rates(self.source, "arnold-stignace")

    def test_change_and_heartbeat_do_not_renew_failed_reads(self):
        today = date(2031, 1, 10)
        key = "winter-stignace"
        first, _ = ferry.refresh(self.source, {}, today)
        second, _ = ferry.refresh(self.source, first, today+timedelta(days=1))
        self.assertEqual(first, second)
        third, _ = ferry.refresh(self.source, second, today+timedelta(days=4))
        self.assertEqual(third["fares"][key]["checked"], "2031-01-14")
        self.source.html["winter-rates"] = self.source.html["winter-rates"].replace("47.50", "48")
        fourth, _ = ferry.refresh(self.source, third, today+timedelta(days=5))
        self.assertEqual(fourth["fares"][key]["data"]["adult"], 48)
        del self.source.html["winter-rates"]
        offline, errors = ferry.refresh(self.source, fourth, today+timedelta(days=10))
        self.assertTrue(errors)
        self.assertEqual(fourth["fares"][key], offline["fares"][key])
        self.source.html["winter-rates"] = "New prices coming soon"
        partial, _ = ferry.refresh(self.source, offline, today+timedelta(days=11))
        self.assertNotIn(key, partial["fares"])
        self.assertIn("arnold-stignace", partial["fares"])

    def test_service_dates_are_independent_and_require_confirmed_ports(self):
        today = date(2031, 1, 10)
        self.source.html[""] += " See you in April 2031"
        data, _ = ferry.refresh(self.source, {}, today)
        self.assertEqual(data["calendar"]["arnold"]["data"]["start"], "2031-04-22")
        self.assertEqual(data["calendar"]["classic"]["data"]["end"], "2031-09-05")
        self.assertEqual(data["calendar"]["sheplers"]["data"], {"month": "2031-04"})
        del self.source.html["tickets"]
        offline, _ = ferry.refresh(self.source, data, today+timedelta(days=5))
        self.assertEqual(offline["calendar"]["arnold"], data["calendar"]["arnold"])
        self.source.html["tickets"] = "Summer Classic Ferry May 22 - September 5, 2031 Mackinaw City only"
        self.source.html[""] += " See you in May 2031"
        changed, _ = ferry.refresh(self.source, data, today)
        self.assertEqual(changed["calendar"], {})
        self.assertIn("winter-stignace", changed["fares"])

    def test_partial_refresh_does_not_merge_ticket_and_parking_seasons(self):
        today = date(2031, 1, 10)
        previous, _ = ferry.refresh(self.source, {}, today)
        self.source.html["summer-parking"] = self.source.html["summer-parking"].replace("4/22/31 – 10/31/31", "4/22/32 – 10/31/32")
        del self.source.html["travel-faqs"]
        data, _ = ferry.refresh(self.source, {}, today)
        for key, amount in [("arnold-mackinaw", 41), ("classic-stignace", 28), ("sheplers-stignace", 41.50)]:
            self.assertNotIn(key, data["fares"])
            self.assertEqual(data["tickets"][key]["data"]["adult"], amount)
        self.assertEqual(data["lots"]["arnold-mackinaw"]["data"], {
            "dayPark": 11, "start": "2032-04-22", "end": "2032-10-31"})
        del self.source.html["winter-parking"]
        self.source.html["winter-rates"] = self.source.html["winter-rates"].replace("47.50", "50")
        update, _ = ferry.refresh(self.source, previous, today+timedelta(days=1))
        self.assertNotIn("winter-stignace", update["fares"])
        self.assertEqual(update["tickets"]["winter-stignace"]["data"]["adult"], 50)
        self.assertNotIn("winter-stignace", update["lots"])

    def test_no_offsite_downloads(self):
        with self.assertRaises(ValueError):
            ferry.Sources().read("s", "https://www.sheplersferry.com.example.org/other.pdf", "unused")
        with self.assertRaises(ValueError):
            ferry.Sources().read("a", "http://www.arnoldtransitcompany.com/", "unused")

    def test_winter_matching_sunday_exceptions_and_am_pm_conflict(self):
        printed = """WINTER CLASSIC DOCK
November 2, 2030 - April 21, 2031
DEPART ST IGNACE   DEPART ISLAND                 DEPART ST IGNACE   DEPART ISLAND
DECEMBER 20 - DECEMBER 24
7:30 AM Monday - Saturday Only 8:30 AM
9:30 AM 10:30 PM
2:00 PM 3:00 PM
DECEMBER 25 (CHRISTMAS DAY)
NO SERVICE"""
        html = ("DECEMBER 20 - DECEMBER 24 DEPART ST. IGNACE *7:30 AM 9:30 AM 2:00 PM "
                "*DOES NOT RUN ON SUNDAY DEPART MACKINAC ISLAND *8:30 AM 10:30 AM 3:00 PM "
                "*DOES NOT RUN ON SUNDAY DECEMBER 25 (CHRISTMAS) NO SERVICE")
        with patch.object(timetable, "convert", return_value=printed):
            a, b = timetable.winter(html, b"", date(2030, 11, 2), date(2031, 4, 21))
        self.assertEqual(a["exceptSunday"], [450, 510])
        self.assertEqual(a["back"], [510, 900])
        self.assertTrue(a["conflict"])
        self.assertTrue(b["closed"])

    def test_two_port_columns_exclude_special_trips_and_pair_meridiems(self):
        def cell(y, x, text, color=1):
            return f'<text top="{y}" left="{x}" width="30" font="{color}">{text}</text>'
        grid = ('<pdf2xml><page width="918" height="1188"><fontspec id="1" color="#231f20"/>'
                '<fontspec id="2" color="#d11f27"/>')
        grid += cell(10, 20, "2031 FERRY SCHEDULE")+cell(35, 20, "DAILY DEPARTURES IN BLACK")
        for x, port in [(20, "MACKINAW CITY"), (495, "ST. IGNACE")]:
            grid += cell(60, x, "MAY 22 THROUGH SEPTEMBER 7")
            grid += cell(90, x, "LEAVE "+port)+cell(90, x+210, "LEAVE MACKINAC ISLAND")
            for y, hour, color in [(120, "6:30", 1), (140, "7:30", 1), (160, "8:00", 2)]:
                grid += cell(y, x, hour, color)+cell(y+2, x+30, "AM", color)
            grid += cell(140, x+210, "5:00")+cell(142, x+240, "PM")
        grid += "</page></pdf2xml>"
        with patch.object(timetable, "convert", return_value=grid):
            data = timetable.summer(b"", 2031, True)
            with self.assertRaises(ValueError):
                timetable.summer(b"", 2032, True)
        for port in ferry.PORTS:
            band = data["sheplers-"+port][0]
            self.assertEqual(band["out"], [450])
            self.assertEqual(band["back"], [1020])
        with patch.object(timetable, "convert", return_value=grid.replace("LEAVE ST. IGNACE", "UNKNOWN")):
            with self.assertRaises(ValueError):
                timetable.summer(b"", 2031, True)
