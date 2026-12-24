// يحفظ ملفات الصفحة على الهاتف لتفتح دون اتصال. غيّر الرقم هنا وفي app.js مع كل تحديث للملفات.
const N = 12, V = 'field-' + N;
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'manifest.json', 'logo.png', 'bg.jpg', 'icon-192.png', 'icon-512.png', 'almarai-400.ttf', 'almarai-700.ttf', 'almarai-800.ttf'];
// رقم النسخة في العنوان يتجاوز أي نسخة محفوظة في الطريق. ولا تُعتمد النسخة إلا إذا كان app.js منها فعلًا
async function put(c, f) {
  const r = await fetch(new Request(f + '?v=' + N, { cache: 'reload' }));
  if (!r.ok) throw new Error(f);
  if (f === 'app.js' && !(await r.clone().text()).includes('const VER = ' + N + ';')) throw new Error('old app.js');
  await c.put(f, r);
}
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(f => put(c, f)))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('field-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); setTimeout(tell, 300); });
/** يخبر الصفحات المفتوحة بالنسخة الجديدة. الصفحة التي لا ترد نسخة قديمة، فتُعاد هي نفسها */
async function tell() {
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const m = new MessageChannel(), t = setTimeout(() => c.navigate(c.url).catch(() => {}), 2000);
    m.port1.onmessage = () => clearTimeout(t);
    c.postMessage({ ver: N }, [m.port2]);
  }
}
self.addEventListener('message', e => { if (e.data === 'ver' && e.source) e.source.postMessage({ ver: N }); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
