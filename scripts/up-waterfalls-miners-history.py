"""Recompute printed Miners River history. No request or build dependency at page load."""
import calendar
import json
import math
import statistics
import sys
import urllib.request
from pathlib import Path

def series(year):
    url = ('https://api.waterdata.usgs.gov/ogcapi/v1/collections/daily/items?f=json'
           '&monitoring_location_id=USGS-04044755&parameter_code=00060&statistic_id=00003'
           f'&datetime={year}-01-01/{year}-12-31&limit=500')
    if len(sys.argv) > 1:
        return json.loads((Path(sys.argv[1]) / f'm{year}.json').read_text())
    with urllib.request.urlopen(url, timeout=30) as response:
        return json.load(response)

months = {month: [] for month in (4, 5, 6, 9)}
for year in range(2017, 2025):
    response = series(year)
    if any(link['rel'] == 'next' for link in response['links']):
        raise ValueError('Incomplete year')
    daily = {}
    for item in response['features']:
        p = item['properties']
        if (p['monitoring_location_id'], p['parameter_code'], p['statistic_id'], p['unit_of_measure'],
            p['time_series_id']) != ('USGS-04044755', '00060', '00003', 'ft^3/s', '686f58fdb525425fa37a1684e09a91c7'):
            raise ValueError('Unexpected series')
        if p['approval_status'] != 'Approved' or p['qualifier'] or p['value'] is None:
            continue
        value = float(p['value'])
        if not math.isfinite(value) or value < 0 or p['time'] in daily:
            raise ValueError('Invalid or duplicate observation')
        daily[p['time']] = value
    for month, medians in months.items():
        values = [daily[f'{year}-{month:02d}-{day:02d}'] for day in range(1, calendar.monthrange(year, month)[1]+1)]
        medians.append(statistics.median(values))
for month, medians in months.items():
    print(calendar.month_name[month], f'{statistics.median(medians):.1f} cfs')
