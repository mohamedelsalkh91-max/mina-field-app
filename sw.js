// يحفظ ملفات الصفحة على الهاتف لتفتح دون اتصال. غيّر الرقم مع كل تحديث للملفات.
const V = 'field-10';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'manifest.json', 'logo.png', 'bg.jpg', 'icon-192.png', 'icon-512.png', 'almarai-400.ttf', 'almarai-700.ttf', 'almarai-800.ttf'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('field-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
