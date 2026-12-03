(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ais-movement.js'));
  else root.SaginawShipEvidence = factory(root.GreatLakesAisEvidence);
})(typeof window === 'object' ? window : this, function (ais) {
  'use strict';

  const MAX_OFFSET = 0.24, MAX_FIX_AGE = 10 * 60000, MAX_PAIR_GAP = 4 * 60000;
  const validNumber = x => typeof x === 'number' && Number.isFinite(x);
  const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(validNumber);
  const speed = v => validNumber(v?.speedKnots) && v.speedKnots >= 0 && v.speedKnots <= 30 ? v.speedKnots : null;
  // Cargo and tanker AIS types are admitted. A reported type alone cannot identify tug-barge freight.
  const cargo = v => Number.isInteger(v?.shipType) && v.shipType >= 70 && v.shipType <= 89;
  const xy = p => [p[1] * 80.57, p[0] * 111.19];
  const length = p => Math.hypot(...p);
  const subtract = (a,b) => [a[0]-b[0], a[1]-b[1]];
  const separation = (a,b) => length(subtract(xy(a),xy(b)));

  function corridor(data) {
    if (!Array.isArray(data?.channel) || data.channel.length < 2 || !data.channel.every(validPoint) ||
        !validPoint(data?.park) || !Array.isArray(data?.docks)) throw Error('Invalid Saginaw geometry');
    const channel = data.channel.map(xy);
    const segments = [];
    let distance = 0;
    for (let i=1; i<channel.length; i++) {
      const a=channel[i-1], v=subtract(channel[i],a), len=length(v);
      if (len>0) { segments.push({a,v,len,start:distance}); distance+=len; }
    }
    if (!segments.length) throw Error('Empty Saginaw channel');

    function locate(pos) {
      if (!validPoint(pos)) return null;
      const geometry = xy(pos);
      let best = null;
      for (const s of segments) {
        const p = subtract(geometry,s.a);
        const f = Math.max(0,Math.min(1,(p[0]*s.v[0]+p[1]*s.v[1])/(s.len*s.len)));
        const offset = length(subtract(p,s.v.map(x=>x*f)));
        if (!best || offset < best.offset) best={km:s.start+f*s.len,offset,bearing:(Math.atan2(s.v[0],s.v[1])*180/Math.PI+360)%360};
      }
      return best;
    }

    const gate = locate(data.park).km;
    const docks = data.docks.filter(d=>typeof d.name==='string' && validPoint(d.point));

    function fix(v, now) {
      if (!cargo(v) || !/^\d{9}$/.test(String(v?.mmsi))) return null;
      const t=ais.utcMs(v.seen), age=now-t, p=[v.lat,v.lon], loc=locate(p);
      if (!validNumber(now) || !Number.isFinite(t) || age<0 || age>MAX_FIX_AGE ||
          !loc || loc.offset>MAX_OFFSET) return null;
      return { t, p, km:loc.km, bearing:loc.bearing, speed:speed(v) };
    }

    function inspect(latest, previous, now) {
      const a = fix(latest,now);
      if (!a) return null;
      const km = a.km - gate;
      const basis = {
        name:typeof latest.name==='string' && latest.name.trim() ? latest.name.trim().slice(0,80) : 'Reported cargo vessel',
        mmsi:String(latest.mmsi), p:a.p, km, seen:latest.seen
      };
      const b = String(previous?.mmsi)===basis.mmsi ? fix(previous,now) : null;
      const seconds = b ? (a.t-b.t)/1000 : 0;
      const delta = b ? a.km-b.km : 0;
      const knots = seconds>0 ? Math.abs(delta)*3600/(1.852*seconds) : Infinity;
      const aligned = ais.angularDifference(latest.course,a.bearing);
      const motion = seconds>=30 && seconds*1000<=MAX_PAIR_GAP && knots>=0.7 && knots<=16 &&
        a.speed>=0.8 && (delta>0 ? aligned!==null && aligned<=65 : aligned!==null && aligned>=115);
      if (motion && delta>0 && b.km<gate-0.025 && a.km>gate+0.025) return {...basis,state:'passed-upstream'};
      if (motion && delta<0 && b.km>gate+0.025 && a.km<gate-0.025) return {...basis,state:'passed-downstream'};
      if (Math.abs(km)<=0.32 && motion) return {...basis,state:'downtown',direction:delta>0?'upstream':'downstream'};
      if (km < -0.32) {
        const nearby = docks.map(d=>({name:d.name,dist:separation(d.point,a.p)})).sort((u,v)=>u.dist-v.dist);
        if (a.speed!==null && a.speed<=0.5 && nearby[0]?.dist<=0.13 &&
            (!nearby[1] || nearby[1].dist-nearby[0].dist>=0.035)) {
          return {...basis,state:'dock-area',dock:nearby[0].name};
        }
        if (motion) return {...basis,state:delta>0?'lower-upstream':'lower-downstream'};
      }
      if (km > 0.32 && motion) return {...basis,state:delta>0?'upper-upstream':'upper-downstream'};
      return {...basis,state:'direction-unconfirmed'};
    }

    return Object.freeze({locate,inspect,gate});
  }

  return Object.freeze({corridor, MAX_FIX_AGE, MAX_PAIR_GAP});
});
