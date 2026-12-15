/* Explicitly installed only for /michigan-paddling-map/trips/. No external requests cached. */
'use strict';
const BASE='/michigan-paddling-map/trips/',CACHE='ciz-paddling-library-v1',FILES=[BASE,BASE+'library.js',BASE+'view.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES);await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('ciz-paddling-library-')&&name!==CACHE)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==self.location.origin||!FILES.includes(u.pathname)||u.search)return;
 const cachePromise=caches.open(CACHE);
 const update=cachePromise.then(async cache=>{const response=await fetch(req);if(response.ok&&response.type!=='opaque')await cache.put(u.pathname,response.clone());return response;});
 event.waitUntil(update.then(()=>undefined).catch(()=>undefined));
 event.respondWith(cachePromise.then(async cache=>(await cache.match(u.pathname))||update));
});
