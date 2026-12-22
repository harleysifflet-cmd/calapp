// Offline support: app shell is network-first (so updates arrive), MediaPipe files are cache-first.
const SHELL = 'calapp-shell-v3';
const LIBS = 'calapp-libs-v1';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/exercises.js', 'js/checks.js', 'js/tracker.js', 'js/planner.js', 'js/tink.js', 'manifest.webmanifest', 'icons/icon-180.png',
  'img/tink/full.png', 'img/tink/determined.png', 'img/tink/shout.png', 'img/tink/smirk.png', 'img/tink/cheer.png', 'img/tink/worried.png', 'img/tink/sleepy.png',
  'img/tink/pose-ready.png', 'img/tink/pose-salute.png', 'img/tink/pose-aim.png', 'img/tink/pose-cheer.png', 'img/tink/pose-worried.png', 'img/tink/pose-rest.png', 'img/tink/pose-tapping.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('calapp-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const isLib = ['cdn.jsdelivr.net', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname);
  if (isLib) {
    e.respondWith(caches.open(LIBS).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
  } else if (url.origin === location.origin) {
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request)));
  }
});
