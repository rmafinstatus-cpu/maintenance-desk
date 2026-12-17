/* Maintenance Desk service worker: caches app shell only (API calls always go to network). */
var CACHE = 'md-shell-v11';
var SHELL = ['/', '/index.html', '/css/app.css', '/js/app.js', '/js/fb.js', '/js/config.js', '/manifest.json', '/icon.svg', '/vendor/firebase-app-compat.js', '/vendor/firebase-auth-compat.js', '/vendor/firebase-firestore-compat.js'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE && k.indexOf('md-photos') !== 0; }).map(function (k) { return caches.delete(k); })); }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // network-first so new deployments show immediately; cache is the offline fallback
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); return r;
  }).catch(function () { return caches.match(e.request).then(function (r) { return r || caches.match('/index.html'); }); }));
});
