const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const html=fs.readFileSync("public/fall-color/index.html","utf8");

function setup(){
  const status={hidden:true,textContent:""};
  const active=new Set(), listeners={}, layers={}, created=[];
  const map={setView(){return this},on(event,fn){listeners[event]=fn;return this},hasLayer(layer){return active.has(layer)}};
  function makeLayer(url,options){
    const callbacks={};
    const layer={url,options,callbacks,on(event,fn){callbacks[event]=fn;return this},addTo(){active.add(this);return this}};
    created.push(layer);return layer;
  }
  const L={map:()=>map,tileLayer:makeLayer,layerGroup:()=>makeLayer(),control:{layers(base){Object.assign(layers,base);return {addTo(){}}}}};
  const start=html.indexOf("function buildMap(){"), end=html.indexOf("// How strongly a region",start);
  assert.ok(start>=0&&end>start);
  class Clock extends Date{static now(){return Date.parse("2026-12-06T12:00:00Z")}}
  const context={L,Date:Clock,document:{getElementById:id=>{assert.equal(id,"fallSatelliteStatus");return status}},drawMarkers(){}};
  vm.runInNewContext(html.slice(start,end)+"\nbuildMap();",context);
  function choose(name){
    for(const l of Object.values(layers))active.delete(l);
    active.add(layers[name]);listeners.baselayerchange({name,layer:layers[name]});
  }
  return {status,layers,active,choose};
}
test("NOAA-21 and NOAA-20 imagery are independent selectable layers; streets remain initial",()=>{
  const {layers,status,active}=setup();
  assert.deepEqual(Object.keys(layers),["Map","Streets","Satellite (NOAA-21)","Satellite (NOAA-20)"]);
  assert.ok(active.has(layers.Streets));
  assert.equal(status.hidden,true);
  for(const n of [21,20]){
    const l=layers[`Satellite (NOAA-${n})`];
    assert.equal(l.url,`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA${n}_CorrectedReflectance_TrueColor/default/2026-12-04/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`);
    assert.equal(l.options.maxNativeZoom,9);
    assert.equal(l.options.maxZoom,15);
  }
  assert.ok(!html.includes("VIIRS_SNPP_CorrectedReflectance_TrueColor"));
});
test("map selection and network failures disclose the source, date, limitations, and alternatives",()=>{
  const {layers,status,choose}=setup();
  choose("Satellite (NOAA-21)");
  assert.equal(status.hidden,false);
  assert.match(status.textContent,/NOAA-21.*2026-12-04 UTC/);
  assert.match(status.textContent,/Not a direct measurement of fall color/);
  layers["Satellite (NOAA-21)"].callbacks.tileerror();
  assert.match(status.textContent,/Some tiles could not be loaded.*NOAA-20.*Streets/);
  choose("Satellite (NOAA-20)");
  assert.match(status.textContent,/NOAA-20.*2026-12-04 UTC/);
  const text=status.textContent;
  layers["Satellite (NOAA-21)"].callbacks.tileerror();
  assert.equal(status.textContent,text);
  choose("Satellite (NOAA-21)");
  assert.doesNotMatch(status.textContent,/could not be loaded/);
  choose("Streets");
  assert.equal(status.hidden,true);
  assert.equal(status.textContent,"");
});
