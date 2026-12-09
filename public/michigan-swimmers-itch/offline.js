/* Cache only scoped editorial/static assets; never cache weather, advisories, location or API responses. */
const CACHE="swimmers-itch-guide-static-v1",ROOT="/michigan-swimmers-itch/";
const PATHS=[ROOT,ROOT+"index.html",ROOT+"shore.css",ROOT+"shore.js",ROOT+"shore-engine.mjs",ROOT+"lake-io.mjs",ROOT+"lake-discovery.mjs",ROOT+"source-adapters.mjs",ROOT+"decision-evidence.mjs",ROOT+"crystal-lake/",ROOT+"higgins-lake/",ROOT+"glen-lake/",ROOT+"lake-leelanau/",ROOT+"lime-lake/",ROOT+"douglas-lake/",ROOT+"platte-lake/",ROOT+"burt-lake/"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PATHS))));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("swimmers-itch-guide-static-")&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener("fetch",event=>{const u=new URL(event.request.url);if(event.request.method!=="GET"||u.origin!==self.location.origin||u.search||!PATHS.includes(u.pathname))return;event.respondWith(fetch(event.request).catch(async()=>{const cached=await caches.match(event.request,{cacheName:CACHE});return cached||Response.error();}));});
