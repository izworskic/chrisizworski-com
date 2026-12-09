(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('../assets/ais-movement.js'));else root.ToledoEvidence=factory(root.GreatLakesAisEvidence);})(typeof window==='object'?window:this,function(A){'use strict';
const places=[
  {
    "id": "middle",
    "name": "Middlegrounds Metropark",
    "point": [
      41.6406,
      -83.5353
    ],
    "address": "111 Ottawa Street, Toledo, OH",
    "desc": "Half a mile of downtown river frontage, with paths and scenic overlooks. A good place to watch the river rather than enter a terminal.",
    "source": "https://metroparkstoledo.com/explore-your-parks/middlegrounds-metropark/",
    "geo": "https://dam.assets.ohio.gov/image/upload/odnr/coastal/ocmp/CH1_Lucas-Maumee_04142026_web.pdf#page=8"
  },
  {
    "id": "glass",
    "name": "Glass City Metropark",
    "point": [
      41.653,
      -83.521
    ],
    "address": "1001 Front Street, Toledo, OH",
    "desc": "East-bank riverwalk and skyline views. Check the park's current access and event information.",
    "source": "https://metroparkstoledo.com/explore-your-parks/glass-city-metropark/",
    "geo": "https://dam.assets.ohio.gov/image/upload/odnr/coastal/ocmp/CH1_Lucas-Maumee_04142026_web.pdf#page=8"
  },
  {
    "id": "maritime",
    "name": "Maritime Plaza & museum",
    "point": [
      41.656,
      -83.514
    ],
    "address": "1701 Front Street, Toledo, OH",
    "desc": "Marina reference beside the National Museum of the Great Lakes. Check museum admission and seasonal ship-tour information separately.",
    "source": "https://nmgl.org/museum-interactive-tour-2/",
    "geo": "https://dam.assets.ohio.gov/image/upload/odnr/coastal/ocmp/CH1_Lucas-Maumee_04142026_web.pdf#page=8"
  }
];
const bridges=[
  {
    "id": "bridge-1",
    "name": "CSX Railroad",
    "mile": 1.07,
    "point": [
      41.683055555555555,
      -83.48166666666667
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=43",
    "regulation": "https://www.law.cornell.edu/cfr/text/33/117.855"
  },
  {
    "id": "bridge-2",
    "name": "Wheeling & Lake Erie Railroad",
    "mile": 1.8,
    "point": [
      41.67472222222222,
      -83.48972222222223
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=43",
    "regulation": "https://www.law.cornell.edu/cfr/text/33/117.855"
  },
  {
    "id": "bridge-3",
    "name": "Craig Memorial",
    "mile": 3.3,
    "point": [
      41.660555555555554,
      -83.51194444444444
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=43",
    "regulation": "https://www.law.cornell.edu/cfr/text/33/117.855"
  },
  {
    "id": "bridge-4",
    "name": "Martin Luther King Jr. Memorial",
    "mile": 4.3,
    "point": [
      41.65222222222222,
      -83.5275
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=43",
    "regulation": "https://www.law.cornell.edu/cfr/text/33/117.855"
  },
  {
    "id": "bridge-5",
    "name": "Norfolk Southern Railroad",
    "mile": 5.76,
    "point": [
      41.6325,
      -83.53083333333333
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=43",
    "regulation": "https://www.law.cornell.edu/cfr/text/33/117.855"
  }
];
const terminals=[
  {
    "id": "terminal-1",
    "name": "Lakefront ore docks",
    "point": [
      41.697222222222216,
      -83.44861111111112
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=44"
  },
  {
    "id": "terminal-2",
    "name": "Presque Isle coal docks",
    "point": [
      41.69444444444444,
      -83.45833333333334
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=44"
  },
  {
    "id": "terminal-3",
    "name": "Port Authority Facility No. 1",
    "point": [
      41.68861111111111,
      -83.46888888888888
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=44"
  },
  {
    "id": "terminal-4",
    "name": "The Andersons Kuhlman terminal",
    "point": [
      41.63111111111111,
      -83.53333333333333
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=44"
  },
  {
    "id": "terminal-5",
    "name": "The Andersons Edwin elevator",
    "point": [
      41.62722222222222,
      -83.5411111111111
    ],
    "source": "https://nauticalcharts.noaa.gov/publications/coast-pilot/files/cp6/CPB6_C06_WEB.pdf#page=44"
  }
];
// Deliberately broad geographic windows: NOT river-water polygons, routes, or channel limits.
const AREA={south:41.61,north:41.715,west:-83.56,east:-83.435};
const BAY={south:41.59,north:41.84,west:-83.60,east:-83.15};
const inBox=(v,b)=>v.lat>=b.south&&v.lat<=b.north&&v.lon>=b.west&&v.lon<=b.east;
const destination=s=>/^(?:TOLEDO(?:[ ,]+(?:OH|OHIO|USA))?|US[ -]?TOL|PORT OF TOLEDO)$/i.test(String(s||'').trim());
const commercial=t=>Number.isInteger(t)&&((t>=70&&t<=89)||[31,32,52,57].includes(t));
function reports(p,now){
 if(!A||p?.ok!==true||p.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(p.vessels)||!Array.isArray(p.attribution))return null;
 const age=now-A.utcMs(p.checkedAt);if(!Number.isFinite(age)||age<0||age>A.MAX_AGE_MS)return null;
 const allowed=new Set(['aishub','aisstream']),credits=new Map(p.attribution.filter(x=>x&&allowed.has(x.source)&&typeof x.credit==='string'&&x.credit.trim()).map(x=>[x.source,x.credit]));
 const input=p.vessels.filter(v=>v&&typeof v.mmsi==='string'&&/^\d{9}$/.test(v.mmsi)&&allowed.has(v.source));
 return A.latestReports(input).filter(v=>credits.has(v.source)&&A.positionFresh(v,now)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180&&commercial(v.shipType)).map(v=>({...v,credit:credits.get(v.source),zone:inBox(v,AREA)?'area':inBox(v,BAY)?'bay':destination(v.destination)?'destination':'outside',motion:A.motion(v,now)})).filter(v=>v.zone!=='outside').sort((a,b)=>['area','bay','destination'].indexOf(a.zone)-['area','bay','destination'].indexOf(b.zone)||A.utcMs(b.seen)-A.utcMs(a.seen)||a.mmsi.localeCompare(b.mmsi));
}
// Connected components of screen-space proximity, independent of input order.
// These groups represent landmarks, never vessel positions or a real geographic location.
function clusterLandmarks(items,project,radius=46){
 const sorted=items.slice().sort((a,b)=>a.id.localeCompare(b.id)),points=sorted.map(item=>project(item.point)),parents=sorted.map((_,i)=>i);
 const find=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
 for(let i=0;i<points.length;i++)for(let k=i+1;k<points.length;k++){const dx=points[i].x-points[k].x,dy=points[i].y-points[k].y;if(dx*dx+dy*dy<=radius*radius)parents[find(k)]=find(i);}
 const groups=new Map();for(let i=0;i<sorted.length;i++){const key=find(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(sorted[i]);}
 return [...groups.values()];
}
return {places,bridges,terminals,AREA,BAY,destination,reports,clusterLandmarks};
});