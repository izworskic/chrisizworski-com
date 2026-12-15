'use strict';
// Retired Dec 2026: background Web Push for Mackinac Bridge Live was removed (no push notifications on
// these tools). A browser that still has this worker registered fetches this file on its next update
// check, then removes itself. It never shows a notification.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      const subscription = self.registration.pushManager ? await self.registration.pushManager.getSubscription() : null;
      if (subscription) await subscription.unsubscribe();
    } catch (_) { /* nothing to unsubscribe */ }
    await self.registration.unregister();
  })());
});
