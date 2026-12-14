const version = 'libro-vuelo-v9-4';
const assets = ['./index.html', './style.css', './app.js', './pdf.js', './manifest.json', './icon.png', './apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(assets.map(path => new Request(path, {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith('libro-vuelo-') || key.startsWith('vuelo-')) && key !== version).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.open(version).then(cache => cache.match('./index.html'))));
  } else if (assets.some(path => new URL(path, self.registration.scope).href === request.url)) {
    event.respondWith(caches.open(version).then(cache => cache.match(request)).then(response => response || fetch(request)));
  }
});
