// A city guide sends a stable ID. Other US towns are resolved by the national
// geocoder. Never persist or share a lookup response, coordinates or raw input.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MyWinter = factory();
})(globalThis, () => {
  'use strict';
  const H = 3600000;
  const towns = [
    ['Traverse City', 'MI', 'traverse-city-mi', 44.76, -85.60, 'America/Detroit'],
    ['South Lake Tahoe', 'CA', 'south-lake-tahoe-ca', 38.93, -119.98, 'America/Los_Angeles'],
    ['Boise', 'ID', 'boise-id', 43.62, -116.20, 'America/Boise'],
    ['Lake Placid', 'NY', 'lake-placid-ny', 44.28, -73.98, 'America/New_York'],
    ['Spokane', 'WA', 'spokane-wa', 47.67, -117.43, 'America/Los_Angeles']
  ].map(([city,state,key,lat,lon,tz])=>({city,state,key,lat,lon,tz,name:city+', '+state}));
  const preset = q => towns.find(t => [t.key,t.name,t.city].some(x=>x.toLowerCase()===q.toLowerCase()));
  const valid = s => typeof s==='string' && /^(?:[\p{L}][\p{L} .'’\-]{0,60}(?:, *[A-Za-z]{2,25})?|\d{5})$/u.test(s);
  const states = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' '));
  const notFound = 'Try a U.S. town with its state or a five-digit ZIP code.';
  function resolved(b) {
    const {latitude:lat,longitude:lon,stateCode:state,timeZone:tz}=b;
    const city = b.place || b.postcode;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat<17 || lat>72 || lon < -180 || lon > -64 ||
        !valid(city) || !states.has(state)) throw Error(notFound);
    if (!tz) throw Error('Local time is unavailable. Try again or choose a featured town.');
    new Intl.DateTimeFormat('en-US',{timeZone:tz});
    const name = city+', '+state;
    const key = /^\d{5}$/.test(city) ? city : name;
    if (!valid(key)) throw Error(notFound);
    return preset(name) || {city,state,lat,lon,tz,name,key};
  }
  async function json(path,signal) {
    const res=await fetch(path,{signal,credentials:'omit'});
    if (!res.ok) throw Error('Service unavailable');
    return res.json();
  }
  async function place(raw,signal) {
    const q=raw.trim().replace(/\s+/g,' ');
    if (!valid(q)) throw Error(notFound);
    const known=preset(q);
    if (known) return known;
    return resolved(await json('/api/national-geocode?q='+encodeURIComponent(q),signal));
  }
  function matches(data,p) {
    return Math.abs(data?.location?.latitude-p.lat)<0.016 && Math.abs(data?.location?.longitude-p.lon)<0.016;
  }
  function forecast(data,p,now=Date.now()) {
    const issued=Date.parse(data?.forecastUpdated);
    if (!matches(data,p) || !Array.isArray(data.hours) || !Number.isFinite(issued) ||
        issued>now+5*60000 || now-issued>12*H) return null;
    const rows=new Map(data.hours.map(r=>[Date.parse(r.t),r]));
    const start=Math.floor(now/H)*H;
    // Missing snowfall is never a measured zero. Keep gaps in the chart.
    const blocks=Array.from({length:16},(_,i)=>{
      const from=start+i*3*H;
      const hours=[0,1,2].map(j=>rows.get(from+j*H));
      const snow=hours.every(h=>Number.isFinite(h?.snowIn) && h.snowIn>=0)
        ? hours.reduce((v,h)=>v+h.snowIn,0):null;
      const temp=hours[0]?.tempF;
      return {from,to:from+3*H,snow,temp:Number.isFinite(temp)?Math.round(temp):null,
        mix:hours.some(h=>h?.mix)};
    });
    return [0,8].map(n=>{
      const parts=blocks.slice(n,n+8), good=parts.filter(b=>b.snow!==null);
      const total=good.length===8 ? good.reduce((v,b)=>v+b.snow,0):null;
      const peak=good.reduce((best,b)=> b.snow>(best?.snow??-1)?b:best,null);
      return {issued,parts,total,peak,start:parts[0].from,end:parts[7].to};
    });
  }
  function depth(data,p,now=Date.now()) {
    const s=data?.nohrsc?.depth, at=Date.parse(s?.observed_at);
    if (!matches(data,p) || !s || s.unit!=='in' || !Number.isFinite(s.value) || s.value<0 ||
        !Number.isFinite(s.distance_miles) || s.distance_miles<0 || s.distance_miles>25 ||
        !Number.isFinite(at) || now-at>36*H || at>now || typeof s.name!=='string' || !s.name.trim()) return null;
    return {at,station:s.name,value:s.value,mi:s.distance_miles,ft:Number.isFinite(s.elevation_ft)?Math.round(s.elevation_ft):null};
  }
  function query(p) { return 'lat='+p.lat.toFixed(2)+'&lon='+p.lon.toFixed(2); }
  const snow=(p,signal)=>json('/api/snow-timeline?'+query(p)+'&trip=1',signal).then(d=>forecast(d,p));
  const ground=(p,signal)=>json('/api/national-snow?'+query(p)+'&state='+p.state,signal).then(d=>depth(d,p));
  const inches=n=>n===null?'Unknown':n>0 && n<0.1?'<0.1 in':Number(n.toFixed(1))+' in';
  function time(p,ms,day=false,minutes=false) {
    const options={timeZone:p.tz,hour:'numeric',hour12:true};
    if (day) Object.assign(options,{month:'short',day:'numeric'});
    if (minutes) options.minute='2-digit';
    return new Date(ms).toLocaleString('en-US',options);
  }
  function summary(p,w) {
    if (!w || w.total===null) return 'Snow estimate unavailable';
    return inches(w.total)+' of new snow';
  }
  return {towns,valid,preset,resolved,place,forecast,depth,snow,ground,inches,time,summary,query};
});
