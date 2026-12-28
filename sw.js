/* كاش التطبيق: الصفحة والسكربت من الشبكة أولًا (حتى تصل التحديثات)، والبيانات من الكاش أولًا. */
const CACHE = 'mishaf-v25';
const SHELL = ['./', 'index.html', 'app.js?v=25', 'styles.css?v=25', 'manifest.webmanifest', 'data/catalog.json', 'data/audio.json', 'data/usool.json', 'data/tajweed.json', 'version.json', 'fonts/UthmanicHafs-v-3.0.woff2', 'fonts/UthmanicWarsh-v-3.0.woff2', 'fonts/noto-naskh-0.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
function netFirst(req) {
  return fetch(req).then((res) => {
    if (res && res.status === 200) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')));
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const isDoc = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  const isCode = url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.webmanifest');
  if (isDoc || isCode) { e.respondWith(netFirst(e.request)); return; }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    if (res && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  })));
});
