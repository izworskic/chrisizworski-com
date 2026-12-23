'use strict';
// Pinned contract independent of the production configuration. Synthetic
// timings and paths are test inputs, never observations or historical means.
const FIXED_COORDINATES = {
  queensboro: '-73.945676,40.753077;-73.954645,40.756973;-73.961504,40.760051',
  'queens-midtown': '-73.954909,40.74153;-73.965524,40.746098;-73.972617,40.745956',
  'hugh-carey': '-74.005703,40.682205;-74.012714,40.694155;-74.015183,40.704988',
  brooklyn: '-73.990975,40.701551;-73.996318,40.705783;-74.001687,40.710055',
  williamsburg: '-73.9586,40.7097;-73.972211,40.713747;-73.9853,40.7181',
  manhattan: '-73.9876,40.70209;-73.99103,40.70835;-73.99485,40.7158',
  rfk: '-73.925666,40.799503;-73.927788,40.800378;-73.93128,40.79427',
  verrazzano: '-74.05227,40.60395;-74.04493,40.60628;-74.03916,40.60818',
};
const FIXED_BEARINGS = {
  queensboro: '300,35;300,35;300,35', brooklyn:'316,35;316,35;316,35',
  'queens-midtown':'278,35;312,35;253,35', 'hugh-carey':'334,35;340,37;10,35',
  manhattan:'340,45;340,45;', rfk:'300,45;300,45;210,60', verrazzano:'67,45;67,45;67,45'
};
const FIXED_RADII = { queensboro:'28;35;30', brooklyn:'30;35;30', 'queens-midtown':'35;40;30', 'hugh-carey':'35;40;35', rfk:'50;30;50' };
const VERIFIED = ['queensboro','queens-midtown','hugh-carey','brooklyn'];
function routeBody(id='queensboro'){
  const points = FIXED_COORDINATES[id].split(';').map(point=>point.split(',').map(Number));
  const [a,b,c]=points;
  const coordinates = id==='queens-midtown'
    ? [a,[-73.9592,40.7424],[-73.961,40.743],b,[-73.968,40.7477],[-73.9694,40.7481],[-73.9708,40.7476],c]
    : id==='hugh-carey' ? [a,[-74.007,40.6853],b,[-74.01555,40.7016],[-74.0156,40.703],c] : points;
  const distance = {queensboro:1545,brooklyn:1308,'queens-midtown':1847,'hugh-carey':2703,
    williamsburg:2400,manhattan:1652,rfk:1614,verrazzano:1205}[id];
  return { code:'Ok',waypoints:points.map(location=>({distance:2,location})),
    routes:[{duration:id==='queensboro'?480:240,duration_typical:300,distance,
      ...(VERIFIED.includes(id)?{geometry:{type:'LineString',coordinates}}:{}),legs:[]}] };
}
function idFor(url){
  const coords=decodeURIComponent(new URL(url).pathname.split('/').pop());
  return Object.keys(FIXED_COORDINATES).find(key=>FIXED_COORDINATES[key]===coords);
}
module.exports={FIXED_BEARINGS,FIXED_COORDINATES,FIXED_RADII,VERIFIED,routeBody,idFor};
