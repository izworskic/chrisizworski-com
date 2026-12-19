"""Refresh the Mackinac ferry planner from public, dated operator evidence.

Only numbers, ISO dates and flags enter the snapshot. Rates and timetables expire
independently. No user input, credentials or third-party services are involved.
"""
import argparse
import json
import re
import subprocess
import sys
import urllib.request
from datetime import date, datetime
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo
from xml.etree.ElementTree import ParseError

from mackinac_timetables import DAY, SPAN, month_day, require, summer, winter

HOSTS = {"a": "www.arnoldtransitcompany.com", "s": "www.sheplersferry.com"}
OUTPUT = Path("public/data/mackinac-ferry.json")
PORTS = ("mackinaw", "stignace")
USD = r"\s*\$\s*(\d{1,3}(?:\.\d{1,2})?)(?![\d.,]\d|\d)"


class Page(HTMLParser):
    # Arnold embeds a hidden, crossed-out template amount before each actual price.
    def __init__(self, raw):
        super().__init__()
        self.parts = []
        self.hidden = []
        self.feed(raw.decode("utf-8"))
        self.text = " ".join(" ".join(self.parts).upper().translate(
            str.maketrans("–—‑", "---")).split())
        self.pdf = set(re.findall(r'https://www\.[a-z]+\.com/wp-content/uploads/[\w./-]+\.pdf\b',
                                  raw.decode("utf-8"), re.I))

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "template", "del", "s") or (
                tag == "span" and ("original-price" in (dict(attrs).get("class") or "").split()
                                   or (self.hidden and self.hidden[-1] == "span"))):
            self.hidden.append(tag)

    def handle_endtag(self, tag):
        if self.hidden and self.hidden[-1] == tag:
            self.hidden.pop()

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


class Sources:
    def __init__(self, fixtures=None):
        self.fixtures = fixtures
        self.unavailable = set()

    def read(self, operator, url, filename):
        parsed = urlparse(url)
        require(parsed.scheme == "https" and parsed.netloc == HOSTS[operator]
                and ".." not in parsed.path, "unexpected operator URL")
        if self.fixtures:
            return (self.fixtures / filename).read_bytes()
        opener = urllib.request.build_opener(NoRedirect())
        req = urllib.request.Request(url, headers={"User-Agent": "ChrisIzworski-FerryPlanner/1.0 (+https://chrisizworski.com/mackinac-island/ferry-planner/)"})
        with opener.open(req, timeout=20) as response:
            raw = response.read(8_000_001)
        require(0 < len(raw) <= 8_000_000, "unexpected source size")
        return raw

    @lru_cache(maxsize=20)
    def page(self, operator, slug):
        path = slug + "/" if slug else ""
        key = (operator, slug)
        if key in self.unavailable:
            raise OSError("operator page already unavailable in this run")
        try:
            return Page(self.read(operator, f"https://{HOSTS[operator]}/{path}", operator+"-"+(slug or "home")))
        except (OSError, TimeoutError):
            self.unavailable.add(key)
            raise

    def timetable(self, operator, page, identifier):
        links = [url for url in page.pdf if "schedule" in url.lower()]
        require(len(links) == 1, "ambiguous timetable link")
        return self.read(operator, links[0], identifier), links[0].split("/")[-1]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def capture(pattern, text):
    matches = set(re.findall(pattern, text))
    require(len(matches) == 1, "missing or conflicting evidence for "+pattern[:50])
    return matches.pop()


def price(text, label, suffix=""):
    amount = float(capture(label + USD + suffix, text))
    require(0 < amount <= 150, "invalid fare")
    return amount


def season(text, prefix):
    a, b, year = capture(prefix + SPAN + r",? (20\d\d)\b", text)
    lo, hi = month_day(a, int(year)), month_day(b, int(year))
    require(0 < (hi-lo).days <= 260, "invalid summer season")
    return lo, hi


def winter_season(src):
    a, y, b, z = capture(rf"({DAY}), (20\d\d) - ({DAY}), (20\d\d)", src.page("a", "").text)
    start, end = month_day(a, int(y)), month_day(b, int(z))
    require(end.year == start.year+1 and 0 < (end-start).days < 220, "invalid winter season")
    return start, end


def short(day):
    return f"{day.month}/{day.day}/{day:%y}"


def rates(span, adult, kid, bike, military_adult, military_kid, day, night, fee=None, **flags):
    require(kid <= adult and military_adult <= adult and military_kid <= kid and day <= night,
            "inconsistent prices")
    return dict(start=str(span[0]), end=str(span[1]), adult=adult, kid=kid, bike=bike,
                militaryAdult=military_adult, militaryKid=military_kid, dayPark=day,
                nightPark=night, fee=fee, **flags)


def shepler_rates(src, port):
    tickets = src.page("s", "ticket-options").text
    faq = src.page("s", "travel-faqs").text
    slug, label = ("mackinaw-city", "MACKINAW CITY") if port == "mackinaw" else ("st-ignace", r"ST\. IGNACE")
    parking = src.page("s", slug+"-parking").text
    span = season(tickets, "DAY PARKING PASS VALID FOR ANY DAY FROM ")
    year = str(span[0].year)
    for section in ("BASIC ADULT", "BASIC CHILD"):
        body = tickets.split(section, 1)[-1].split("BASIC CHILD" if section == "BASIC ADULT" else "ENHANCED ADULT")[0]
        require(capture(r"DURING THE (20\d\d) SEASON", body) == year, "ticket year mismatch")
    require("NO CHARGE FOR YOUNG PASSENGERS UNDER 5" in tickets, "young child policy changed")
    day = price(tickets, label + r" DAY PARKING PASS\.*")
    night = price(parking, r"STANDARD OVERNIGHT LOT PARKING \(", r"/NIGHT\)")
    require(price(tickets, label+r" OVERNIGHT PARKING \$\d+/\$\d+ OR") == night,
            "overnight price disagreement")
    if port == "stignace":
        require(price(parking, r"ST\. IGNACE DAY PARKING \(") == day, "day parking disagreement")
    bike = price(tickets, r"NON E-BIKE TRANSPORTATION\.*")
    require(price(faq, "ROUND TRIP TICKET FOR TRAVEL FOR") == bike, "bike price disagreement")
    return rates(span, price(tickets, r"BASIC ADULT ROUNDTRIP\.*"),
                 price(tickets, r"BASIC CHILD ROUNDTRIP \(AGES 5-12\)\.*"), bike,
                 price(tickets, "MILITARY RATES: ADULT"), price(tickets, r"AND CHILD \(5-12\)"),
                 day, night, price(faq, "THERE WILL BE A", " BOOKING FEE PER FERRY TICKET"))


def arnold_rates(src, key):
    if key == "winter-stignace":
        span = winter_season(src)
        fare = src.page("a", "winter-rates").text
        park = src.page("a", "winter-parking").text
        require("VALID UNTIL "+short(span[1]) in fare and
                f"VALID THROUGH {span[1]:%B} {span[1].day}, {span[1].year}".upper() in park,
                "winter price dates disagree")
        regular, _, military = fare.partition("MILITARY RATES")
        require("CHILDREN UNDER 4 RIDE FREE" in regular and "BOOKING FEE" in regular,
                "winter child or fee policy changed")
        lot = park.partition("MCGREGOR LOT")[2].partition("RAILROAD LOT")[0]
        day = price(lot, "DAILY PARKING:")
        night = price(lot, "OVERNIGHT PARKING:")
        require(price(lot, "^", " DAY") == day and price(lot, " DAY", " OVERNIGHT") == night,
                "winter parking disagreement")
        return rates(span, price(regular, "ADULT ROUND TRIP"), price(regular, r"CHILD \(5-12\) ROUND TRIP"),
                     price(fare, " BIKE:"), price(military, "ADULT ROUND TRIP"),
                     price(military, r"CHILD \(5-12\) ROUND TRIP"), day, night,
                     freeLot="RAILROAD LOT FREE DAILY + OVERNIGHT FREE FOR ALL USERS" in park)
    fare = src.page("a", "summer-ferry-rates").text
    park = src.page("a", "summer-parking").text
    fast, _, rest = fare.partition("CLASSIC FERRY SERVICE")
    classic, _, military = rest.partition("MILITARY RATES")
    main_span = season(fast, "MAIN DOCK FROM ")
    require("VALID "+short(main_span[0])+" - "+short(main_span[1]) in park, "parking year mismatch")
    mc, _, si = park.partition("ST. IGNACE PARKING")
    main, _, other = si.partition("CLASSIC DOCK")
    span, section, lot = main_span, fast, mc if key.endswith("mackinaw") else main
    conflict = False
    if key == "classic-stignace":
        span, section, lot = season(classic, "CLASSIC DOCK FROM "), classic, other
        require(main_span[0] <= span[0] < span[1] <= main_span[1], "classic season mismatch")
        child = capture(r"CHILD \(5-12\) ROUND TRIP \| (FREE|\$\d+(?:\.\d+)?)", src.page("a", "classics").text)
        conflict = child == "FREE"
        require(conflict or float(child[1:]) == price(classic, r"CHILD \(5-12\) ROUND TRIP \|"),
                "unresolved Classic child fare")
    require("CHILD (UNDER 4) ROUND TRIP | FREE" in section and "SUBJECT TO BOOKING FEE" in section,
            "child or fee policy changed")
    lot = lot.partition("MOTORHOME")[0]
    return rates(span, price(section, r"ADULT ROUND TRIP \|"), price(section, r"CHILD \(5-12\) ROUND TRIP \|"),
                 price(military, r"BIKES \(INCLUDES \$\d+ ISLAND FEE\) \|"),
                 price(military, r"ADULT ROUND TRIP \|"), price(military, r"CHILD \(5-12\) ROUND TRIP \|"),
                 price(lot, "STANDARD PARKING:", r" / DAY"),
                 price(lot, "STANDARD OVERNIGHT PARKING:", r" / NIGHT"), childConflict=conflict)


def schedules(src, kind):
    if kind == "winter":
        first, last = winter_season(src)
        page = src.page("a", "winter-schedule")
        pdf, _ = src.timetable("a", page, "a-winter.pdf")
        return {"winter-stignace": winter(page.text, pdf, first, last)}
    shepler = kind == "sheplers"
    if shepler:
        page = src.page("s", "mackinaw-city-schedule")
        year = int(capture(r"VIEW FULL (20\d\d) FERRY SCHEDULE", page.text))
        require(page.pdf == src.page("s", "st-ignace-schedule").pdf, "port schedules differ")
        pdf, _ = src.timetable("s", page, "s-summer.pdf")
    else:
        page = src.page("a", "summer-schedule")
        first, last = season(page.text, "SERVICE RUNS ")
        year = first.year
        pdf, filename = src.timetable("a", page, "a-summer.pdf")
        require(str(year) in filename, "undated or mismatched Arnold timetable")
    result = summer(pdf, year, shepler)
    for port in PORTS:
        rows = result[kind+"-"+port]
        if not shepler:
            require((rows[0]["start"], rows[-1]["end"]) == (str(first), str(last)), "season mismatch")
        require(len(rows) >= 2, "incomplete summer schedule")
    return result


def service_window(src, kind):
    # A ticket window does not prove that a boat runs on a particular day.
    page = src.page("a", "tickets").text
    label, port = {
        "arnold": ("SUMMER FAST FERRY", r"MACKINAW CITY (?:&|AND) ST\. IGNACE"),
        "classic": ("SUMMER CLASSIC FERRY", r"ST\. IGNACE ONLY")
    }[kind]
    lo, hi = season(page, label + " ")
    require(re.search(label + " " + SPAN + r",? (20\d\d) " + port + r"\b", page),
            "ticket ports changed")
    return {"start": str(lo), "end": str(hi)}


def opening_month(src):
    matches = set(re.findall(r"\bSEE YOU IN ([A-Z]+) (20\d\d)\b", src.page("s", "").text))
    if not matches:
        return {}  # Normal when the operator is in season.
    require(len(matches) == 1, "ambiguous opening month")
    month, year = matches.pop()
    return {"sheplers": {"month": str(month_day(month+" 1", int(year)))[:7]}}


def posted_ticket(src, key):
    # A separately dated basic fare is useful even when lots or timetables change first.
    if key.startswith("sheplers"):
        text = src.page("s", "ticket-options").text
        adult, _, kids = text.partition("BASIC CHILD")
        year = capture(r"DURING THE (20\d\d) SEASON", adult.split("BASIC ADULT")[-1])
        require(capture(r"DURING THE (20\d\d) SEASON", kids.split("ENHANCED ADULT")[0]) == year,
                "basic fare years disagree")
        return {"year": int(year), "adult": price(text, r"BASIC ADULT ROUNDTRIP\.*")}
    if key == "winter-stignace":
        lo, hi = winter_season(src)
        text = src.page("a", "winter-rates").text
        require("VALID UNTIL "+short(hi) in text, "winter dates disagree")
        amount = price(text.partition("MILITARY RATES")[0], "ADULT ROUND TRIP")
    else:
        fast, _, rest = src.page("a", "summer-ferry-rates").text.partition("CLASSIC FERRY SERVICE")
        classic = key == "classic-stignace"
        text = rest.partition("MILITARY RATES")[0] if classic else fast
        lo, hi = season(text, ("CLASSIC" if classic else "MAIN") + " DOCK FROM ")
        amount = price(text, r"ADULT ROUND TRIP \|")
    return {"start": str(lo), "end": str(hi), "adult": amount}


def posted_lot(src, key):
    if key.startswith("sheplers"):
        tickets = src.page("s", "ticket-options").text
        lo, hi = season(tickets, "DAY PARKING PASS VALID FOR ANY DAY FROM ")
        port = "MACKINAW CITY" if key.endswith("mackinaw") else r"ST\. IGNACE"
        cost = price(tickets, port+r" DAY PARKING PASS\.*")
        if port != "MACKINAW CITY":
            require(price(src.page("s", "st-ignace-parking").text, r"ST\. IGNACE DAY PARKING \(") == cost,
                    "day parking disagreement")
    elif key == "winter-stignace":
        lo, hi = winter_season(src)
        text = src.page("a", "winter-parking").text
        require(f"VALID THROUGH {hi:%B} {hi.day}, {hi.year}".upper() in text, "winter lot dates disagree")
        lot = text.partition("MCGREGOR LOT")[2].partition("RAILROAD LOT")[0]
        cost = price(lot, "DAILY PARKING:")
        require(price(lot, "^", " DAY") == cost, "winter parking disagreement")
    else:
        text = src.page("a", "summer-parking").text
        start, end = capture(r"\bVALID (\d\d?/\d\d?/\d\d) - (\d\d?/\d\d?/\d\d)\b", text)
        lo, hi = (datetime.strptime(s, "%m/%d/%y").date() for s in (start, end))
        require(lo.year == hi.year and 0 < (hi-lo).days <= 260, "invalid parking period")
        mc, _, si = text.partition("ST. IGNACE PARKING")
        main, _, other = si.partition("CLASSIC DOCK")
        lot = other if key.startswith("classic") else mc if key.endswith("mackinaw") else main
        cost = price(lot.partition("MOTORHOME")[0], "STANDARD PARKING:", r" / DAY")
    return {"start": str(lo), "end": str(hi), "dayPark": cost}


def refresh(src, old, today):
    feed = {"schema": 1, "fares": {}, "schedules": {}, "calendar": {}, "tickets": {}, "lots": {}}
    errors = []
    def record(group, key, value):
        previous = old.get(group, {}).get(key, {})
        # Publish changes immediately. A heartbeat bounds staleness without a daily deploy.
        if previous.get("data") == value and 0 <= (today-date.fromisoformat(previous["checked"])).days < 4:
            feed[group][key] = previous
        else:
            feed[group][key] = {"checked": str(today), "data": value}

    def collect(group, keys, fetch):
        try:
            values = fetch()
            for key in keys:
                if key in values:
                    record(group, key, values[key])
        except (OSError, TimeoutError) as exc:
            # Transport errors never renew old evidence. The browser independently expires it.
            for key in keys:
                if key in old.get(group, {}):
                    feed[group][key] = old[group][key]
            errors.append(f"{group} {keys[0]} source unavailable ({type(exc).__name__})")
        except (ValueError, KeyError, ParseError, subprocess.SubprocessError) as exc:
            # A changed label, date or contradictory price withdraws the affected fact immediately.
            errors.append(f"{group} {keys[0]} needs operator review ({str(exc)[:100]})")

    for service in ("arnold", "classic"):
        collect("calendar", [service], lambda: {service: service_window(src, service)})
    collect("calendar", ["sheplers"], lambda: opening_month(src))
    for kind, keys in {"sheplers": ["sheplers-mackinaw", "sheplers-stignace"],
                       "arnold": ["arnold-mackinaw", "arnold-stignace", "classic-stignace"],
                       "winter": ["winter-stignace"]}.items():
        for key in keys:
            before = len(errors)
            collect("fares", [key], lambda: {key: shepler_rates(src, key.split("-")[1])
                                           if kind == "sheplers" else arnold_rates(src, key)})
            # Missing evidence may still support an individual item. Do not build
            # a trip quote by combining facts from different price seasons.
            if len(errors) > before:
                collect("tickets", [key], lambda: {key: posted_ticket(src, key)})
                collect("lots", [key], lambda: {key: posted_lot(src, key)})
                # A transport fallback must not mask a changed item or season.
                cached = feed["fares"].get(key, {}).get("data")
                if cached:
                    for group in ("lots", "tickets"):
                        item = feed[group].get(key, {}).get("data", {})
                        if any(v != (int(cached["start"][:4]) if k == "year" else cached.get(k))
                               for k, v in item.items()):
                            del feed["fares"][key]
                            break
        collect("schedules", keys, lambda: schedules(src, kind))
    return feed, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fixtures", type=Path, help="Replay saved HTML and PDFs offline")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    previous = json.loads(args.output.read_text()) if args.output.exists() else {}
    snapshot, failures = refresh(Sources(args.fixtures), previous, datetime.now(ZoneInfo("America/Detroit")).date())
    for failure in failures:
        print(f"::warning::{failure}", file=sys.stderr)
    print(f"{len(snapshot['fares'])} fare sets, {len(snapshot['schedules'])} timetables")
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(json.dumps(snapshot, sort_keys=True, separators=(",", ":")) + "\n")
    sys.exit(2 if failures else 0)
