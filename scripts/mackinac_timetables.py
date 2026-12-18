"""Read the carriers' labelled print timetables. Only regular direct service is listed."""
import calendar
import re
import subprocess
import xml.etree.ElementTree as ET
from datetime import date, timedelta

MONTHS = {name.upper(): i for i, name in enumerate(calendar.month_name) if i}
DAY = rf"(?:{'|'.join(MONTHS)}) \d{{1,2}}"
SPAN = rf"({DAY}) (?:-|THROUGH) ({DAY})"
CLOCK = r"(?:1[012]|[1-9]):[0-5][0-9]"


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def month_day(text, year):
    month, day = text.split()
    return date(year, MONTHS[month], int(day))


def minutes(clock, period):
    h, m = map(int, clock.split(":"))
    require(period in ("AM", "PM") or (period == "NOON" and clock == "12:00"), "ambiguous clock")
    return (h % 12 + (0 if period == "AM" else 12)) * 60 + m


def convert(pdf, xml=False):
    require(pdf.startswith(b"%PDF-"), "expected a PDF")
    command = (["pdftohtml", "-i", "-xml", "-stdout", "-f", "1", "-l", "2", "-", "-"] if xml else
               ["pdftotext", "-layout", "-f", "1", "-l", "2", "-", "-"])
    result = subprocess.run(command, input=pdf, capture_output=True, check=True, timeout=15)
    require(len(result.stdout) < 2_000_000, "unexpected timetable size")
    return result.stdout.decode("utf-8")


def summer(pdf, year, shepler):
    """Require a two-port, one-page grid with direction headers for every date band."""
    doc = ET.fromstring(convert(pdf, True))
    require(len(doc.findall("page")) == 1, "changed page count")
    page = doc.find("page")
    width = int(page.get("width"))
    require(width == 918 and int(page.get("height")) == 1188, "changed timetable layout")
    colors = {f.get("id"): f.get("color") for f in page.findall("fontspec")}
    cells = []
    for tag in page.findall("text"):
        text = " ".join("".join(tag.itertext()).upper().replace("–", "-").split())
        cells.append((int(tag.get("top")), int(tag.get("left")), text,
                      colors[tag.get("font")], int(tag.get("width"))))
    require(any("DAILY DEPARTURES IN BLACK" in t and c == "#231f20"
                for _, _, t, c, _ in cells), "changed service legend")
    if shepler:
        require(any(f"{year} FERRY SCHEDULE" in t for _, _, t, _, _ in cells), "wrong schedule year")
    result = {}
    for right, port in enumerate(["mackinaw", "stignace"]):
        half = sorted(item for item in cells if (item[1] >= width // 2) == right)
        bands = [(y, match.groups()) for y, _, t, _, _ in half if (match := re.fullmatch(SPAN, t))]
        require(bands, "missing date bands")
        classic = next((y for y, _, t, _, _ in half if "CLASSIC DOCK" in t), 9999)
        for i, (top, (start, end)) in enumerate(bands):
            name = "sheplers" if shepler else "classic" if top > classic else "arnold"
            rows = result.setdefault(name + "-" + port, [])
            first, last = month_day(start, year), month_day(end, year)
            require(first <= last and (not rows or first == date.fromisoformat(rows[-1]["end"])
                                      + timedelta(days=1)), "overlapping or incomplete timetable")
            bottom = bands[i+1][0] if i+1 < len(bands) else 1188
            block = [cell for cell in half if top < cell[0] < bottom]
            label = "LEAVE " if shepler else "DEPART "
            mainland = label + ("ST. IGNACE" if right else "MACKINAW CITY")
            headers = [t for _, _, t, _, _ in block if t.startswith(label)]
            require(sorted(headers) == sorted([mainland, label+"MACKINAC ISLAND"]), "unknown directions")
            departures = [[], []]
            for y, x, text, color, w in block:
                if color != "#231f20" or ":" not in text:
                    continue  # Bridge detours, weekend, holiday and supplemental trips are in color.
                if shepler:
                    require(re.fullmatch(CLOCK, text), "unrecognized Shepler clock")
                    suffix = [t for sy, sx, t, _, _ in block if t in ("AM", "NOON", "PM")
                              and abs(sx-x-w) <= 4 and 0 <= sy-y <= 10]
                    require(len(suffix) == 1, "unpaired Shepler clock")
                    value = minutes(text, suffix[0])
                else:
                    match = re.fullmatch(rf"({CLOCK}) (AM|PM)", text)
                    if not match:
                        require(not re.search(CLOCK, text), "unrecognized Arnold clock")
                        continue
                    value = minutes(*match.groups())
                # The return column starts just left of the shaded half on Shepler's grid.
                back = x >= (692 if right else 220)
                # Shepler also marks Labor Day specials with a yellow *background*.
                if shepler and value < (480 if back else 450):
                    continue
                require(360 <= value < 1440, "implausible sailing time")
                departures[back].append(value)
            for times in departures:
                require(times and len(times) == len(set(times)), "missing or duplicated sailings")
            rows.append(dict(start=str(first), end=str(last), out=sorted(departures[0]), back=sorted(departures[1])))
    return result


def winter_pdf(pdf, start, end):
    layout = convert(pdf).upper().replace("–", "-")
    stamp = f"{start:%B} {start.day}, {start.year} - {end:%B} {end.day}, {end.year}".upper()
    require(stamp in " ".join(layout.split()) and "CLASSIC DOCK" in layout, "winter PDF season mismatch")
    # Two side-by-side calendars with the same headings.
    header = next((line for line in layout.splitlines() if line.count("DEPART ST IGNACE") == 2), "")
    require(header, "changed winter calendar")
    middle = header.rindex("DEPART ST IGNACE") - 2
    blocks = []
    for side in [0, 1]:
        active = None
        for raw in layout.splitlines():
            line = " ".join((raw[middle:] if side else raw[:middle]).split())
            match = re.fullmatch(SPAN, line) or re.fullmatch(rf"({DAY}) \([A-Z ]+\)", line)
            if match:
                a, b = winter_range(match[1], match.groups()[-1], start, end)
                active = dict(start=a, end=b, out=[], back=[], exceptSunday=[], closed=False)
                blocks.append(active)
            elif active and line == "NO SERVICE":
                active["closed"] = True
            elif active and re.match(CLOCK, line):
                times = [minutes(*m) for m in re.findall(rf"({CLOCK}) (AM|PM)", line)]
                require(len(times) == 2, "broken winter row")
                if "MONDAY - SATURDAY ONLY" in line:
                    active["exceptSunday"].extend(times)
                active["out"].append(times[0])
                active["back"].append(times[1])
    return blocks


def winter_range(a, b, start, end):
    def day(text):
        d = month_day(text, start.year)
        return d if d >= start else month_day(text, end.year)
    lo, hi = day(a), day(b)
    require(start <= lo <= hi <= end, "winter dates outside service season")
    return lo, hi


def winter(html, pdf, first, last):
    """Cross-check both official documents including AM/PM, Sundays and closures."""
    printed = winter_pdf(pdf, first, last)
    headings = list(re.finditer(rf"({DAY})(?: - ({DAY})| \([A-Z ]+\)) (?=DEPART ST\. IGNACE|NO SERVICE)", html))
    require(headings, "winter schedule missing")
    rows = []
    for i, match in enumerate(headings):
        a, b = winter_range(match[1], match[2] or match[1], first, last)
        require(not rows or str(a) > rows[-1]["end"], "overlapping winter dates")
        evidence = [p for p in printed if p["start"] <= a <= b <= p["end"]]
        if len(evidence) != 1:
            continue
        block = evidence[0]
        section = html[match.end():headings[i+1].start() if i+1 < len(headings) else None]
        record = dict(start=str(a), end=str(b), out=[], back=[], exceptSunday=[])
        if section.startswith("NO SERVICE") and block["closed"]:
            record["closed"] = True
        elif not block["closed"] and "DEPART MACKINAC ISLAND" in section:
            for direction, part in zip(["out", "back"], section.split("DEPART MACKINAC ISLAND", 1)):
                times = re.findall(rf"(\*?)\s*({CLOCK}) (AM|PM)", part)
                restricted = "DOES NOT RUN ON SUNDAY" in part
                require(times and len(times) < 20, "unrecognized winter sailings")
                for star, clock, period in times:
                    value = minutes(clock, period)
                    if value not in block[direction] or (star and not restricted):
                        record["conflict"] = True
                        continue
                    record[direction].append(value)
                    if star or value in block["exceptSunday"]:
                        record["exceptSunday"].append(value)
                if set(record[direction]) != set(block[direction]):
                    record["conflict"] = True
                record[direction].sort()
        else:
            continue
        rows.append(record)
    require(rows, "no corroborated winter dates")
    return rows
