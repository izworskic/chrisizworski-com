"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const script = fs.readFileSync(path.join(root, "public/assets/soo-winter-guide-measurement.js"), "utf8");
const html = fs.readFileSync(path.join(root, "public/soo-locks/index.html"), "utf8");
const exposure = "soo_winter_guide_exposure", open = "soo_winter_guide_open";
function setup({analytics=true, observer=true, visible=true, found=true} = {}) {
  const calls=[], winHandlers={}, docHandlers={};
  const child={}, link={contains: t=>t===link||t===child};
  let io, disconnects=0, observes=0;
  const document={
    visibilityState:visible?"visible":"hidden",
    querySelector: selector=> {
      assert.match(selector, /great-lakes-winter-freighter-guide/);
      return found?link:null;
    },
    addEventListener: (type, fn)=>docHandlers[type]=fn
  };
  const window={
    gtag:analytics?((...args)=>calls.push(args)):undefined,
    addEventListener:(type,fn)=>winHandlers[type]=fn,
    IntersectionObserver:observer?class {
      constructor(fn, options){io=fn;assert.equal(options.threshold[0],0.5)}
      observe(){observes++}
      unobserve(){}
      disconnect(){disconnects++}
    }:undefined
  };
  vm.runInNewContext(script,{window,document});
  return {
    calls, window, document, link, child, names:()=>calls.map(c=>c[1]),
    view:(ratio, intersect=true)=>io?.([{target:link,intersectionRatio:ratio,isIntersecting:intersect}]),
    click:(overrides={})=>winHandlers.click?.({target:child,button:0,isTrusted:true,defaultPrevented:false,...overrides}),
    visibility:state=>{document.visibilityState=state;docHandlers.visibilitychange?.()},
    disconnects:()=>disconnects, observes:()=>observes
  };
}
test("the existing link, placement and normal navigation are retained",()=>{
  const anchor='<a href="/great-lakes-winter-freighter-guide/" data-track-tool="winter-freighter-guide" data-placement="soo-schedule-handoff">Choose a winter ship-watching spot</a>';
  assert.equal(html.split(anchor).length,2);
  assert.equal(html.split('/assets/soo-winter-guide-measurement.js').length,2);
  assert.ok(html.indexOf('id="soo-schedule-answer"')<html.indexOf(anchor));
  assert.match(html, /rel="canonical" href="https:\/\/chrisizworski\.com\/soo-locks\//);
  assert.match(html, /https:\/\/chrisizworski\.com\/#person/);
  assert.doesNotMatch(script, /preventDefault\(|stopPropagation\(|localStorage|sessionStorage|fetch\(/);
});
test("visibility qualifies once, then exact activation qualifies once",()=>{
  const s=setup();
  s.view(.49); s.view(.75,false);
  assert.deepEqual(s.names(),[]);
  s.view(.5);s.view(1);s.click();s.click();
  assert.deepEqual(s.names(),[exposure,open]);assert.equal(s.disconnects(),1);
  for(const call of s.calls){assert.equal(call[0],"event");assert.deepEqual(Object.keys(call[2]),["transport_type"])}
});
test("hidden document does not count visibility; reobserve on return",()=>{
  const s=setup({visible:false});s.view(1);
  assert.deepEqual(s.names(),[]);s.visibility("visible");assert.equal(s.observes(),2);
  s.view(.7);assert.deepEqual(s.names(),[exposure]);
});
test("other links, cancellation, untrusted and auxiliary events are ignored",()=>{
  const s=setup();s.click({target:{}});s.click({defaultPrevented:true});s.click({isTrusted:false});s.click({button:1});
  assert.deepEqual(s.names(),[]);
  s.click();assert.deepEqual(s.names(),[exposure,open]);
});
test("without intersection observer, an actual activation is the only exposure proof",()=>{
  const s=setup({observer:false});s.click();s.click();assert.deepEqual(s.names(),[exposure,open]);
});
test("missing analytics and missing link are harmless; retry after analytics appears",()=>{
  const s=setup({analytics:false});s.view(1);s.click();assert.deepEqual(s.names(),[]);
  s.window.gtag=(...args)=>s.calls.push(args);s.click();assert.deepEqual(s.names(),[exposure,open]);
  const t=setup({found:false});t.click();assert.deepEqual(t.names(),[]);
});
test("analytics exception never interrupts navigation",()=>{
  const s=setup();s.window.gtag=()=>{throw Error("blocked")};assert.doesNotThrow(()=>s.click());
  assert.deepEqual(s.names(),[]);
});
