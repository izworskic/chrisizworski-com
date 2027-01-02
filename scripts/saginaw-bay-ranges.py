"""Reproduce the 2021–2025 Saginaw Bay field notes (Python 3.10+ with tzdata).

Run python3 scripts/saginaw-bay-ranges.py from the repository to verify both
CSVs against the archived NOAA measurements. No network access is used.
To check for later NOAA revisions, supply a directory of the 12 CO-OPS
JSON responses listed by --sources. The comparison never updates the study.

NOAA Center for Operational Oceanographic Products and Services (CO-OPS).
Hourly height, IGLD 1985, meters, UTC. Snapshot retrieved January 1, 2027
in Michigan. Public data credit and terms at https://www.noaa.gov/disclaimer.
These are station measurements, not modeled conditions across the bay.
"""
import csv
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from io import StringIO, TextIOWrapper
import json
from pathlib import Path
import sys
from urllib.parse import urlencode
from zipfile import ZipFile
from zoneinfo import ZoneInfo

DIRECTORY = Path(__file__).resolve().parents[1] / 'public/assets/field-notes'
STATIONS = {'9075035': 'Essexville', '9075014': 'Harbor Beach'}
NAME = 'chris-izworski-saginaw-bay'
EASTERN = ZoneInfo('America/Detroit')
START = datetime(2021, 1, 1, 5, tzinfo=timezone.utc)
END = datetime(2026, 1, 1, 5, tzinfo=timezone.utc)
HOUR = timedelta(hours=1)
FOOT = Decimal('0.3048')
INCH = Decimal('0.0254')
HEADER = ['utc', 'essexville_m', 'essexville_flags', 'harbor_beach_m', 'harbor_beach_flags']
DAILY = ['local_date', 'hours_expected', 'essexville_hours', 'harbor_beach_hours',
         'essexville_min_m', 'essexville_max_m', 'harbor_beach_min_m', 'harbor_beach_max_m',
         'essexville_07_m', 'essexville_19_m', 'essexville_07_to_19_min_m', 'essexville_07_to_19_max_m']


def sources():
    for station in STATIONS:
        for year in range(2021, 2026):
            # Split the leap year to respect the hourly product's request limit.
            cuts = [f'{year}0101 05:00', f'{year+1}0101 05:00']
            if year == 2024:
                cuts.insert(1, '20240701 04:00')
            for i, (start, stop) in enumerate(zip(cuts, cuts[1:]), 1):
                until = datetime.strptime(stop, '%Y%m%d %H:%M') - HOUR
                params = dict(product='hourly_height', application='GreatLakesLevels',
                              begin_date=start, end_date=until.strftime('%Y%m%d %H:%M'),
                              datum='IGLD', station=station, time_zone='gmt', units='metric', format='json')
                filename = station + '-' + str(year) + (f'-{i}' if year == 2024 else '') + '.json'
                yield station, filename, 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?' + urlencode(params)


def from_noaa(folder):
    stations = {s: [] for s in STATIONS}
    for station, filename, _ in sources():
        item = json.loads((folder / filename).read_text(encoding='utf-8'))
        if item['metadata']['id'] != station or item['metadata']['name'] != STATIONS[station]:
            raise ValueError('Unexpected station in ' + filename)
        stations[station].extend(item['data'])
    for a, b in zip(*stations.values(), strict=True):
        if a['t'] != b['t']:
            raise ValueError('Unpaired hour')
        yield [a['t'], a['v'], a['f'], b['v'], b['f']]


def archived():
    with ZipFile(DIRECTORY / (NAME + '-hourly.zip')) as archive:
        with archive.open('hourly.csv') as stream:
            reader = csv.reader(TextIOWrapper(stream, encoding='utf-8', newline=''))
            if next(reader) != HEADER:
                raise ValueError('Unexpected column order')
            yield from reader


def height(value, flags):
    if flags != '0,0' or value == '':
        return None
    meters = Decimal(value)
    if not meters.is_finite() or not 150 < meters < 200:
        raise ValueError('Implausible IGLD height for these two Lake Huron stations')
    return meters


def days(rows):
    local = {}
    expected = START
    for stamp, a, af, b, bf in rows:
        when = datetime.strptime(stamp, '%Y-%m-%d %H:%M').replace(tzinfo=timezone.utc)
        if when != expected or when >= END:
            raise ValueError('Missing, repeated or unexpected hour at ' + stamp)
        expected += HOUR
        dt = when.astimezone(EASTERN)
        local.setdefault(dt.date(), []).append((dt.hour, height(a, af), height(b, bf)))
    if expected != END:
        raise ValueError('Incomplete time axis')
    return local


def derive(rows):
    daily = [DAILY]
    example = [['local_time_EST', 'essexville_m_IGLD1985']]
    counts = [0] * 6
    for date, hours in days(rows).items():
        a = [v for _, v, _ in hours if v is not None]
        b = [v for _, _, v in hours if v is not None]
        summary = [date.isoformat(), len(hours), len(a), len(b)]
        if len(hours) != len(a) or len(hours) != len(b):
            daily.append(summary + [''] * 8)
            continue
        window = [(h, v) for h, v, _ in hours if 7 <= h <= 19]
        if [h for h, _ in window] != list(range(7, 20)):
            raise ValueError('Incomplete daytime window')
        values = [v for _, v in window]
        if date.isoformat() == '2021-12-06':
            example.extend([[f'2021-12-06 {h:02}:00', v] for h, v in window])
        daily.append(summary + [min(a), max(a), min(b), max(b), values[0], values[-1], min(values), max(values)])
        foot_a, foot_b = max(a) - min(a) >= FOOT, max(b) - min(b) >= FOOT
        daytime = max(values) - min(values) >= FOOT
        close = abs(values[0] - values[-1]) <= INCH
        for i, yes in enumerate([True, foot_a, foot_b, foot_a and foot_b, daytime, daytime and close]):
            counts[i] += int(yes)
    return daily, example, counts


def encode(rows):
    buffer = StringIO()
    csv.writer(buffer, lineterminator='\n').writerows(rows)
    return buffer.getvalue()


if __name__ == '__main__':
    if sys.argv[1:] == ['--sources']:
        for _, filename, url in sources():
            print(filename, url)
        sys.exit(0)
    if len(sys.argv) == 2:
        for raw, frozen in zip(from_noaa(Path(sys.argv[1])), archived(), strict=True):
            if raw != frozen:
                raise ValueError('NOAA response differs from the archived hour ' + frozen[0])
    daily, example, results = derive(archived())
    for suffix, rows in [('-daily.csv', daily), ('-dec-6.csv', example)]:
        if (DIRECTORY / (NAME + suffix)).read_text(encoding='utf-8') != encode(rows):
            raise ValueError('Snapshot mismatch ' + suffix)
    print('Complete days, Essexville, Harbor Beach, both, daytime, close endpoints', *results)
