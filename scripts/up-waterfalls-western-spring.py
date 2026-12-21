"""Use --compare for the three-river date comparison. Reproduce western spring bars from USGS approved daily means, out of the build.
An optional directory contains previously downloaded {station}.history responses.
"""
import calendar
import datetime
import json
import math
import statistics
import sys
import urllib.request
from pathlib import Path

SERIES = {
    '04031000': '5f39d03a885e42ca86e9fe014fbc7ff4',
    '04033000': 'c192c7725cb54446976fedc56bc0e967',
    '04032150': '89364c6bc8274b6ba599b66e9890b152',
}

COMPARISON = {
    '04044755': '686f58fdb525425fa37a1684e09a91c7',  # Miners River
    '04031000': SERIES['04031000'],  # Black River
    '04033000': SERIES['04033000'],  # Middle Branch Ontonagon above reservoir
}

def records(station, series=SERIES):
    url = ('https://api.waterdata.usgs.gov/ogcapi/v1/collections/daily/items?'
           f'monitoring_location_id=USGS-{station}&parameter_code=00060&statistic_id=00003'
           '&datetime=2016-01-01%2F2025-12-31&limit=5000&f=json')
    local=[arg for arg in sys.argv[1:] if arg!='--compare']
    if local:
        data=json.loads((Path(local[0])/(station+'.history')).read_text())
    else:
        with urllib.request.urlopen(url,timeout=55) as response:
            data=json.load(response)
    if data.get('next') or any(x['rel']=='next' for x in data['links']):
        raise ValueError('Truncated observations')
    daily={}
    for row in data['features']:
        p=row['properties']
        if (p['time_series_id'], p['monitoring_location_id'], p['parameter_code'], p['statistic_id'],
            p['unit_of_measure']) != (series[station], 'USGS-'+station, '00060', '00003', 'ft^3/s'):
            raise ValueError('Changed station, series or units')
        dt=datetime.date.fromisoformat(p['time'])
        if dt in daily or not 2016<=dt.year<=2025:
            raise ValueError('Duplicate or out-of-period daily record')
        daily[dt]=None
        if p['approval_status']!='Approved' or p['qualifier'] or p['value'] is None:
            continue
        value=float(p['value'])
        if not math.isfinite(value) or value<0:
            raise ValueError('Invalid discharge')
        daily[dt]=value
    return daily

def profile(station):
    daily=records(station)
    result=[]
    for month in (4,5,6):
        for begin,end in [(1,15),(16,calendar.monthrange(2025,month)[1])]:
            medians=[]
            for yr in range(2016,2026):
                group=[daily.get(datetime.date(yr,month,n)) for n in range(begin,end+1)]
                good=[x for x in group if x is not None]
                if len(good)>=12:
                    medians.append(statistics.median(good))
            result.append({'month':month,'start':begin,'end':end,'years':len(medians),
                           'cfs':round(statistics.median(medians),1) if len(medians)>=8 else None})
    return result

def paired_windows(station):
    """Keep year order so only years represented in BOTH windows are compared."""
    daily = records(station, COMPARISON)
    dates = range(2017, 2025) if station == '04044755' else range(2016, 2026)
    windows = []
    for month in (4, 5, 6):
        for start, end in [(1, 15), (16, calendar.monthrange(2025, month)[1])]:
            values = []
            for year in dates:
                group = [daily.get(datetime.date(year, month, day)) for day in range(start, end+1)]
                good = [x for x in group if x is not None]
                values.append(round(statistics.median(good), 4) if len(good) >= 12 else None)
            windows.append(values)
    return windows

if __name__=='__main__':
    if '--compare' in sys.argv:
        print(json.dumps({k:paired_windows(k) for k in COMPARISON}))
    else:
        print(json.dumps({k:profile(k) for k in SERIES},indent=2))
