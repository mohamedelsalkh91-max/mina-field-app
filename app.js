// التطبيق الميداني: يسجّل بنود دورات المياه بالصور، ويعمل دون اتصال ثم يرسل ما حُفظ.
// لا توجد هنا أي بيانات: كلها تأتي من السيرفر بعد الدخول.
(() => {
'use strict';
const API = window.FIELD_API_URL || 'https://script.google.com/macros/s/AKfycbz2nSWaOW7TUf_C8pqTh0a2QwnARtBoQOBUenxhoOsf6gP_nB_Gu_sCNnLop-Z6ns7n/exec';
const VER = 13;                                   // نسخة التطبيق، وتطابق رقم V في sw.js
const D0 = Date.UTC(2026, 11, 22);              // اليوم 1 في جدول البنود = 13 رجب 1448
const SN = ['لم يُنفَّذ', 'قيد التنفيذ', 'تم التنفيذ', 'بانتظار الاعتماد', 'في انتظار الإرسال'], SC = ['#8a93a3', '#E0A030', '#1E8E5A', '#3F78BD', '#7E57C2'];
const FAR = 50;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const L = x => '\u2066' + x + '\u2069';          // يمنع انعكاس أرقام مثل 9-6 داخل النص العربي
const LE = x => L(esc(x));
const hd = z => z <= 18 ? (z + 12) + ' رجب' : (z - 18) + ' شعبان';
const isoDay = () => new Date(Date.now() + 108e5).toISOString().slice(0, 10);
const today = () => Math.floor((Date.now() + 108e5 - D0) / 864e5) + 1;
const cnt = (n, a, b, c) => n === 1 ? a : n === 2 ? b : n <= 10 ? n + ' ' + c : n + ' ' + a.split(' ')[0];
const RY = { timeZone: 'Asia/Riyadh' };
const hijri = d => new Intl.DateTimeFormat('ar-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', ...RY }).format(d).replace(/\s*هـ/, '');
const greg = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', ...RY }).format(d);
const hm = d => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', ...RY }).format(d);
const ic = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = { home: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>', map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>', out: '<path d="M12 16V5M7 10l5-5 5 5M4 19h16"/>', back: '<path d="M9 5l7 7-7 7"/>', team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M17 8v6M14 11h6"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>' };

/* ---------- التخزين على الهاتف ---------- */
let dbp;
const db = () => dbp || (dbp = new Promise((ok, no) => {
  const r = indexedDB.open('field', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('q', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
}));
const tx = async (st, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(st, mode), r = fn(t.objectStore(st)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); };
const kv = { get: k => tx('kv', 'readonly', s => s.get(k)), set: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)), del: k => tx('kv', 'readwrite', s => s.delete(k)) };
const qAll = () => tx('q', 'readonly', s => s.getAll()), qPut = r => tx('q', 'readwrite', s => s.put(r)), qDel = id => tx('q', 'readwrite', s => s.delete(id));

/* ---------- الاتصال بالسيرفر ---------- */
class Srv extends Error {}
async function call(fn, d = {}, ms = 90000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    // نوع النص العادي يجنّب طلب التحقق المسبق الذي لا يدعمه Apps Script
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn, token: S.token, ...d }), signal: c.signal });
    const j = JSON.parse(await r.text());
    if (j.ok) return j.v;
    const e = new Srv(j.err); e.final = j.final; throw e;
  } finally { clearTimeout(t); }
}

/* ---------- الحالة ---------- */
const G = { d: null, v: null, w: 0, h: 0, img: new Map(), tents: null }; // الخريطة
const S = { v: 'load', sat: true, am: 'map', fc: '', fs: '', fo: false, ps: new Set(), ns: new Set(), sm: 'w', paint: false, token: null, me: null, q: [], net: navigator.onLine, busy: false, ft: 'all' };
const items = () => S.me.items.flatMap(g => g[1]), titems = () => (S.me.titems || []).flatMap(g => g[1]), item = id => items().concat(titems()).find(i => i[0] === id);
const isT = k => !!k && k.slice(0, 2) === 't:';
/** الدورة، أو أعمال الشاخص نفسه إن بدأ المعرّف بـ t: */
function W(k) {
  if (!isT(k)) return S.me.wc.find(w => w.k === k);
  const camp = k.slice(2), c = S.me.camps[camp]; if (!c || !(S.me.tents || {})[camp]) return undefined;
  return { k, camp, name: 'أعمال الشاخص', co: c.co, sq: c.sq, p: c.p, tent: true, get st() { return S.me.tents[camp]; }, set st(v) { S.me.tents[camp] = v; } };
}
/* الخيام: القيمة رقم واحد لكل الخيام، أو نص أول خانة فيه هي العامة ثم خانة لكل خيمة («.» = العامة)، كما في المنصة */
const tv = (x, n) => { if (!x) return 0; if (typeof x === 'number') return x; const c = x[n]; return +(c && c !== '.' ? c : x[0]); };
function campIdx() { // ترتيب الخيمة داخل شاخصها هو رقمها
  if (!S.tn || G.ix && G.ixs === S.tn) return G.ix || {};
  const T = S.tn, a = G.a = new Uint16Array(Uint8Array.from(atob(T.b), c => c.charCodeAt(0)).buffer), o = {};
  for (let i = 0; i < T.n; i++) { const c = T.c[a[i]]; (o[c] = o[c] || []).push(i); }
  G.ixs = S.tn; return G.ix = o;
}
const nTent = c => S.map && S.map.c[c] && S.map.c[c][6] || (campIdx()[c] || []).length;
const tMemo = new Map();
/** حالة كل خيمة في بند: مصفوفة تبدأ من 1 */
function tStat(camp, id) {
  const st = (S.me.tents || {})[camp] || {}, n = nTent(camp), q = waiting().filter(r => r.k === 't:' + camp && r.item === id), key = camp + '|' + id, m = tMemo.get(key);
  if (m && m.st === st && m.q === q.length && m.n === n) return m.a;
  const p = st._p && st._p[id], a = new Uint8Array(n + 1);
  for (let i = 1; i <= n; i++) a[i] = tv(p, i) ? 3 : tv(st[id], i);
  q.forEach(r => r.ns.forEach(i => { a[i] = 4; }));
  tMemo.set(key, { st, q: q.length, n, a }); return a;
}
const tCnt = (camp, id) => { const c = [0, 0, 0, 0, 0], a = tStat(camp, id); for (let i = 1; i < a.length; i++) c[a[i]]++; return c; };
const tLate = (camp, m) => { if (!m[3] || m[3] >= today()) return false; const c = tCnt(camp, m[0]); return c[0] + c[1] > 0; };
/** ملخص أعمال الشاخص: مجموع حالات الخيام في كل البنود، وعدد البنود المتأخرة */
const tSum = camp => { const c = [0, 0, 0, 0, 0]; let late = 0; titems().forEach(m => { tCnt(camp, m[0]).forEach((x, i) => { c[i] += x; }); if (tLate(camp, m)) late++; }); return { c, late, n: c.reduce((a, b) => a + b, 0) }; };
const nsTxt = (ns, camp) => { if (ns.length === nTent(camp)) return 'كل الخيام'; const o = []; ns.forEach(n => { const l = o[o.length - 1]; if (l && l[1] === n - 1) l[1] = n; else o.push([n, n]); }); if (o.length > 6) return ns.length + ' خيمة'; return (ns.length > 1 ? 'الخيام ' : 'الخيمة ') + L(o.map(x => x[0] === x[1] ? x[0] : x[0] + '-' + x[1]).join(', ')); };
const mine = () => S.q.filter(r => r.email === S.me.email);
const waiting = () => mine().filter(r => r.s === 'wait'), bad = () => mine().filter(r => r.s === 'bad');
/** حالة البند كما يراها المراقب: المحفوظ على الهاتف أولًا، ثم ما وصل إلى السيرفر */
function stat(w, id) {
  if (waiting().some(r => r.k === w.k && r.item === id)) return 4;
  if (w.st._p && w.st._p[id]) return 3;
  return w.st[id] || 0;
}
const isLate = (w, m) => m[3] && m[3] < today() && [0, 1].includes(stat(w, m[0]));
const lateN = w => items().filter(m => isLate(w, m)).length;
const sum = w => { const c = [0, 0, 0, 0, 0]; items().forEach(m => c[stat(w, m[0])]++); return c; };
const whole = c => c[2] === items().length ? 2 : c[0] === items().length ? 0 : 1;

/* ---------- أجزاء الواجهة ---------- */
const pill = i => `<span class="pl s${i === 4 ? 3 : i}">${SN[i]}</span>`;
const bar = c => `<div class="br">${[2, 3, 4, 1, 0].map(i => `<u style="width:${c[i] / (c.reduce((a, b) => a + b, 0) || 1) * 100}%;background:${SC[i]}"></u>`).join('')}</div>`;
const netBtn = () => `<button class="net ${S.busy ? 'bz' : S.net ? '' : 'off'}" data-a="sync"><i></i><span>${S.busy ? 'جارٍ الإرسال' : S.net ? 'متصل' : 'دون اتصال'}<small>نسخة ${VER}</small></span></button>`;
const head = (t, p, back) => `<div class="hd">${back ? `<button class="ic" data-a="back" aria-label="رجوع">${ic(I.back)}</button>` : '<span class="em"></span>'}<div><h2>${t}</h2><p>${p}</p></div>${netBtn()}${back ? '' : `<button class="ic" data-a="acc" aria-label="الحساب">${ic(I.user)}</button>`}</div>`;
const nav = () => `<nav class="nv">${[['home', 'مهامي'], ['map', 'الخريطة'], ...(S.me.admin ? [['team', 'الإسناد']] : []), ['out', 'الإرسال']].map(([v, t]) => { const n = v === 'out' ? waiting().length + bad().length : 0; return `<button data-a="tab" data-v="${v}" class="${S.v === v ? 'on' : ''}">${ic(I[v])}${t}${n ? `<b>${n}</b>` : ''}</button>`; }).join('')}</nav>`;

/* ---------- التثبيت على الهاتف ---------- */
let ask = null; // طلب التثبيت من المتصفح (أندرويد وكمبيوتر)
const asApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(navigator.userAgent);
// انتقل التطبيق إلى عنوان جديد: العنوان القديم يرسل ما حُفظ عليه أولًا، ثم يدل على الجديد
const NEW = 'https://hajj48-field.github.io/', MOVED = location.hostname.endsWith('.github.io') && !NEW.includes(`//${location.hostname}/`);
const moved = () => { if (!MOVED) return ''; const n = S.q.filter(r => r.s === 'wait').length; return n ? `<div class="al y">انتقل التطبيق إلى عنوان جديد. على هذه النسخة ${cnt(n, 'تسجيل واحد لم يُرسل', 'تسجيلان لم يُرسلا', 'تسجيلات لم تُرسل')} بعد. ${S.me ? 'اتصل بالشبكة حتى يكتمل الإرسال' : 'ادخل بحسابك ليُرسَل'}، ثم يظهر رابط العنوان الجديد هنا.</div>` : `<div class="al y">انتقل التطبيق إلى عنوان جديد. ثبّته من الرابط، ثم احذف هذه النسخة من الهاتف.<a class="b" style="display:grid;place-items:center;margin-top:10px;text-decoration:none" href="${NEW}" target="_blank" rel="noopener">فتح العنوان الجديد</a></div>`; };
const inst = () => MOVED || asApp() || !(ask || IOS || ANDROID) ? '' : '<button class="b o" type="button" data-a="install">تثبيت التطبيق على الهاتف</button>';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; if (S.v === 'login' || S.v === 'home') R(); });
addEventListener('appinstalled', () => { ask = null; S.sh = null; toast('ثُبّت التطبيق. افتحه من أيقونته على شاشة الهاتف.'); });

/* ---------- الشاشات ---------- */
const V = {};
/* ---------- الخريطة ---------- */
// رسم واحد لشاشتي «الخريطة» و«الإسناد»: تحريك بإصبع، وتكبير بإصبعين، وضغطة للاختيار
const PX = 8, ZMAX = 14, WEAK = (navigator.deviceMemory || 4) <= 3, DP = () => Math.min(WEAK ? 1.5 : 2.5, devicePixelRatio || 1), TILES = WEAK ? 70 : 160;
function geo() {
  if (!S.map || G.src === S.map) return G.d;
  G.src = S.map; G.v = null; G.tents = null;
  const c = Object.entries(S.map.c), p0 = c.find(([, o]) => o[1].length)[1][1][0], kx = 111320 * Math.cos(p0[1] * Math.PI / 180), P = q => [(q[0] - p0[0]) * kx, (p0[1] - q[1]) * 110700];
  G.P = P; G.L = q => [q[0] / kx + p0[0], p0[1] - q[1] / 110700];
  G.d = c.map(([id, o]) => {
    const r = { id, sq: o[0], co: o[2], n: o[3], ap: o[5], p: o[1].map(P) };
    if (!r.p.length) { if (!o[4]) return null; [r.x, r.y] = P(o[4]); r.x0 = r.x1 = r.x; r.y0 = r.y1 = r.y; r.lw = 0; return r; }
    const X = r.p.map(q => q[0]), Y = r.p.map(q => q[1]); r.x0 = Math.min(...X); r.x1 = Math.max(...X); r.y0 = Math.min(...Y); r.y1 = Math.max(...Y);
    r.path = new Path2D(); r.p.forEach((q, i) => i ? r.path.lineTo(q[0], q[1]) : r.path.moveTo(q[0], q[1])); r.path.closePath();
    // مكان الرقم: أعرض مقطع أفقي داخل الحدود، ليبقى داخل الشاخص مهما كان شكله
    r.lw = 0;
    for (let i = 3; i <= 7; i++) {
      const y = r.y0 + (r.y1 - r.y0) * i / 10, c = [];
      r.p.forEach((a, j) => { const b = r.p[(j + 1) % r.p.length]; if ((a[1] > y) !== (b[1] > y)) c.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
      c.sort((a, b) => a - b);
      for (let j = 0; j + 1 < c.length; j += 2) if (c[j + 1] - c[j] > r.lw * (i === 5 ? 1 : 1.08)) { r.lw = c[j + 1] - c[j]; r.x = (c[j] + c[j + 1]) / 2; r.y = y; }
    }
    return r;
  }).filter(Boolean);
  return G.d;
}
function frame(l, pad = 60, top = 2.2) {
  if (!l.length) l = G.d;
  const x0 = Math.min(...l.map(r => r.x0)), x1 = Math.max(...l.map(r => r.x1)), y0 = Math.min(...l.map(r => r.y0)), y1 = Math.max(...l.map(r => r.y1));
  const k = Math.min(G.w / (x1 - x0 + pad), G.h / (y1 - y0 + pad), top);
  G.v = { k, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}
/* الصورة الجوية: بلاطات الخريطة نفسها المستخدمة في المنصة */
const TILE = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const lonX = (l, n) => (l + 180) / 360 * n, latY = (l, n) => { const a = l * Math.PI / 180; return (1 - Math.log(Math.tan(a) + 1 / Math.cos(a)) / Math.PI) / 2 * n; };
const xLon = (x, n) => x / n * 360 - 180, yLat = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
function sat(g, X, Y, dp) {
  const v = G.v, a = G.L([v.x - G.w / 2 / v.k, v.y - G.h / 2 / v.k]), b = G.L([v.x + G.w / 2 / v.k, v.y + G.h / 2 / v.k]);
  const z1 = Math.max(12, Math.min(19, Math.ceil(Math.log2(145700 * v.k * Math.min(dp, 1.6)) - .3)));
  for (const z of z1 > 14 && !WEAK ? [z1 - 3, z1] : [z1]) {
    const n = 2 ** z;
    for (let x = Math.floor(lonX(a[0], n)); x <= lonX(b[0], n); x++) for (let y = Math.floor(latY(a[1], n)); y <= latY(b[1], n); y++) {
      const u = TILE(z, x, y); let i = G.img.get(u);
      if (!i) { i = new Image(); i.onload = paint; i.onerror = () => setTimeout(() => G.img.delete(u), 5000); i.src = u; } else G.img.delete(u);
      G.img.set(u, i); // الأحدث استخدامًا في آخر القائمة
      if (!i.complete || !i.naturalWidth) continue;
      const p = G.P([xLon(x, n), yLat(y, n)]), q = G.P([xLon(x + 1, n), yLat(y + 1, n)]), l = Math.floor(X(p[0]) * dp), t = Math.floor(Y(p[1]) * dp);
      g.drawImage(i, l, t, Math.ceil(X(q[0]) * dp) - l, Math.ceil(Y(q[1]) * dp) - t);
    }
  }
  while (G.img.size > TILES) G.img.delete(G.img.keys().next().value);
}
const poly6 = (k, x, y) => k[0] + k[1] * x + k[2] * y + k[3] * x * y + k[4] * x * x + k[5] * y * y;
function tentQuad(i) {
  const T = S.tn, a = G.a, n = T.n, x = a[n + i] / 10, y = a[2 * n + i] / 10, t = a[3 * n + i], d = T.d[t >> 10], r = ((t & 1023) + .5) / 1024 * Math.PI, c = Math.cos(r), s = Math.sin(r), h = d[1] / 2 - .2, w = d[0] / 2 - .2;
  return [[h, w], [-h, w], [-h, -w], [h, -w]].map(([u, v]) => { const X = (x + u * c - v * s) / 1e3, Y = (y + u * s + v * c) / 1e3; return G.P([poly6(T.x, X, Y), poly6(T.y, X, Y)]); });
}
/** الخيام مجمّعة في مربعات 150 مترًا، فلا يُرسم إلا ما يظهر على الشاشة */
function tents() {
  if (G.tents || !S.tn || !G.P) return G.tents;
  campIdx(); const m = new Map();
  for (let i = 0; i < S.tn.n; i++) {
    const q = tentQuad(i), k = Math.floor(q[0][0] / 150) + ',' + Math.floor(q[0][1] / 150);
    let o = m.get(k); if (!o) m.set(k, o = { p: new Path2D(), x: Math.floor(q[0][0] / 150) * 150, y: Math.floor(q[0][1] / 150) * 150 });
    q.forEach((e, j) => j ? o.p.lineTo(e[0], e[1]) : o.p.moveTo(e[0], e[1])); o.p.closePath();
  }
  return G.tents = [...m.values()];
}
/** خيام شاخص واحد بأركانها، ورقم كل خيمة هو رقمها في المنصة */
function campTents(c) {
  G.ct = G.ct && G.ct.src === S.tn && G.ct.P === G.P ? G.ct : { src: S.tn, P: G.P, m: {} };
  return G.ct.m[c] || (G.ct.m[c] = (campIdx()[c] || []).map((i, j) => { const q = tentQuad(i); return { n: j + 1, q, x: (q[0][0] + q[2][0]) / 2, y: (q[0][1] + q[2][1]) / 2, w: Math.min(Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]), Math.hypot(q[1][0] - q[2][0], q[1][1] - q[2][1])) }; }));
}
const kMin = () => Math.min(G.w, G.h) / 9000;
function scale(f, px, py) { // يبقى ما تحت الإصبع في مكانه
  const v = G.v, k = Math.max(kMin(), Math.min(ZMAX, v.k * f)), ax = px - G.w / 2, ay = py - G.h / 2;
  v.x += ax / v.k - ax / k; v.y += ay / v.k - ay / k; v.k = k;
}
const owner = id => S.team && S.team.find(p => p.camps.includes(id));
/** [لون التعبئة، شفافيتها، لون الحد، شاخص مميز؟] */
const satOn = () => S.v === 'tn' ? !!S.tsat : S.sat;
function look(r) {
  const base = S.sat ? ['#fff', .1, '#ffe9bd', 0] : ['#f3ede2', 1, '#8d7a5c', 0];
  if (S.v === 'asg') {
    if (S.ps.has(r.id)) return ['#1E5FBF', .72, '#fff', 1];
    const o = owner(r.id);
    if (!shown(r)) return ['#101e34', S.sat ? .45 : .12, 'rgba(255,255,255,.25)', -1];
    return o && o.email !== S.who ? ['#8f6fd0', .6, '#fff', 0] : base;
  }
  if (S.v === 'tn') return ['#fff', S.tsat ? .12 : .6, S.tsat ? '#FFC83D' : '#B39465', 1];
  if (!S.me.camps[r.id]) return base;
  const x = S.lk[r.id] || (S.lk[r.id] = site(r.id));
  return [x.late ? '#9E2A2B' : SC[x.st], .62, '#fff', 1];
}
let raf = 0; const paint = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
/** أثناء السحب على هاتف بطيء تتحرك آخر صورة مرسومة نفسها، ثم يُعاد الرسم عند التوقف */
let rest = 0;
function slide() {
  const cv = $('#mc'), o = G.o, v = G.v; if (!cv || !o || G.ms < 25) return paint();
  const f = v.k / o.k; cv.style.transform = `translate(${G.w / 2 * (1 - f) + (o.x - v.x) * v.k}px,${G.h / 2 * (1 - f) + (o.y - v.y) * v.k}px) scale(${f})`;
  clearTimeout(rest); rest = setTimeout(paint, 110);
}
function draw() { const t = performance.now(); clearTimeout(rest); render(); G.ms = performance.now() - t; G.o = G.v && { ...G.v }; const cv = $('#mc'); if (cv) cv.style.transform = ''; }
function render() {
  const cv = $('#mc'); if (!cv || !G.v) return;
  const dp = DP(), g = cv.getContext('2d'), v = G.v, X = x => (x - v.x) * v.k + G.w / 2, Y = y => (y - v.y) * v.k + G.h / 2;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
  S.lk = {}; // يُحسب مرة لكل رسم
  const l = G.d.filter(r => (S.v !== 'tn' || r.id === S.c) && X(r.x1) > -20 && X(r.x0) < G.w + 20 && Y(r.y1) > -20 && Y(r.y0) < G.h + 20).map(r => [r, look(r)]).sort((a, b) => a[1][3] - b[1][3]);
  const world = () => g.setTransform(dp * v.k, 0, 0, dp * v.k, dp * (G.w / 2 - v.x * v.k), dp * (G.h / 2 - v.y * v.k));
  g.lineJoin = 'round';
  if (satOn()) sat(g, X, Y, dp);
  if (S.v !== 'tn' && v.k > (WEAK ? 1.1 : .7) && tents()) {
    world(); g.fillStyle = S.sat ? 'rgba(255,255,255,.72)' : '#fff'; g.strokeStyle = '#6f6555'; g.lineWidth = .7 / v.k;
    for (const t of G.tents) if (X(t.x + 170) > 0 && X(t.x - 20) < G.w && Y(t.y + 170) > 0 && Y(t.y - 20) < G.h) { g.fill(t.p); if (v.k > 1.2) g.stroke(t.p); }
  }
  for (const [r, [f, al, line, own]] of l) {
    const hit = r.id === S.hit; g.fillStyle = f; g.strokeStyle = hit ? '#FFC83D' : line;
    if (r.path) { world(); g.lineWidth = (hit ? 4 : own > 0 ? 2.2 : 1) / v.k; g.globalAlpha = al; g.fill(r.path); g.globalAlpha = 1; g.stroke(r.path); }
    else { g.setTransform(dp, 0, 0, dp, 0, 0); g.lineWidth = hit ? 4 : 2; g.beginPath(); g.arc(X(r.x), Y(r.y), Math.max(3.5, Math.min(10, v.k * 9)), 0, 7); g.globalAlpha = Math.max(al, own > 0 ? 1 : .5); g.fill(); g.globalAlpha = 1; g.stroke(); }
  }
  g.setTransform(dp, 0, 0, dp, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'ltr';
  const used = [], label = (t, x, y, z, own) => {
    const w = t.length * z * .6;
    if (used.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + z) / 2 * 1.15)) return;
    used.push([x, y, w, z]); g.font = `800 ${z}px Almarai, Tahoma, sans-serif`; g.lineWidth = 3.5; g.strokeStyle = own ? '#fff' : 'rgba(255,255,255,.88)'; g.strokeText(t, x, y); g.fillStyle = own ? '#9a1d1d' : '#14294a'; g.fillText(t, x, y);
  };
  if (S.v === 'tn') { // خيام الشاخص وحالة كل خيمة في البند
    if (S.tsat) { // الصورة الجوية داخل الشاخص فقط، وما حوله مغطى
      g.fillStyle = 'rgba(210,200,184,.94)'; g.beginPath(); g.rect(0, 0, G.w, G.h); for (const [r] of l) if (r.path) r.p.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))), g.closePath(); g.fill('evenodd');
    }
    const a = tStat(S.c, S.m); let hid = 0;
    for (const t of campTents(S.c)) {
      const on = S.ns.has(t.n); g.beginPath(); t.q.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath();
      g.fillStyle = on ? '#1E5FBF' : SC[a[t.n]]; g.globalAlpha = 1; g.fill(); g.globalAlpha = 1; g.lineWidth = on ? 2.5 : 1; g.strokeStyle = '#fff'; g.stroke();
      const z = Math.min(15, t.w * v.k * (t.n > 99 ? .46 : .56)); if (z < 6.5) hid++; else { g.font = `800 ${z}px Almarai, Tahoma, sans-serif`; g.fillStyle = '#fff'; g.fillText(t.n, X(t.x), Y(t.y) + 1); }
    }
    const e = $('#nh'); if (e) e.hidden = hid < a.length / 3;
  }
  // دورات شواخصك وأرقامها
  if (S.v === 'map' && v.k > .6) S.me.wc.forEach(w => {
    if (!w.ll) return; const q = G.P(w.ll), x = X(q[0]), y = Y(q[1]), no = w.name.match(/\d+$/);
    g.beginPath(); g.arc(x, y, no && v.k > 1 ? 10 : 6, 0, 7); g.fillStyle = lateN(w) ? '#9E2A2B' : SC[whole(sum(w))]; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
    if (no && v.k > 1) { g.font = '800 12px Almarai, Tahoma, sans-serif'; g.fillStyle = '#fff'; g.fillText(no[0], x, y + 1); }
  });
  // الأرقام: يظهر الرقم عندما يتسع له الشاخص، ورقم شواخصك والمحدد يظهر دائمًا ما لم يتداخل
  for (const [r, [, , , own]] of l.slice().reverse().sort((a, b) => (b[0].id === S.hit) - (a[0].id === S.hit))) {
    const top = own > 0 || r.id === S.hit, fit = r.path ? Math.min(r.lw * v.k * .95 / (r.id.length * .58), (r.y1 - r.y0) * v.k * .6) : v.k > .5 ? 11 : 0;
    if (own < 0 || S.v === 'tn' || fit < 8 && !top) continue;
    label(r.id, X(r.x), Y(r.y) - (r.path ? 0 : 17), Math.min(17, Math.max(fit, top ? 11.5 : 0)), top);
  }
  if (S.pos) { const q = G.P(S.pos); g.beginPath(); g.arc(X(q[0]), Y(q[1]), 8, 0, 7); g.fillStyle = '#1a73e8'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
}
function mount() { // يُستدعى بعد كل رسم للشاشة
  const cv = $('#mc'); if (!cv || !geo()) return;
  const b = cv.parentNode.getBoundingClientRect(), dp = DP();
  G.w = b.width; G.h = b.height; cv.width = Math.round(b.width * dp); cv.height = Math.round(b.height * dp);
  if (!G.v && S.v === 'tn') { const l = campTents(S.c); frame(l.length ? [{ x0: Math.min(...l.map(t => t.x)) - 8, x1: Math.max(...l.map(t => t.x)) + 8, y0: Math.min(...l.map(t => t.y)) - 8, y1: Math.max(...l.map(t => t.y)) + 8 }] : G.d.filter(r => r.id === S.c), 12, 6); }
  if (!G.v) frame(S.v === 'asg' && S.ps.size ? G.d.filter(r => S.ps.has(r.id)) : G.d);
  if (!cv.on) { cv.on = 1; touch(cv); }
  draw();
}
document.fonts.load('800 12px Almarai', '1').then(() => paint()).catch(() => {});
function touch(cv) {
  const pt = new Map(); let mv = 0, t0 = 0, many = false;
  const at = e => { const b = cv.parentNode.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); if (!pt.size) { mv = 0; t0 = Date.now(); many = false; } else many = true; pt.set(e.pointerId, at(e)); });
  cv.addEventListener('pointermove', e => {
    if (!pt.has(e.pointerId)) return;
    const a = pt.get(e.pointerId), b = at(e);
    if (pt.size === 1) { mv += Math.hypot(b[0] - a[0], b[1] - a[1]); if (S.v === 'tn' && S.paint && !many) { if (mv > PX) { const t = tentAt(...b); if (t && tStat(S.c, S.m)[t.n] !== 2 && !S.ns.has(t.n)) { S.ns.add(t.n); tcount(); paint(); } } pt.set(e.pointerId, b); return; } if (mv > PX || many) { G.v.x -= (b[0] - a[0]) / G.v.k; G.v.y -= (b[1] - a[1]) / G.v.k; } }
    else {
      const o = [...pt].find(([i]) => i !== e.pointerId)[1], m0 = [(a[0] + o[0]) / 2, (a[1] + o[1]) / 2], m1 = [(b[0] + o[0]) / 2, (b[1] + o[1]) / 2];
      G.v.x -= (m1[0] - m0[0]) / G.v.k; G.v.y -= (m1[1] - m0[1]) / G.v.k;
      scale(Math.hypot(b[0] - o[0], b[1] - o[1]) / Math.max(1, Math.hypot(a[0] - o[0], a[1] - o[1])), ...m1);
    }
    pt.set(e.pointerId, b); slide();
  });
  const up = e => { const p = pt.get(e.pointerId); pt.delete(e.pointerId); if (e.type === 'pointerup' && p && !pt.size && !many && mv <= PX && Date.now() - t0 < 700) tap(...p); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); scale(Math.exp(-e.deltaY * .0015), ...at(e)); slide(); }, { passive: false });
}
function tentAt(px, py) {
  const v = G.v, x = (px - G.w / 2) / v.k + v.x, y = (py - G.h / 2) / v.k + v.y;
  return campTents(S.c).find(t => { let s = 0; for (let i = 0; i < 4; i++) { const a = t.q[i], b = t.q[(i + 1) % 4]; s += Math.sign((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])); } return Math.abs(s) === 4; });
}
function tap(px, py) {
  if (S.v === 'tn') { const t = tentAt(px, py); if (!t) return; if (tStat(S.c, S.m)[t.n] === 2) return toast('هذه الخيمة معتمدة «تم التنفيذ»'); S.ns.has(t.n) ? S.ns.delete(t.n) : S.ns.add(t.n); tcount(); return draw(); }
  const v = G.v, x = (px - G.w / 2) / v.k + v.x, y = (py - G.h / 2) / v.k + v.y, g = document.createElement('canvas').getContext('2d');
  const r = G.d.find(r => r.path && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && g.isPointInPath(r.path, x, y)) || G.d.find(r => !r.path && Math.hypot(r.x - x, r.y - y) * v.k < 18);
  if (!r) { if (S.hit) { S.hit = null; draw(); } return; }
  if (S.v === 'asg') { if (!shown(r)) return; S.ps.has(r.id) ? S.ps.delete(r.id) : S.ps.add(r.id); count(); return draw(); }
  S.hit = r.id; S.sh = 'camp'; R();
}
const norm = t => t.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s]/g, '').replace(/[\\_-]/g, '/').toUpperCase();
function find(t) {
  t = norm(t); if (!t || !G.d) return null;
  const N = r => norm(r.id);
  return G.d.find(r => N(r) === t) || G.d.find(r => N(r).startsWith(t));
}
function fly(r) { S.hit = r.id; S.sh = null; G.v = { x: r.x, y: r.y, k: Math.max(1.2, Math.min(3, 150 / Math.max(r.x1 - r.x0, r.y1 - r.y0, 40))) }; draw(); }
const mapBox = () => S.map ? `<div class="mp"><canvas id="mc" role="img" aria-label="خريطة الشواخص"></canvas><button class="ly" data-a="sat" aria-pressed="${satOn()}">${satOn() ? 'إخفاء الصورة الجوية' : 'صورة جوية'}</button>${satOn() ? '<span class="at">© Esri, Maxar</span>' : ''}${S.v === 'tn' ? '<span class="nh" id="nh" hidden>قرّب لتظهر أرقام الخيام</span>' : ''}<div class="zb"><button data-a="zin" aria-label="تكبير">+</button><button data-a="zout" aria-label="تصغير">−</button></div>${S.v === 'map' ? `<button class="loc" data-a="locate" aria-label="موقعي على الخريطة">${ic('<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>')}</button>` : ''}</div>` : `<div class="cd"><p>${S.mapErr || 'جارٍ تحميل الخريطة…'}</p>${S.mapErr ? '<button class="b o" data-a="remap" style="margin-top:10px">إعادة المحاولة</button>' : ''}</div>`;
let mapping = null;
/** الخريطة ومخطط الخيام يُحفظان على الهاتف. لا يُستخدمان في التسجيل إلا إذا طابق ترقيمهما ترقيم السيرفر */
const mapOld = () => !S.map || S.map.tv !== S.me.tv || Date.now() - new Date(S.map.t) >= 864e5, tnOld = () => !S.tn || S.tn.v !== S.me.tv;
const tReady = c => !tnOld() && S.map && S.map.tv === S.me.tv && nTent(c) > 0 && (campIdx()[c] || []).length === nTent(c);
function loadMap(force) {
  if (mapping || !S.token || !S.me || !force && !mapOld() && !tnOld()) return mapping;
  S.mapErr = '';
  if (S.tn && S.map && (tnOld() || S.map.tv !== S.me.tv)) newer(true); // تغيّر الترقيم: قد يحتاج إلى نسخة أحدث من التطبيق أيضًا
  const m = force || mapOld() ? call('map').then(async m => { S.map = m; await kv.set('map', m).catch(() => {}); }) : null;
  const t = tnOld() ? call('tents').then(async t => { S.tn = t; G.tents = null; if (S.v === 'tn') { G.v = null; S.ns = new Set(); } await kv.set('tents', t).catch(() => {}); }) : null;
  mapping = Promise.allSettled([m, t]).then(r => {
    mapping = null;
    const e = r.map(x => x.reason).find(Boolean);
    if (e && e.message === 'AUTH') return relogin();
    if (e) S.mapErr = 'تعذّر تحميل الخريطة. تأكد من الشبكة.';
    if (['map', 'asg', 'tn', 'home', 'site'].includes(S.v) && !S.sh) R();
  });
  return mapping;
}

/* ---------- تحديث التطبيق نفسه ---------- */
let asked = 0, fresh = 0; // fresh: رقم النسخة الأحدث الجاهزة على الهاتف
/** يسأل عن نسخة أحدث عند فتح التطبيق والعودة إليه، وكل عشر دقائق وهو مفتوح */
function newer(now) {
  if (!('serviceWorker' in navigator) || !now && Date.now() - asked < 6e4) return;
  asked = Date.now(); navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
}
/** لا يُعاد فتح الصفحة أثناء تصوير أو كتابة أو اختيار خيام أو حفظ */
const canRenew = () => !S.sh && !S.wait && !S.busy && !S.raw && (['load', 'home', 'map', 'out', 'team', 'site', 'obj', 'notes'].includes(S.v) || S.v === 'tn' && !S.ns.size || S.v === 'login' && !($('#pw') && $('#pw').value));
function renew() {
  if (fresh <= VER || !canRenew() || sessionStorage.getItem('up') === String(fresh)) return;
  try { sessionStorage.setItem('up', fresh); sessionStorage.setItem('at', JSON.stringify({ v: S.v, c: S.c, k: S.k, m: S.m, sm: S.sm })); } catch (e) { return; }
  location.reload();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  if (!e.data || !e.data.ver) return;
  if (e.ports[0]) e.ports[0].postMessage(VER); // هذه النسخة تختار وقت إعادة الفتح بنفسها
  fresh = Math.max(fresh, e.data.ver); renew();
});
setInterval(() => { renew(); if (!document.hidden && Date.now() - asked > 6e5) newer(); }, 3000);

/* ---------- الإسناد (للمدير) ---------- */
const shown = r => (!S.fc || r.co === S.fc) && (!S.fs || r.sq === S.fs) && (!S.fo || !owner(r.id) || S.ps.has(r.id));
const diff = () => { const a = S.team.find(p => p.email === S.who), h = new Set(a.camps); return { add: [...S.ps].filter(c => !h.has(c)).map(c => { const o = owner(c); return [c, o ? o.email : '']; }), del: a.camps.filter(c => !S.ps.has(c)) }; };
const nCamp = n => cnt(n, 'شاخص واحد', 'شاخصان', n > 10 ? 'شاخصًا' : 'شواخص').replace(/^(\d+) شاخص$/, '$1 شاخصًا');
function count() { const p = $('.hd p'), d = diff(), b = $('[data-a=saveasg]'); if (p) p.textContent = `المحدد ${S.ps.size}`; if (b) { b.disabled = !(d.add.length + d.del.length) || !!S.wait; b.textContent = S.wait ? 'جارٍ الحفظ…' : 'حفظ الإسناد' + (d.add.length || d.del.length ? ` (${[d.add.length && 'إضافة ' + d.add.length, d.del.length && 'إلغاء ' + d.del.length].filter(Boolean).join('، ')})` : ''); } }
V.team = () => {
  const t = S.team, tot = S.map ? Object.keys(S.map.c).length : 0, n = t ? t.reduce((a, p) => a + p.camps.length, 0) : 0, o = t ? t.slice().sort((a, b) => a.me - b.me || a.name.localeCompare(b.name, 'ar')) : [];
  return head('إسناد الشواخص', t && tot ? `المسند ${n} من ${tot} شاخصًا` : 'المراقبون وشواخصهم') + `<div class="bd">${!t ? `<p class="sm">${S.teamErr || 'جارٍ التحميل…'}</p>` : o.map(p => `<button class="ac" data-a="who" data-v="${esc(p.email)}"><span style="flex:1">${esc(p.name)}${p.me ? ' (أنت، للتجربة)' : ''}<small>${p.active ? '' : 'الحساب موقوف · '}${p.camps.length ? p.camps.slice(0, 5).map(LE).join('، ') + (p.camps.length > 5 ? '…' : '') : 'لم يُسند إليه أي شاخص'}</small></span><span class="pl ${p.camps.length ? 's3' : 's0'}">${p.camps.length}</span></button>`).join('')}${t && !t.some(p => p.obs) ? '<div class="al y">لا يوجد مراقبون بعد.</div>' : ''}<p class="sm">لإضافة مراقب: افتح منصة متابعة التنفيذ، ثم تبويب «المستخدمون»، واختر الصلاحية «مراقب ميداني».<button class="b o" data-a="days">كشف حضور المراقبين</button></div>` + nav();
};
const aList = () => { const l = (G.d || []).filter(shown).sort((a, b) => S.ps.has(b.id) - S.ps.has(a.id) || a.id.localeCompare(b.id, 'en', { numeric: true })); return l.map(r => { const o = owner(r.id); return `<label class="ck"><input type="checkbox" data-c="asg" value="${esc(r.id)}" ${S.ps.has(r.id) ? 'checked' : ''}><span>${LE(r.id)}<small>${esc(r.co || 'دون شركة')} · المربع ${LE(r.sq || '—')}${o && o.email !== S.who ? ` · مع ${esc(o.name)}` : ''}</small></span></label>`; }).join('') || '<p class="sm">لا توجد نتائج.</p>'; };
V.asg = () => {
  const p = S.team.find(x => x.email === S.who), d = geo() || [], opt = (l, v, t) => `<option value="">${t}</option>` + [...new Set(l)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar', { numeric: true })).map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  return head(esc(p.name), `المحدد ${S.ps.size}`, 1) + `<div class="bd"><div class="sg">${[['map', 'الخريطة'], ['list', 'القائمة']].map(([k, t]) => `<button data-a="amode" data-v="${k}" class="${S.am === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <div class="b2"><select class="se" data-c="fc" aria-label="الشركة">${opt(d.map(r => r.co), S.fc, 'كل الشركات')}</select><select class="se" data-c="fs" aria-label="المربع">${opt(d.filter(r => !S.fc || r.co === S.fc).map(r => r.sq), S.fs, 'كل المربعات')}</select></div>
  <div class="b2"><button class="b o sm2" data-a="allon">تحديد الظاهر</button><button class="b o sm2" data-a="alloff">إلغاء الظاهر</button><button class="b o sm2 ${S.fo ? 'on' : ''}" data-a="free" aria-pressed="${!!S.fo}">غير المسند</button></div>
  ${S.am === 'map' ? mapBox() + '<div class="lg"><span><i style="background:#1E5FBF"></i>محدد</span><span><i style="background:#8f6fd0"></i>مع مراقب آخر</span><span><i style="background:#fff;outline:1px solid #8d7a5c"></i>غير مسند</span></div>' : `<div class="cd" style="padding:4px 14px" id="al">${aList()}</div>`}</div><div class="ft"><button class="b" data-a="saveasg"></button></div>`;
};
V.map = () => head('الخريطة', S.hit ? `الشاخص ${LE(S.hit)}` : 'كل الشواخص، وشواخصك ملوّنة') + `<div class="bd mb"><div class="b2"><input class="se" id="mf" data-i="mf" list="ml" autocomplete="off" enterkeyhint="search" dir="ltr" placeholder="ابحث برقم الشاخص" aria-label="ابحث برقم الشاخص"><datalist id="ml">${(geo() || []).map(r => `<option value="${esc(r.id)}">`).join('')}</datalist><button class="b o sm2" data-a="mine" ${Object.keys(S.me.camps).length ? '' : 'disabled'}>شواخصي</button><button class="b o sm2" data-a="allmap">منى كاملة</button></div>${mapBox()}<div class="lg">${[0, 1, 2].map(i => `<span><i style="background:${SC[i]}"></i>${SN[i]}</span>`).join('')}<span><i style="background:#9E2A2B"></i>متأخر</span></div></div>` + nav();


V.load = () => '<div class="lo"></div>';
V.login = () => `<div class="lo"><div class="bx"><img src="logo.png" alt="شركة جمال بكر حريري للاستشارات الهندسية"><h2>متابعة التنفيذ حج 48</h2>${moved()}${S.msg ? `<p class="er" role="alert">${esc(S.msg)}</p>` : ''}<form data-f="login"><label class="fd">البريد الإلكتروني<input id="em" type="email" autocomplete="username" dir="ltr" required value="${esc(S.em)}"></label><label class="fd">كلمة المرور<input id="pw" type="password" autocomplete="current-password" dir="ltr" required></label><button class="b" ${S.wait ? 'disabled' : ''}>${S.wait ? 'جارٍ الدخول…' : 'دخول'}</button></form>${inst()}<p class="sm" style="text-align:center">استخدم حساب منصة متابعة التنفيذ نفسه<br>نسخة ${VER}</p></div></div>`;
const site = camp => { const ws = S.me.wc.filter(w => w.camp === camp), wcC = [0, 0, 0, 0, 0]; let late = 0; ws.forEach(w => { sum(w).forEach((x, i) => { wcC[i] += x; }); late += lateN(w); }); const t = (S.me.tents || {})[camp] && titems().length ? tSum(camp) : null, all = wcC.map((x, i) => x + (t ? t.c[i] : 0)); return { ws, wcC, t, late: late + (t ? t.late : 0), pend: wcC[3] + (t ? titems().filter(m => tCnt(camp, m[0])[3]).length : 0), st: all[0] === all.reduce((a, b) => a + b, 0) ? 0 : all[2] === all.reduce((a, b) => a + b, 0) ? 2 : 1 }; };
const pct = c => { const n = c.reduce((a, b) => a + b, 0), p = n ? c[2] / n * 100 : 0; return (p && p < 1 ? 'أقل من 1' : Math.floor(p)) + '%'; };
/* ---------- الملاحظات ---------- */
/* ---------- الوصول بخرائط جوجل ---------- */
/** نقطة داخل حدود الشاخص [طول، عرض]، وإلا فموقع أول دورة فيه، وإلا فلا شيء */
function campLL(c) {
  const r = S.map && (geo() || []).find(x => x.id === c); if (r) return G.L([r.x, r.y]);
  const w = S.me.wc.find(x => x.camp === c && x.ll); return w ? w.ll : null;
}
/** الرابط يفتح تطبيق خرائط جوجل على الطريق من مكان الهاتف، وللمراقب أن يختار السيارة أو المشي */
const dirBtn = (ll, t, cl = 'b') => { if (!ll) return ''; const q = (+ll[1]).toFixed(6) + ',' + (+ll[0]).toFixed(6); return `<a class="${cl} gd" data-a="dir" data-v="${q}" href="https://www.google.com/maps/dir/?api=1&amp;destination=${q}" target="_blank" rel="noopener">${ic('<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="9" r="2.500"/>')}<span>${t}</span></a>`; };
const NS = ['مفتوحة', 'بانتظار الإغلاق', 'مغلقة'], NP = ['sl', 's3', 's2'];
const noteL = () => (S.me.notes || []).filter(n => !S.nc || n.camp === S.nc), noteQ = () => waiting().filter(r => r.fn === 'note' && (!S.nc || r.camp === S.nc));
const noteBtn = c => { const l = (S.me.notes || []).filter(n => n.st < 2 && (!c || n.camp === c)), q = waiting().filter(r => r.fn === 'note' && (!c || r.camp === c)).length, o = l.filter(n => !n.st).length + q; return `<div class="cd rw"><div class="f"><h3>الملاحظات</h3><p class="sm">${[o && cnt(o, 'ملاحظة مفتوحة', 'ملاحظتان مفتوحتان', 'ملاحظات مفتوحة'), l.length - o + q && `بانتظار الإغلاق ${l.length - o + q}`].filter(Boolean).join(' · ') || 'لا توجد ملاحظات مفتوحة'}</p></div><button class="b o sm2" style="flex:none;width:auto" data-a="notes" data-v="${esc(c || '')}">عرض</button>${c && (S.me.tents || {})[c] ? `<button class="b sm2" style="flex:none;width:auto" data-a="note" data-v="" data-c="${esc(c)}">إضافة</button>` : ''}</div>`; };
V.note = () => {
  const w = W(S.k), n = S.nt, all = isT(S.k) ? titems() : items();
  return head('ملاحظة جديدة', `الشاخص ${LE(w.camp)} · ${placeTxt(w)}`, 1) + `<div class="bd"><label class="fd">وصف الملاحظة<textarea id="nx" data-i="nx" rows="4" maxlength="1000" placeholder="اكتب المشكلة والمطلوب إصلاحه">${esc(n.txt)}</textarea></label>
  <label class="fd">البند (اختياري)<select class="se" id="ni" data-c="ni"><option value="">ملاحظة عامة</option>${all.map(i => `<option value="${esc(i[0])}" ${i[0] === n.it ? 'selected' : ''}>${esc(i[1])}</option>`).join('')}</select></label>
  <label class="fd">موعد الإصلاح<input class="se" type="date" id="nd" data-c="nd" min="${isoDay()}" value="${esc(n.due)}"></label>
  <p class="sm">الجهة المسؤولة: ${esc(w.co || 'لم تُحدد شركة لهذا الشاخص')}</p></div><div class="ft"><button class="b k" data-a="notecam">التقاط صورة الملاحظة</button></div>`;
};
V.notes = () => {
  const l = noteL(), q = noteQ(), f = l.filter(n => n.st === S.nf);
  return head('الملاحظات', S.nc ? `الشاخص ${LE(S.nc)}` : 'كل الشواخص المسندة إليك', 1) + `<div class="bd"><div class="sg">${NS.map((t, i) => `<button data-a="nf" data-v="${i}" class="${S.nf === i ? 'on' : ''}">${t} (${l.filter(n => n.st === i).length + (i ? 0 : q.length)})</button>`).join('')}</div>
  ${S.nf ? '' : q.map(r => `<div class="cd"><div class="rw"><h3 class="f">الشاخص ${LE(r.camp)}</h3><span class="pl s1">لم تُرسل بعد</span></div><p>${esc(r.txt)}</p></div>`).join('')}
  ${f.map(n => { const late = n.st === 0 && n.due < isoDay(), fx = waiting().some(r => r.fn === 'noteFix' && r.note === n.id); return `<div class="cd nt"><div class="rw"><h3 class="f">ملاحظة ${n.no} · ${LE(n.camp)}</h3><span class="pl ${NP[n.st]}">${late ? 'متأخرة' : NS[n.st]}</span></div><p>${esc(n.txt)}</p><p class="sm">${esc(n.place)}${n.item ? ' · ' + esc(n.item) : ''}<br>${esc(n.co || 'دون شركة')}<br><span ${late ? 'style="color:#9E2A2B;font-weight:700"' : ''}>موعد الإصلاح ${greg(new Date(n.due + 'T12:00:00Z'))}</span> · ${esc(n.by)}</p>
    ${n.log.map((e, i) => `<div class="lg1"><b>${esc(e.n)}</b> ${{ reply: 'ردّ', fix: 'صوّر الإصلاح', close: 'أغلق الملاحظة', open: 'أعاد فتح الملاحظة' }[e.k]} <small>${L(e.t)}</small>${e.x ? `<p>${esc(e.x)}</p>` : ''}${e.p ? `<button class="lk" data-a="nph" data-v="${n.id}" data-i="${i}">صورة الإصلاح</button>` : ''}</div>`).join('')}
    <div class="b2"><button class="b o sm2" data-a="nph" data-v="${n.id}" data-i="-1">الصورة</button>${n.st < 2 ? dirBtn(campLL(n.camp), 'الوصول', 'b o sm2') : ''}${n.st < 2 && S.me.camps[n.camp] ? fx ? '<span class="pl s1">صورة الإصلاح لم تُرسل بعد</span>' : `<button class="b sm2 ${n.st ? 'o' : 'k'}" data-a="nfix" data-v="${n.id}">${n.st ? 'صورة إصلاح أخرى' : 'تصوير الإصلاح'}</button>` : ''}${S.me.admin && n.st ? `<button class="b sm2 ${n.st === 1 ? 'k' : 'o'}" data-a="nclose" data-v="${n.id}" data-x="${n.st === 1 ? 1 : ''}">${n.st === 1 ? 'إغلاق' : 'إعادة فتح'}</button>` : ''}${S.me.admin && n.st === 1 ? `<button class="b o sm2" data-a="nclose" data-v="${n.id}" data-x="">إعادة فتح</button>` : ''}</div></div>`; }).join('') || (S.nf || !q.length ? '<p class="sm">لا توجد ملاحظات هنا.</p>' : '')}</div>` + nav();
};
V.home = () => {
  const l = Object.keys(S.me.camps).map(c => ({ c, o: S.me.camps[c], ...site(c) })).sort((a, b) => b.late - a.late || a.c.localeCompare(b.c, 'en', { numeric: true })), f = S.ft === 'late' ? l.filter(x => x.late) : l;
  return head('مهامي اليوم', hijri(new Date()) + ' · ' + greg(new Date())) + `<div class="bd"><div class="cd hero"><h3>${esc(S.me.name)}</h3><div class="st"><div><b>${l.length}</b>شواخص مسندة</div><div><b>${l.reduce((a, x) => a + x.late, 0)}</b>بنود متأخرة</div><div><b>${l.reduce((a, x) => a + x.pend, 0)}</b>بانتظار الاعتماد</div></div></div>
  ${moved()}${attCard()}${noteBtn()}
  ${S.me.trial ? '<div class="al y">وضع التجربة: التسجيلات تظهر في المنصة، ويمكن مسحها كلها بعد التجربة.</div>' : ''}
  ${l.length ? `<div class="sg">${[['all', 'الكل'], ['late', 'المتأخر']].map(([k, t]) => `<button data-a="ft" data-v="${k}" class="${S.ft === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : `<div class="cd"><h3>لا توجد شواخص مسندة إليك</h3><p class="sm">${S.me.admin ? 'اختر الشواخص التي تريد التجربة عليها.' : 'تواصل مع مدير المشروع لإسناد الشواخص.'}</p></div>`}
  ${f.map(x => `<button class="cd" data-a="site" data-v="${esc(x.c)}"><div class="rw"><h3 class="f">الشاخص ${LE(x.c)}</h3>${x.late ? `<span class="pl sl">${cnt(x.late, 'بند متأخر', 'بندان متأخران', 'بنود متأخرة')}</span>` : pill(x.st)}</div><p class="sm">${esc(x.o.co || 'دون شركة')} · المربع ${LE(x.o.sq || '—')}</p>${x.ws.length ? `<div class="rw sm ln"><span class="f">${cnt(x.ws.length, 'دورة مياه واحدة', 'دورتا مياه', 'دورات مياه')}</span><b>${pct(x.wcC)}</b></div>${bar(x.wcC)}` : ''}${x.t ? `<div class="rw sm ln"><span class="f">أعمال الشاخص · ${nTent(x.c)} خيمة</span><b>${pct(x.t.c)}</b></div>${bar(x.t.c)}` : ''}</button>`).join('')}
  ${l.length && !f.length ? '<p class="sm">لا توجد بنود متأخرة.</p>' : ''}${S.me.admin ? '<button class="b o" data-a="pick">اختيار الشواخص</button>' : ''}${inst()}</div>` + nav();
};
/** الشاخص: دوراته، وأعماله نفسها */
V.site = () => {
  const c = S.c, o = S.me.camps[c], x = site(c), m = x.t && (S.sm === 't' || !x.ws.length) ? 't' : 'w';
  return head(`الشاخص ${LE(c)}`, `${esc(o.co || 'دون شركة')} · المربع ${LE(o.sq || '—')}`, 1) + `<div class="bd">${x.ws.length && x.t ? `<div class="sg">${[['w', 'دورات المياه'], ['t', 'أعمال الشاخص']].map(([k, t]) => `<button data-a="smode" data-v="${k}" class="${m === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
  ${dirBtn(campLL(c), 'الوصول إلى المخيم بخرائط جوجل')}${noteBtn(c)}
  ${m === 'w' ? x.ws.map(w => { const n = lateN(w), k = sum(w); return `<button class="cd" data-a="open" data-v="${esc(w.k)}"><div class="rw"><h3 class="f">${esc(w.name)}</h3>${n ? `<span class="pl sl">${cnt(n, 'بند متأخر', 'بندان متأخران', 'بنود متأخرة')}</span>` : pill(whole(k))}</div><p class="sm">${w.u ? `${w.u} وحدة · ` : ''}تم ${k[2]} من ${items().length} بندًا</p>${bar(k)}</button>`; }).join('') || '<p class="sm">لا توجد دورات مسجلة لهذا الشاخص.</p>'
    : `<p class="sm">اضغط على البند لاختيار الخيام وتسجيلها. عدد الخيام ${nTent(c)}.</p>` + S.me.titems.map(([g, l]) => `<div class="gh">${esc(g)}</div><div class="cd li">${l.map(i => { const k = tCnt(c, i[0]), n = nTent(c), lt = tLate(c, i), tx = [k[2] && `تم ${k[2]}`, k[3] && `بانتظار الاعتماد ${k[3]}`, k[4] && `لم يُرسل ${k[4]}`, k[1] && `قيد التنفيذ ${k[1]}`].filter(Boolean).join(' · ') || 'لم يبدأ'; return `<button data-a="titem" data-v="${esc(i[0])}"><span class="f">${esc(i[1])}<small>${tx}${i[3] ? ` · <span ${lt ? 'style="color:#9E2A2B;font-weight:700"' : ''}>${lt ? 'متأخر، كان موعده' : 'الموعد'} ${hd(i[3])}</span>` : ''}</small>${bar(k)}</span><b class="pc">${k[2] === n ? '✓' : pct(k)}</b></button>`; }).join('')}</div>`).join('')}</div>` + nav();
};
/** اختيار الخيام لبند واحد */
V.tn = () => {
  const m = item(S.m), n = S.ns.size;
  if (!tReady(S.c)) {
    const none = !tnOld() && S.map && S.map.tv === S.me.tv && !mapping;
    return head(esc(m[1]), `الشاخص ${LE(S.c)}`, 1) + `<div class="bd"><div class="cd"><h3>${none ? 'لا توجد خيام لهذا الشاخص' : mapping ? 'جارٍ تحميل خيام الشاخص…' : 'لم تُحمّل خيام الشاخص'}</h3><p>${none ? 'لا يظهر لهذا الشاخص خيام على المخطط، فلا يمكن التسجيل عليه. أبلغ مدير المشروع.' : mapping ? 'يُحمّل المخطط مرة واحدة، ثم يعمل دون اتصال.' : 'تأكد من الشبكة ثم اضغط «إعادة المحاولة».'}</p>${mapping ? '' : '<button class="b o" data-a="remap" style="margin-top:10px">إعادة المحاولة</button>'}</div></div>`;
  }
  return head(esc(m[1]), `الشاخص ${LE(S.c)} · <span id="tc"></span>`, 1) + `<div class="bd mb"><div class="b2"><button class="b o sm2" data-a="tall">كل الخيام</button><button class="b o sm2" data-a="tnone">إلغاء التحديد</button><button class="b o sm2 ${S.paint ? 'on' : ''}" data-a="paint" aria-pressed="${!!S.paint}">تحديد بالسحب</button></div>
  ${mapBox()}<div class="lg">${[0, 1, 3, 2].map(i => `<span><i style="background:${SC[i]}"></i>${SN[i]}</span>`).join('')}</div></div><div class="b2 ft"><button class="b" style="background:#E0A030;color:#1f2733" data-a="cam" data-v="1" data-n="1">قيد التنفيذ، صورة</button><button class="b k" data-a="cam" data-v="2" data-n="1">تم التنفيذ، صورة</button><button class="b o" style="grid-column:1/-1" data-a="note" data-v="${esc(S.m)}" data-n="1">إضافة ملاحظة على الخيام المحددة</button></div>`;
};
function tcount() { const e = $('#tc'); if (e) e.textContent = S.ns.size ? `المحدد ${S.ns.size} من ${nTent(S.c)}` : 'اضغط على الخيام لتحديدها'; document.querySelectorAll('[data-n]').forEach(b => { b.disabled = !S.ns.size; }); }
/* ---------- الحضور ---------- */
const attToday = () => { const d = new Date(Date.now() + 108e5).toISOString().slice(0, 10); return (S.me.att || []).filter(a => a.day === d).concat(waiting().filter(r => r.fn === 'attend' && new Date(+new Date(r.at) + 108e5).toISOString().slice(0, 10) === d).map(r => ({ type: r.type, time: hm(new Date(r.at)), wait: true }))).sort((a, b) => a.time < b.time ? -1 : 1); };
const attCard = () => {
  const l = attToday(), z = l[l.length - 1], on = z && z.type === 'in';
  return `<div class="cd rw"><div class="f"><h3>${on ? 'أنت في الموقع' : z ? 'سجّلت الانصراف' : 'لم تسجّل حضورك اليوم'}</h3><p class="sm">${l.map(a => `${a.type === 'in' ? 'حضور' : 'انصراف'} ${L(a.time)}${a.wait ? ' (لم يُرسل)' : a.note ? ` (${esc(a.note)})` : ''}`).join(' · ') || 'يُحفظ الوقت والموقع عند الضغط فقط'}</p></div><button class="b sm2 ${on ? 'o' : 'k'}" style="flex:none;width:auto" data-a="att" data-v="${on ? 'out' : 'in'}">${on ? 'تسجيل انصراف' : 'تسجيل حضور'}</button></div>`;
};
V.days = () => {
  const d = S.day, day = d && new Date(d.day + 'T12:00:00Z');
  return head('كشف الحضور', d ? `${hijri(day)} · ${greg(day)}` : 'جارٍ التحميل', 1) + `<div class="bd">${!d ? `<p class="sm">${S.dayErr || 'جارٍ التحميل…'}</p>` : `<div class="b2"><button class="b o sm2" data-a="day" data-v="-1">اليوم السابق</button><button class="b o sm2" data-a="day" data-v="1" ${d.day >= d.today ? 'disabled' : ''}>اليوم التالي</button></div>${d.rows.map(p => `<div class="cd"><div class="rw"><h3 class="f">${esc(p.name)}</h3>${p.in ? `<span class="pl s2">حضر ${L(p.in.time)}</span>` : '<span class="pl sl">لم يحضر</span>'}</div>${p.all.map(a => `<p class="sm">${a.type === 'in' ? 'حضور' : 'انصراف'} ${L(a.time)}${a.camp ? ` · ${+a.dist ? `على بعد ${a.dist} م من` : 'داخل'} الشاخص ${LE(a.camp)}` : ''}${a.note ? ` · <b style="color:#9E2A2B">${esc(a.note)}</b>` : ''} · <a href="https://www.google.com/maps?q=${+a.lat},${+a.lon}" target="_blank" rel="noopener">الموقع</a></p>`).join('')}</div>`).join('') || '<p class="sm">لا يوجد مراقبون بعد.</p>'}`}</div>`;
};
async function loadDay(day) { S.dayErr = ''; S.day = null; R(); try { S.day = await call('attendance', { day }); } catch (e) { if (e.message === 'AUTH') return relogin(); S.dayErr = e instanceof Srv ? e.message : 'تعذّر الاتصال. حاول مرة أخرى.'; } if (S.v === 'days') R(); }
V.obj = () => {
  const w = W(S.k);
  return head(`${esc(w.name)}`, `المخيم ${LE(w.camp)} · المربع ${LE(w.sq || '—')}`, 1) + `<div class="bd"><div class="rw"><p class="sm f">${esc(w.co || 'دون شركة')}</p><button class="b o sm2 nb" data-a="note">إضافة ملاحظة</button></div>${dirBtn(w.ll, 'الوصول إلى الدورة بخرائط جوجل', 'b o')}${S.me.items.map(([g, l]) => `<div class="gh">${esc(g)}</div><div class="cd li">${l.map(m => { const s = stat(w, m[0]), lt = isLate(w, m); return `<button data-a="item" data-v="${esc(m[0])}"><span class="f">${esc(m[1])}${m[3] ? `<small ${lt ? 'style="color:#9E2A2B;font-weight:700"' : ''}>${lt ? 'متأخر، كان موعده' : 'الموعد النهائي'} ${hd(m[3])}</small>` : ''}</span>${pill(s)}</button>`; }).join('')}</div>`).join('')}</div>` + nav();
};
/** ما يُصوَّر الآن: بند، أو ملاحظة، أو إصلاح ملاحظة */
const what = () => { const m = item(S.nt ? S.nt.it : S.m); return !S.nt ? `${m[1]} · ${SN[S.to]}` : S.nt.id ? `بعد إصلاح الملاحظة ${S.nt.no}` : `ملاحظة${m ? ' · ' + m[1] : ''}`; };
const placeTxt = w => S.nt && S.nt.id ? S.nt.place : w.tent ? nsTxt([...S.ns].sort((a, b) => a - b), w.camp) : w.name;
V.cam = () => { const w = W(S.k); return `<div class="cm"><div class="vf">${S.own ? '<div class="ms ow" id="ms"><p id="mt">صوّر بكاميرا الهاتف، ثم اضغط «موافق» لاعتماد الصورة</p><button class="b k" data-a="phone">فتح الكاميرا</button><button class="b o" data-a="inapp">التصوير من داخل التطبيق</button></div>' : '<video id="vd" autoplay playsinline muted></video><div class="ms ow" id="ms"><p id="mt">جارٍ تشغيل الكاميرا…</p>' + (PHONE ? '<button class="b k" data-a="phone">التصوير بكاميرا الهاتف</button>' : '') + '</div>'}<div class="tp"><div class="tg">${w.tent ? '' : esc(w.name) + ' · '}الشاخص ${LE(w.camp)}${w.tent ? `<br>${placeTxt(w)}` : ''}<br>${esc(what())}</div><button class="ic" data-a="back" aria-label="إلغاء" style="font-size:24px">×</button></div></div><div class="ct"><div class="gp bad" id="gp">جارٍ تحديد الموقع…</div>${S.own ? '' : '<button class="sh1" id="sh" data-a="shot" aria-label="التقاط الصورة" disabled></button>'}</div></div>`; };
V.shot = () => !S.shot ? head('مراجعة الصورة', 'التُقطت الصورة، وجارٍ تحديد الموقع', 1) + `<div class="bd"><div class="gp al y" id="gp" role="status">جارٍ تحديد الموقع…</div><p class="sm">تُكتب بيانات الموقع على الصورة تلقائيًا عند تحديده، ثم تظهر هنا للحفظ.</p></div><div class="ft"><button class="b o" data-a="retake">إعادة التصوير</button></div>` : head('مراجعة الصورة', 'تأكد من وضوحها قبل الحفظ', 1) + `<div class="bd">${S.shot.dist > FAR ? `<div class="al">موقعك يبعد ${S.shot.dist} مترًا عن ${isT(S.k) ? 'الشاخص' : 'الدورة'}. تأكد أنك في المكان الصحيح، وستظهر المسافة عند الاعتماد.</div>` : ''}<img class="ph" src="${S.shot.url}" alt="الصورة وعليها بيانات الموقع والشعار"></div><div class="b2 ft"><button class="b o" data-a="retake">إعادة التصوير</button><button class="b k" data-a="keep" ${S.wait ? 'disabled' : ''}>حفظ الصورة</button></div>`;
V.out = () => {
  const row = (r, x) => { if (r.fn && r.fn !== 'attend') return `<div class="cd rw">${r.th ? `<img class="th" src="${r.th}" alt="">` : ''}<div class="f"><h3>${r.fn === 'note' ? 'ملاحظة' : 'صورة إصلاح ملاحظة'}</h3><p class="sm">الشاخص ${LE(r.camp)}<br>${greg(new Date(r.at))} · ${L(hm(new Date(r.at)))}</p>${r.txt ? `<p class="sm">${esc(r.txt)}</p>` : ''}${x}</div></div>`; if (r.fn === 'attend') return `<div class="cd"><h3>${r.type === 'in' ? 'تسجيل حضور' : 'تسجيل انصراف'}</h3><p class="sm">${greg(new Date(r.at))} · ${L(hm(new Date(r.at)))}</p>${x}</div>`; const w = W(r.k), m = item(r.item); return `<div class="cd rw">${r.th ? `<img class="th" src="${r.th}" alt="">` : ''}<div class="f"><h3>${esc(m ? m[1] : r.item)}</h3><p class="sm">${r.ns ? nsTxt(r.ns, r.camp) : esc(w ? w.name : 'دورة المياه')} · المخيم ${LE(r.camp)}<br>${greg(new Date(r.at))} · ${L(hm(new Date(r.at)))}</p>${x}</div></div>`; };
  const s = mine().filter(r => r.s === 'sent').sort((a, b) => b.at < a.at ? -1 : 1);
  return head('الإرسال', S.net ? 'يُرسل كل تسجيل فور حفظه' : 'تُحفظ التسجيلات على الهاتف') + `<div class="bd">${S.err ? `<div class="al">${esc(S.err)}</div>` : ''}${!S.net ? '<div class="al y">لا يوجد اتصال. تابع التسجيل والتصوير، وسيُرسل كل شيء عند عودة الشبكة وفتح التطبيق.</div>' : ''}
  <div class="gh">في انتظار الإرسال (${waiting().length})</div>${waiting().map(r => row(r, '<span class="pl s1">محفوظ على الهاتف</span>')).join('') || '<p class="sm">لا يوجد شيء في الانتظار.</p>'}${waiting().length ? `<button class="b" data-a="sync" ${S.busy ? 'disabled' : ''}>${S.busy ? 'جارٍ الإرسال…' : 'إرسال الآن'}</button>` : ''}
  ${bad().length ? `<div class="gh">لم تُقبل (${bad().length})</div>` + bad().map(r => row(r, `<p style="color:#9E2A2B;font-weight:700;font-size:14px">${esc(r.why)}</p><button class="pl s0" style="border:0;min-height:44px" data-a="drop" data-v="${r.id}">حذف من الهاتف</button>`)).join('') : ''}
  <div class="gh">أُرسل من هذا الهاتف (${s.length})</div>${s.slice(0, 40).map(r => row(r, r.to === 2 ? '<span class="pl s2">وصل، بانتظار الاعتماد</span>' : '<span class="pl s2">وصل إلى المنصة</span>')).join('')}</div>` + nav();
};
const SH = {
  ph: () => `${S.ph ? `<img class="ph" src="${S.ph}" alt="صورة الملاحظة">` : '<p>جارٍ تحميل الصورة…</p>'}<button class="b o" data-a="close">إغلاق</button>`,
  inst: () => `<h3>تثبيت التطبيق</h3>${(IOS ? ['افتح هذه الصفحة في متصفح Safari.', 'اضغط زر المشاركة، وهو مربع يخرج منه سهم إلى أعلى.', 'اختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».', 'افتح التطبيق من أيقونته وسجّل الدخول.'] : ['افتح هذه الصفحة في متصفح Chrome.', 'اضغط قائمة النقاط الثلاث أعلى الشاشة.', 'اختر «إضافة إلى الشاشة الرئيسية»، ثم «تثبيت».', 'افتح التطبيق من أيقونته.']).map((t, i) => `<div class="rw"><span class="pl s3">${i + 1}</span><p class="f">${t}</p></div>`).join('')}<button class="b" data-a="close">حسنًا</button>`,
  item: () => { const m = item(S.m), w = W(S.k), s = stat(w, S.m); return `<h3>${esc(m[1])}</h3><p class="sm">${esc(w.name)} · المخيم ${LE(w.camp)} · ${SN[s]}</p>${s === 2 ? '<p>البند معتمد «تم التنفيذ»، ولا يمكن تغييره من هنا.</p>' : waiting().some(r => r.k === w.k && r.item === S.m && r.to === 2) ? '<p>لهذا البند تسجيل محفوظ على الهاتف في انتظار الإرسال.</p>' : `${s === 3 ? '' : `<button class="b" style="background:#E0A030;color:#1f2733" data-a="cam" data-v="1">قيد التنفيذ، التقاط صورة${s === 1 || s === 4 ? ' جديدة' : ''}</button>`}<button class="b k" data-a="cam" data-v="2">${s === 3 ? 'التقاط صورة جديدة لـ«تم التنفيذ»' : 'تم التنفيذ، التقاط الصورة'}</button><p class="sm">الصورة والموقع إجباريان مع كل تسجيل. ويمكن إضافة أكثر من صورة أثناء التنفيذ.</p>`}<button class="b o" data-a="note" data-v="${esc(S.m)}">إضافة ملاحظة على البند</button><button class="b o" data-a="close">إغلاق</button>`; },
  camp: () => {
    const r = G.d.find(x => x.id === S.hit), my = !!S.me.camps[S.hit], n = nTent(S.hit), x = my && site(S.hit);
    return `<h3>الشاخص ${LE(r.id)}</h3><p class="sm">${esc(r.co || 'دون شركة')} · المربع ${LE(r.sq || '—')}<br>${[r.n && cnt(r.n, 'دورة مياه واحدة', 'دورتا مياه', 'دورات مياه'), n && n + ' خيمة'].filter(Boolean).join(' · ')}${!r.path ? '<br>لا توجد حدود مرسومة لهذا الشاخص، وموقعه من مواقع دوراته.' : r.ap ? '<br>الحدود تقريبية من مخطط الخيام.' : ''}</p>${my ? `<p>${x.late ? cnt(x.late, 'بند متأخر', 'بندان متأخران', 'بنود متأخرة') : SN[x.st]}</p><button class="b" data-a="site" data-v="${esc(r.id)}">فتح الشاخص</button>` : '<p>هذا الشاخص غير مسند إليك.</p>'}${dirBtn(campLL(r.id), 'الوصول بخرائط جوجل', my ? 'b o' : 'b')}<button class="b o" data-a="close">إغلاق</button>`;
  },
  move: () => { const m = diff().add.filter(a => a[1]).map(a => [a[0], owner(a[0]).name]), by = {}; m.forEach(([c, n]) => (by[n] = by[n] || []).push(c)); return `<h3>نقل شواخص من مراقب آخر</h3><p>لكل شاخص مراقب واحد. ستُنقل هذه الشواخص، وتبقى سجلاتها كما هي:</p>${Object.entries(by).map(([n, l]) => `<div class="cd"><h3>من ${esc(n)} (${l.length})</h3><p class="sm">${l.slice(0, 30).map(LE).join('، ')}${l.length > 30 ? '…' : ''}</p></div>`).join('')}<button class="b" data-a="doasg">نقل وحفظ</button><button class="b o" data-a="close">إلغاء</button>`; },
  acc: () => `<h3>${esc(S.me.name)}</h3><p class="sm">${LE(S.me.email)}<br>نسخة التطبيق ${VER} · آخر تحديث للبيانات ${L(hm(new Date(S.me.t)))}، ${greg(new Date(S.me.t))}</p>${S.me.admin ? '<button class="b o" data-a="pick">اختيار الشواخص</button>' : ''}${S.me.admin && S.me.trial ? '<button class="b x" data-a="askclear">مسح سجلات التجربة</button>' : ''}<button class="b o" data-a="logout">تسجيل الخروج</button><button class="b" data-a="close">إغلاق</button>`,
  clear: () => `<h3>مسح سجلات التجربة</h3><p>تعود كل البنود التي سُجّلت من التطبيق إلى حالتها السابقة، وتُنقل صورها إلى سلة المهملات في Drive.</p><button class="b x" data-a="clear" ${S.wait ? 'disabled' : ''}>${S.wait ? 'جارٍ المسح…' : 'مسح السجلات'}</button><button class="b" data-a="close">إلغاء</button>`,
  out: () => `<h3>تسجيلات لم تُرسل</h3><p>على الهاتف ${cnt(waiting().length, 'تسجيل واحد لم يُرسل', 'تسجيلان لم يُرسلا', 'تسجيلات لم تُرسل')}. ستبقى محفوظة، وتُرسل عندما تدخل بالحساب نفسه.</p><button class="b x" data-a="logout2">خروج</button><button class="b" data-a="close">إلغاء</button>`
};

let last = '';
function R() {
  const key = S.v + (S.k || '') + (S.c || ''), a = $('.bd') && $('.bd').scrollTop;
  if (S.v === 'cam' && last === key && $('#ms, #vd') && !!$('#vd') === !S.own) return; // لا يُعاد رسم الكاميرا وهي تعمل
  const f = document.activeElement && document.activeElement.id, keep = S.v === 'login' && last === key && $('#pw') ? [$('#em').value, $('#pw').value] : null;
  $('#app').innerHTML = V[S.v]() + (S.sh ? `<div class="ov" data-a="close0"><div class="sh" role="dialog" aria-modal="true">${SH[S.sh]()}</div></div>` : '') + (S.t ? `<div class="ts" role="status">${esc(S.t)}</div>` : '');
  if (keep) { $('#em').value = keep[0]; $('#pw').value = keep[1]; }
  if (key === last && $('.bd')) $('.bd').scrollTop = a;
  if (f && key === last && document.getElementById(f)) document.getElementById(f).focus();
  last = key; mount(); if (S.v === 'asg') count(); if (S.v === 'tn') tcount();
}
let tm; const toast = t => { S.t = t; clearTimeout(tm); tm = setTimeout(() => { S.t = ''; const e = $('.ts'); if (e) e.remove(); }, 3200); R(); };
// زر الرجوع في الهاتف يعود خطوة داخل التطبيق
const go = (v, o = {}) => { Object.assign(S, o, { v, sh: null }); history.pushState({ d: (history.state && history.state.d || 0) + 1, v, k: S.k, m: S.m, c: S.c }, ''); R(); };
addEventListener('popstate', e => { restCam(); S.raw = null; const s = e.state; if (!S.me) return; if (S.sh) S.sh = null; let v = s && s.v || 'home'; if (v === 'shot' || v === 'login') v = 'home'; Object.assign(S, { v, k: s && s.k || S.k, m: s && s.m || S.m, c: s && s.c || S.c }); G.v = null; if (v === 'asg' && !(S.team && S.team.some(p => p.email === S.who))) S.v = 'home'; if ((v === 'obj' || v === 'cam') && !W(S.k) || (v === 'site' || v === 'tn') && !S.me.camps[S.c] || v === 'cam' && isT(S.k) && !S.ns.size && !(S.nt && S.nt.id) || v === 'note' && !S.nt) S.v = 'home'; last = ''; R(); if (S.v === 'cam') startCam(); });

/* ---------- الكاميرا والموقع ---------- */
// الكاميرا لا تنتظر الموقع: تُلتقط الصورة فورًا، ويُضاف الموقع عند تحديده. وتبقى جاهزة 40 ثانية للصورة التالية
let stream = null, watch = null, fix = null, idle = 0;
const live = () => S.v === 'cam', near = () => fix && Date.now() - fix.t < 6e4;
function stopCam() { clearTimeout(idle); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
function restCam() { clearTimeout(idle); idle = setTimeout(() => { if (!live()) stopCam(); }, 40000); }
function stopGps() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; }
function ready() { const b = $('#sh'), v = $('#vd'); if (b) b.disabled = !(stream && v && v.videoWidth); }
function gpsText(err) {
  const e = $('#gp'); if (!e) return;
  let t = 'جارٍ تحديد الموقع، ويمكنك التصوير الآن', bad = false;
  if (near()) { const d = dist(W(S.k), fix); bad = d > FAR; t = `الموقع محدد بدقة ${fix.acc} م${bad ? `<br>تبعد ${d} م عن ${S.k && isT(S.k) ? 'الشاخص' : 'الدورة'}` : ''}<br>${L(fix.lat + ', ' + fix.lon)}`; }
  else if (err) { bad = true; t = err === 1 ? 'اسمح للتطبيق باستخدام الموقع من إعدادات الهاتف، ثم حاول من جديد' : 'لم يتحدد الموقع بعد. فعّل خدمة الموقع في الهاتف واقترب من مكان مكشوف'; }
  e.innerHTML = t; e.className = 'gp' + (S.v === 'shot' ? ' al' + (bad ? '' : ' y') : bad ? ' bad' : '');
}
function startGps() {
  if (!navigator.geolocation) { const e = $('#gp'); if (e) e.textContent = 'هذا المتصفح لا يدعم تحديد الموقع'; return; }
  const ok = p => {
    const n = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy), t: Date.now() };
    if (near() && n.acc > fix.acc * 2 && Date.now() - fix.t < 1e4) return; // لا تحل قراءة تقريبية محل قراءة دقيقة حديثة
    fix = n; gpsText(); if (S.raw && S.v === 'shot') stamp();
  }, no = e => gpsText(e.code);
  if (watch !== null) return;
  watch = navigator.geolocation.watchPosition(ok, no, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  navigator.geolocation.getCurrentPosition(ok, () => {}, { enableHighAccuracy: false, maximumAge: 30000, timeout: 10000 }); // قراءة أولى سريعة
}
/** يبدأ تحديد الموقع عند فتح الدورة إن كان الإذن ممنوحًا، فيكون جاهزًا قبل الكاميرا */
async function warmGps() { try { if ((await navigator.permissions.query({ name: 'geolocation' })).state === 'granted') startGps(); } catch (e) {} }
/* الأصل على الهاتف كاميرا الهاتف نفسها: تفتح فورًا، أما البث داخل الصفحة فقد لا يصل من بعض الهواتف */
const PHONE = IOS || ANDROID, pick = document.createElement('input');
let openAt = 0, asking = false;
pick.type = 'file'; pick.id = 'pick'; pick.accept = 'image/*'; pick.setAttribute('capture', 'environment'); pick.hidden = true; document.body.appendChild(pick);
function phoneCam() { stopCam(); if (!S.own) { S.own = true; R(); } startGps(); gpsText(); openAt = Date.now(); G.img.clear(); G.tents = null; // تُترك الذاكرة للكاميرا
  kv.set('cam', { t: openAt, c: S.c, k: S.k, m: S.m, to: S.to, ns: [...S.ns], tv: S.tn && S.tn.v, nt: S.nt }).catch(() => {}); pick.value = ''; pick.click(); }
pick.addEventListener('change', async () => {
  const f = pick.files[0]; if (!f || !live()) return; kv.del('cam').catch(() => {});
  const say = t => { const e = $('#mt'); if (e) e.textContent = t; };
  // صورة أقدم من فتح الكاميرا ليست صورة الآن
  if (f.lastModified < openAt - 6e4) return say('هذه صورة قديمة. التقط صورة جديدة من الكاميرا.');
  say('جارٍ تجهيز الصورة…');
  const im = new Image(), u = URL.createObjectURL(f);
  try { await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = u; }); if (live()) take(im, im.naturalWidth, im.naturalHeight, new Date(Math.min(Date.now(), f.lastModified))); }
  catch (e) { say('تعذّر فتح الصورة. صوّر مرة أخرى.'); }
  finally { URL.revokeObjectURL(u); }
});
async function startCam() {
  clearTimeout(idle); startGps(); gpsText(); if (S.own) return;
  const show = () => { const v = $('#vd'); if (!v || !stream) return; v.onloadeddata = () => { const m = $('#ms'); if (m) m.remove(); ready(); }; v.srcObject = stream; v.play().catch(() => {}); };
  if (stream && stream.getVideoTracks()[0].readyState === 'live') return show();
  if (asking) return; asking = true; // طلب واحد في كل مرة
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false });
    if (!live() || S.own) return s.getTracks().forEach(t => t.stop());
    stream = s; show();
  } catch (e) { const m = $('#mt'); if (m && !S.own) m.textContent = e.name === 'NotAllowedError' ? 'اسمح للتطبيق باستخدام الكاميرا من إعدادات الهاتف، ثم افتحها من جديد.' : 'تعذّر تشغيل الكاميرا. أغلق أي تطبيق آخر يستخدمها ثم حاول من جديد.'; }
  finally { asking = false; }
}
function polyDist(poly, p) { // صفر داخل الحدود
  if (!poly || poly.length < 3) return 0;
  const kx = 111320 * Math.cos(p.lat * Math.PI / 180), P = poly.map(q => [(q[0] - p.lon) * kx, (q[1] - p.lat) * 110700]); let ins = false, d = Infinity;
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, -(a[0] * x + a[1] * y) / l)) : 0; if ((a[1] > 0) !== (b[1] > 0) && a[0] - a[1] * x / y > 0) ins = !ins; d = Math.min(d, Math.hypot(a[0] + t * x, a[1] + t * y)); });
  return ins ? 0 : Math.round(d);
}
function dist(w, p) { if (w && w.tent) return polyDist(w.p, p); if (!w || !w.ll) return 0; const r = Math.PI / 180, x = (p.lon - w.ll[0]) * r * Math.cos(p.lat * r), y = (p.lat - w.ll[1]) * r; return Math.round(Math.hypot(x, y) * 6371000); }
const logo = new Image(); logo.src = 'logo.png';
function fit(g, t, max, sz, w = 800) { do g.font = `${w} ${sz}px Almarai, Tahoma, sans-serif`; while (g.measureText(t).width > max && --sz > 12); }
const shoot = () => { const v = $('#vd'); return take(v, v.videoWidth, v.videoHeight, new Date()); };
async function take(v, vw, vh, at) {
  const k0 = Math.min(1, 1600 / Math.max(vw, vh)), c = document.createElement('canvas'), cw = c.width = Math.round(vw * k0), ch = c.height = Math.round(vh * k0), g = c.getContext('2d');
  g.drawImage(v, 0, 0, cw, ch); restCam();
  S.raw = { c, at }; S.shot = null;
  if (near()) return stamp();
  S.v = 'shot'; R();
}
/** يكتب الشريط على الصورة بعد توفر الموقع */
async function stamp() {
  const { c, at } = S.raw, p = fix, w = W(S.k), cw = c.width, ch = c.height, g = c.getContext('2d'); S.raw = null;
  await Promise.all([document.fonts.load('800 30px Almarai', 'شركة'), document.fonts.load('700 30px Almarai', 'شركة'), logo.decode ? logo.decode().catch(() => {}) : 0]);
  // شريط واحد أسفل الصورة من ثلاثة أسطر
  const u = Math.min(cw, ch * 1.1) / 900, U = n => n * u, ph = U(152), y = ch - ph, X = cw - U(24);
  g.fillStyle = 'rgba(16,30,52,.8)'; g.fillRect(0, y, cw, ph); g.fillStyle = '#C9A46A'; g.fillRect(0, y, cw, U(4));
  g.fillStyle = '#fff'; g.beginPath(); if (g.roundRect) g.roundRect(U(20), y + U(18), U(236), U(78), U(10)); else g.rect(U(20), y + U(18), U(236), U(78)); g.fill(); g.drawImage(logo, U(30), y + U(25), U(216), U(216 * 240 / 814));
  g.textAlign = 'right'; g.direction = 'rtl'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  let t = `${placeTxt(w)} · المخيم ${L(w.camp)} · المربع ${L(w.sq || '—')}`; fit(g, t, X - U(280), U(33)); g.fillText(t, X, y + U(36));
  t = what(); g.fillStyle = S.nt ? S.nt.id ? '#35B577' : '#E05B4B' : S.to === 2 ? '#35B577' : '#E0A030'; g.beginPath(); g.arc(X - U(10), y + U(79), U(10), 0, 7); g.fill(); g.fillStyle = '#fff'; fit(g, t, X - U(320), U(31)); g.fillText(t, X - U(32), y + U(80));
  t = `${hijri(at)} · ${greg(at)} · ${L(hm(at))} · ${L(p.lat + ', ' + p.lon)} بدقة ${p.acc} م · ${S.me.name}`; fit(g, t, cw - U(48), U(26), 700); g.fillText(t, X, y + U(124));
  const url = c.toDataURL('image/jpeg', .8), th = document.createElement('canvas'); th.width = 124; th.height = 156; const q = Math.max(124 / cw, 156 / ch); th.getContext('2d').drawImage(c, (124 - cw * q) / 2, 0, cw * q, ch * q);
  S.shot = { url, th: th.toDataURL('image/jpeg', .6), at: at.toISOString(), ...p, dist: dist(w, p) };
  Object.assign(S, { v: 'shot' }); R();
}

/* ---------- الحفظ والإرسال ---------- */
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
async function add(r) {
  const o = { id: uuid(), s: 'wait', email: S.me.email, k: S.k, camp: W(S.k).camp, item: S.m, ...(isT(S.k) && !(r.fn === 'noteFix') ? { ns: [...S.ns].sort((a, b) => a - b), ver: S.tn.v } : {}), at: new Date().toISOString(), ...r };
  await qPut(o); S.q.push(o); // يُحفظ على الهاتف أولًا دائمًا، ثم يُرسل
}
let again = 0, timer;
async function sync(quiet) {
  if (S.busy || !S.me || !S.token) return;
  if (!waiting().length && quiet) return;
  S.busy = true; S.err = ''; if (S.v !== 'login') R();
  try {
    for (const r of waiting().sort((a, b) => a.at < b.at ? -1 : 1)) {
      const { id, k, item, to, at, lat, lon, acc, img, ns, ver, type, it, txt, due, note } = r;
      try {
        if (r.fn === 'attend') S.me.att = await call('attend', { r: { id, type, at, lat, lon, acc } });
        else if (r.fn) S.me.notes = await call(r.fn, { r: { id, k, it, txt, due, note, at, lat, lon, acc, img, ns, ver } });
        else { const v = await call('record', { r: { id, k, item, to, at, lat, lon, acc, img, ns, ver } }), w = W(k); if (w) w.st = v.st; }
        r.s = 'sent'; delete r.img; await qPut(r); await kv.set('me', S.me); S.net = true; again = 0; R();
      } catch (e) {
        if (!(e instanceof Srv)) throw e;
        if (e.message === 'AUTH') throw e;
        if (e.final) { r.s = 'bad'; r.why = e.message; await qPut(r); R(); } else { S.err = 'تعذّر الإرسال: ' + e.message; throw e; }
      }
    }
    if (!quiet) await refresh();
    // لا يبقى على الهاتف إلا آخر 60 تسجيلًا مُرسلًا
    for (const r of S.q.filter(r => r.s === 'sent').sort((a, b) => a.at < b.at ? 1 : -1).slice(60)) { await qDel(r.id); S.q.splice(S.q.indexOf(r), 1); }
  } catch (e) {
    if (e.message === 'AUTH') { S.busy = false; return relogin(); }
    if (!(e instanceof Srv)) S.net = false;
    clearTimeout(timer); timer = setTimeout(() => sync(true), Math.min(300, 15 * 2 ** again++) * 1000);
  }
  S.busy = false; R();
}
async function refresh() { const m = await call('boot'); S.me = m; S.net = true; await kv.set('me', m); loadMap(); }
async function relogin() { S.token = null; S.team = null; await kv.del('token'); Object.assign(S, { v: 'login', sh: null, em: S.me ? S.me.email : '', msg: 'انتهت الجلسة. سجّل الدخول من جديد، وتسجيلاتك محفوظة على الهاتف.' }); R(); }

/* ---------- الأوامر ---------- */
const openCam = to => { S.own = PHONE; go('cam', { to }); PHONE ? phoneCam() : startCam(); };
const A = {
  dir: d => { if (!navigator.onLine) { const v = d.v; setTimeout(() => { (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('لا يوجد اتصال. نُسخ إحداثي المكان ' + L(v)), () => toast('لا يوجد اتصال. إحداثي المكان ' + L(v))); }, 300); } },
  tab: d => { stopCam(); stopGps(); if (d.v === 'team') loadTeam(); if (d.v === 'map') loadMap(); if (S.v !== d.v) { G.v = null; S.hit = null; go(d.v); } }, back: () => history.back(), ft: d => { S.ft = d.v; R(); }, open: d => { go('obj', { k: d.v }); warmGps(); },
  site: d => { if (S.c !== d.v) S.sm = 'w'; go('site', { c: d.v }); warmGps(); }, smode: d => { S.sm = d.v; R(); },
  titem: d => { loadMap(); G.v = null; go('tn', { m: d.v, k: 't:' + S.c, ns: new Set(), paint: false }); },
  tall: () => { if (!tReady(S.c)) return R(); const a = tStat(S.c, S.m); S.ns = new Set(); for (let i = 1; i < a.length; i++) if (a[i] !== 2) S.ns.add(i); tcount(); draw(); if (S.ns.size < a.length - 1) toast('حُددت كل الخيام ما عدا المعتمد منها'); }, tnone: () => { if (!S.ns.size) return toast('لا توجد خيام محددة'); S.ns.clear(); tcount(); draw(); }, paint: () => { S.paint = !S.paint; toast(S.paint ? 'مرّر إصبعك على الخيام لتحديدها. للتحريك استخدم إصبعين.' : 'توقف التحديد بالسحب'); },
  days: () => { S.sh = null; go('days'); loadDay(); }, day: d => loadDay(new Date(+new Date(S.day.day + 'T12:00:00Z') + d.v * 864e5).toISOString().slice(0, 10)),
  att: async d => {
    if (S.wait) return; if (!navigator.geolocation) return toast('هذا المتصفح لا يدعم تحديد الموقع');
    S.wait = true; const at = new Date().toISOString(); toast('جارٍ تحديد موقعك…');
    const p = near() && fix.acc < 60 ? fix : await new Promise(ok => navigator.geolocation.getCurrentPosition(p => ok({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }), e => ok(e.code === 1 ? 'اسمح للتطبيق باستخدام الموقع من إعدادات الهاتف، ثم حاول من جديد' : 'لم يتحدد موقعك. فعّل خدمة الموقع وحاول من جديد في مكان مكشوف'), { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 }));
    S.wait = false; if (typeof p === 'string') return toast(p);
    const o = { id: uuid(), fn: 'attend', s: 'wait', email: S.me.email, type: d.v, at, lat: p.lat, lon: p.lon, acc: p.acc }; await qPut(o); S.q.push(o); toast(d.v === 'in' ? 'سُجّل حضورك' : 'سُجّل انصرافك'); sync(true);
  },
  item: d => { S.m = d.v; S.sh = 'item'; R(); }, close: () => { S.sh = null; R(); }, close0: (d, e) => { if (e.target.classList.contains('ov')) A.close(); },
  acc: () => { S.sh = 'acc'; R(); }, askclear: () => { S.sh = 'clear'; R(); }, sync: () => { again = 0; sync(); },
  cam: d => { S.nt = null; openCam(+d.v); },
  notes: d => { S.nc = d.v; S.nf = 0; go('notes'); }, nf: d => { S.nf = +d.v; R(); },
  note: d => {
    if (d.c) { if (!tReady(d.c)) { loadMap(); return toast(mapping ? 'جارٍ تحميل مخطط الخيام. حاول بعد لحظات.' : S.net ? 'لا توجد خيام لهذا الشاخص على المخطط' : 'يلزم اتصال مرة واحدة لتحميل مخطط الخيام'); } S.k = 't:' + d.c; S.ns = new Set(Array.from({ length: nTent(d.c) }, (_, i) => i + 1)); }
    const x = new Date(Date.now() + 108e5 + 3 * 864e5); S.nt = { it: d.v || '', txt: '', due: x.toISOString().slice(0, 10) }; go('note'); warmGps();
  },
  notecam: () => { if (!S.nt.txt.trim()) { toast('اكتب وصف الملاحظة أولًا'); return $('#nx').focus(); } if (!S.nt.due) return toast('حدد موعد الإصلاح'); openCam(0); },
  nfix: d => { const n = S.me.notes.find(x => x.id === d.v), k = n.key.slice(0, 2) === 't:' ? n.key : n.key.slice(2); if (!W(k)) return toast('حدّث التطبيق ثم حاول مرة أخرى'); S.k = k; S.nt = { id: n.id, no: n.no, place: n.place }; openCam(0); },
  nclose: async d => { if (S.wait) return; S.wait = true; toast('جارٍ الحفظ…'); try { await call('noteClose', { id: d.v, close: !!d.x }); await refresh(); toast(d.x ? 'أُغلقت الملاحظة' : 'أُعيد فتح الملاحظة'); } catch (e) { toast(e instanceof Srv ? e.message : 'تعذّر الاتصال. حاول مرة أخرى.'); } S.wait = false; R(); },
  nph: async d => { S.ph = null; S.sh = 'ph'; R(); try { const p = await call('notePhoto', { id: d.v, i: +d.i }); if (S.sh !== 'ph') return; S.ph = p; R(); } catch (e) { S.sh = null; toast(e instanceof Srv ? e.message : 'عرض الصورة يحتاج إلى اتصال'); } }, phone: phoneCam, inapp: () => { S.own = false; R(); startCam(); }, shot: () => { $('#sh').disabled = true; shoot().catch(e => { S.v = S.nt ? S.nt.id ? 'notes' : 'note' : isT(S.k) ? 'tn' : 'obj'; toast('تعذّر حفظ الصورة: ' + e.message); }); },
  install: async () => { if (!ask) { S.sh = 'inst'; return R(); } const p = ask; ask = null; p.prompt(); const c = await p.userChoice.catch(() => null); if (!c || c.outcome !== 'accepted') ask = null; R(); },
  retake: () => { S.shot = S.raw = null; S.v = 'cam'; R(); S.own ? phoneCam() : startCam(); },
  keep: async () => {
    if (S.wait) return; S.wait = true; const s = S.shot;
    const nt = S.nt;
    try { await add({ ...(nt ? nt.id ? { fn: 'noteFix', note: nt.id, item: '' } : { fn: 'note', item: '', it: nt.it, txt: nt.txt.trim(), due: nt.due } : { to: S.to }), at: s.at, lat: s.lat, lon: s.lon, acc: s.acc, img: s.url.split(',')[1], th: s.th }); }
    catch (e) { S.wait = false; return toast('لم تُحفظ الصورة. تأكد من وجود مساحة على الهاتف ثم حاول من جديد.'); }
    S.wait = false; S.shot = null; S.ns = new Set(); S.nt = null; S.v = 'home'; nt && !nt.id ? history.go(-2) : history.back(); toast(S.net ? 'حُفظت الصورة، وجارٍ إرسالها' : 'حُفظت على الهاتف في انتظار الإرسال'); sync(true);
  },
  drop: async d => { await qDel(d.v); S.q = S.q.filter(r => r.id !== d.v); R(); },
  pick: async () => { S.sh = null; if (!S.net) return toast('اختيار الشواخص يحتاج إلى اتصال'); toast('جارٍ التحميل…'); await loadTeam(); const p = S.team && S.team.find(x => x.me); if (p) A.who({ v: p.email }); else toast(S.teamErr || 'تعذّر التحميل. حاول مرة أخرى.'); },
  who: d => { S.t = ''; const e = S.team.find(p => p.email === d.v); G.v = null; loadMap(); go('asg', { who: e.email, ps: new Set(e.camps), hit: null, fc: '', fs: '', fo: false }); },
  amode: d => { S.am = d.v; R(); }, free: () => { S.fo = !S.fo; R(); },
  allon: () => { (G.d || []).filter(shown).forEach(r => S.ps.add(r.id)); R(); }, alloff: () => { (G.d || []).filter(shown).forEach(r => S.ps.delete(r.id)); R(); },
  saveasg: () => { if (S.ps.size > 80) return toast('الحد الأقصى 80 شاخصًا لكل مراقب'); if (diff().add.some(a => a[1])) { S.sh = 'move'; return R(); } A.doasg(); },
  doasg: async () => {
    if (S.wait) return; S.wait = true; S.sh = null; R();
    try { S.team = await call('assign', { email: S.who, ...diff() }); await refresh(); S.wait = false; history.back(); toast('حُفظ الإسناد'); }
    catch (e) { S.wait = false; if (e.message === 'AUTH') return relogin(); toast(e instanceof Srv ? e.message : 'تعذّر الاتصال. حاول مرة أخرى.'); }
  },
  sat: () => { if (S.v === 'tn') S.tsat = !S.tsat; else { S.sat = !S.sat; kv.set('sat', S.sat); } R(); }, remap: () => { loadMap(true); R(); },
  mine: () => { const l = (G.d || []).filter(r => S.me.camps[r.id]); if (l.length) { frame(l); S.hit = null; draw(); } }, allmap: () => { if (G.d) { S.hit = null; frame(G.d); draw(); } },
  locate: () => navigator.geolocation && navigator.geolocation.getCurrentPosition(p => { S.pos = [p.coords.longitude, p.coords.latitude]; if (!G.v) return; const q = G.P(S.pos), x = Math.max(...G.d.map(r => r.x1)), n = Math.min(...G.d.map(r => r.x0)), y = Math.max(...G.d.map(r => r.y1)), m = Math.min(...G.d.map(r => r.y0)); if (q[0] < n - 500 || q[0] > x + 500 || q[1] < m - 500 || q[1] > y + 500) return toast('موقعك الحالي خارج منطقة منى'); G.v = { x: q[0], y: q[1], k: Math.max(G.v.k, 1.5) }; draw(); }, () => toast('اسمح باستخدام الموقع لعرض مكانك'), { enableHighAccuracy: true, timeout: 20000 }),
  clear: async () => {
    S.wait = true; R();
    try { const r = await call('clearTrial', {}, 300000); for (const x of S.q.filter(x => x.s === 'sent')) await qDel(x.id); S.q = S.q.filter(x => x.s !== 'sent'); await refresh(); S.sh = null; S.wait = false; toast(r.n ? `مُسح ${cnt(r.n, 'تسجيل واحد', 'تسجيلان', 'تسجيلات')}` : 'لا توجد سجلات تجربة'); }
    catch (e) { S.wait = false; S.sh = null; toast(e instanceof Srv ? e.message : 'تعذّر الاتصال. حاول مرة أخرى.'); }
  },
  logout: () => { if (waiting().length) { S.sh = 'out'; return R(); } A.logout2(); },
  logout2: async () => { call('logout').catch(() => {}); await kv.del('token'); await kv.del('me'); await kv.del('map'); Object.assign(S, { map: null, team: null, hit: null, token: null, me: null, v: 'login', sh: null, msg: '', em: '' }); R(); },
  zin: () => { scale(1.6, G.w / 2, G.h / 2); draw(); }, zout: () => { scale(1 / 1.6, G.w / 2, G.h / 2); draw(); }
};
async function loadTeam() { S.teamErr = ''; try { S.team = await call('team'); } catch (e) { if (e.message === 'AUTH') return relogin(); S.teamErr = e instanceof Srv ? e.message : 'تعذّر الاتصال. حاول مرة أخرى.'; } if (S.v === 'team' && !S.sh) R(); }
async function login() {
  const em = $('#em').value.trim(), pw = $('#pw').value; if (S.wait) return;
  S.wait = true; S.msg = ''; S.em = em; R();
  try {
    S.token = (await call('login', { email: em, pw })).token;
    await refresh(); await kv.set('token', S.token); S.wait = false; S.v = 'home'; history.replaceState({ v: 'home', d: 0 }, '');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    R(); sync(true); loadMap();
  } catch (e) { S.wait = false; S.token = null; S.msg = e instanceof Srv ? e.message : 'تعذّر الاتصال بالسيرفر. تأكد من الشبكة ثم حاول مرة أخرى.'; R(); }
}
const app = $('#app');
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset, e); });
app.addEventListener('submit', e => { e.preventDefault(); login(); });
app.addEventListener('change', e => {
  const t = e.target, c = t.dataset.c;
  if (c === 'ni') S.nt.it = t.value; if (c === 'nd') S.nt.due = t.value;
  if (c === 'asg') { t.checked ? S.ps.add(t.value) : S.ps.delete(t.value); count(); }
  if (c === 'fc' || c === 'fs') { S[c] = t.value; if (c === 'fc') S.fs = ''; const l = (G.d || []).filter(shown); R(); if (S.am === 'map' && l.length) { frame(l); draw(); } }
  if (t.dataset.i === 'mf') { const r = find(t.value); if (r) fly(r); else if (t.value.trim()) toast('لا يوجد شاخص بهذا الرقم على الخريطة'); }
});
app.addEventListener('input', e => { if (e.target.dataset.i === 'nx') S.nt.txt = e.target.value; if (e.target.dataset.i === 'mf') { const t = norm(e.target.value), r = G.d && G.d.find(x => norm(x.id) === t); if (r) fly(r); } });
addEventListener('resize', mount);
addEventListener('online', () => { S.net = true; again = 0; if (S.me) { R(); sync(true); loadMap(); } newer(); });
addEventListener('offline', () => { S.net = false; if (S.me) R(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopCam(); stopGps(); } else { newer(); if (S.me && S.token && !live()) loadMap(); if (live()) startCam(); else if (S.v === 'shot' && S.raw) startGps(); sync(true); if (S.me && S.token && S.net && !live() && !S.busy && Date.now() - new Date(S.me.t) > 6e5) refresh().then(() => { if (!S.sh && ['home', 'map', 'out', 'site', 'notes'].includes(S.v)) R(); }).catch(() => {}); } });

(async () => {
  if ('serviceWorker' in navigator) {
    asked = Date.now(); navigator.serviceWorker.register('sw.js').catch(() => {});
    if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('ver');
  }
  R();
  try { let st; [S.token, S.me, S.q, S.map, S.tn, st] = await Promise.all([kv.get('token'), kv.get('me'), qAll(), kv.get('map'), kv.get('tents'), kv.get('sat')]); S.sat = st !== false; } catch (e) { S.msg = 'لا يسمح هذا المتصفح بالحفظ على الهاتف. افتح الصفحة من متصفح Chrome دون وضع التصفح الخفي.'; }
  if (!S.token || !S.me) { S.me = null; S.v = 'login'; return R(); }
  S.v = 'home'; history.replaceState({ v: 'home', d: 0 }, ''); R();
  // أغلق الهاتف التطبيق والكاميرا مفتوحة: يعود إلى البند والخيام المختارة نفسها
  const cm = await kv.get('cam').catch(() => null);
  if (cm) { kv.del('cam'); if (Date.now() - cm.t < 9e5 && S.v === 'home' && (!isT(cm.k || '') || cm.tv === S.me.tv && !tnOld())) { Object.assign(S, { c: cm.c, m: cm.m, k: cm.k, ns: new Set(cm.ns), nt: cm.nt }); if (W(cm.k) && (cm.nt || item(cm.m))) { if (cm.nt) { S.nc = ''; S.nf = 0; } go(cm.nt ? cm.nt.id ? 'notes' : 'note' : isT(cm.k) ? 'tn' : 'obj', {}); S.own = true; go('cam', { to: cm.to }); startCam(); const e = $('#mt'); if (e) e.textContent = 'أغلق الهاتف التطبيق أثناء التصوير. اختيارك محفوظ، صوّر مرة أخرى.'; } } }
  // بعد تحديث التطبيق يعود إلى الشاشة نفسها
  let at = null; try { at = JSON.parse(sessionStorage.getItem('at')); sessionStorage.removeItem('at'); } catch (e) { /* لا شيء محفوظ */ }
  if (at && S.v === 'home' && ['site', 'tn', 'obj', 'map', 'out', 'notes'].includes(at.v) && (!['site', 'tn'].includes(at.v) || S.me.camps[at.c]) && (at.v !== 'obj' || W(at.k)) && (at.v !== 'tn' || item(at.m))) { if (at.v === 'tn') go('site', { c: at.c, sm: at.sm }); go(at.v, { c: at.c, k: at.k, m: at.m, sm: at.sm }); }
  if (!navigator.onLine) return;
  try { S.busy = true; R(); await refresh(); S.busy = false; R(); sync(true); loadMap(); } catch (e) { S.busy = false; if (e.message === 'AUTH') return relogin(); if (!(e instanceof Srv)) S.net = false; R(); }
})();
})();
