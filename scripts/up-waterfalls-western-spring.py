"""Reproduce western spring bars from USGS approved daily means, out of the build.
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

def records(station):
    url = ('https://api.waterdata.usgs.gov/ogcapi/v1/collections/daily/items?'
           f'monitoring_location_id=USGS-{station}&parameter_code=00060&statistic_id=00003'
           '&datetime=2016-01-01%2F2025-12-31&limit=5000&f=json')
    if len(sys.argv)>1:
        data=json.loads((Path(sys.argv[1])/(station+'.history')).read_text())
    else:
        with urllib.request.urlopen(url,timeout=55) as response:
            data=json.load(response)
    if data.get('next') or any(x['rel']=='next' for x in data['links']):
        raise ValueError('Truncated observations')
    daily={}
    for row in data['features']:
        p=row['properties']
        if (p['time_series_id'], p['monitoring_location_id'], p['parameter_code'], p['statistic_id'],
            p['unit_of_measure']) != (SERIES[station], 'USGS-'+station, '00060', '00003', 'ft^3/s'):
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

if __name__=='__main__':
    print(json.dumps({k:profile(k) for k in SERIES},indent=2))
