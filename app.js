// التطبيق الميداني: يسجّل بنود دورات المياه بالصور، ويعمل دون اتصال ثم يرسل ما حُفظ.
// لا توجد هنا أي بيانات: كلها تأتي من السيرفر بعد الدخول.
(() => {
'use strict';
const API = window.FIELD_API_URL || 'https://script.google.com/macros/s/AKfycbz2nSWaOW7TUf_C8pqTh0a2QwnARtBoQOBUenxhoOsf6gP_nB_Gu_sCNnLop-Z6ns7n/exec';
const D0 = Date.UTC(2026, 11, 22);              // اليوم 1 في جدول البنود = 13 رجب 1448
const SN = ['لم يُنفَّذ', 'قيد التنفيذ', 'تم التنفيذ', 'بانتظار الاعتماد', 'في انتظار الإرسال'], SC = ['#8a93a3', '#E0A030', '#1E8E5A', '#3F78BD', '#7E57C2'];
const FAR = 50;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const L = x => '\u2066' + x + '\u2069';          // يمنع انعكاس أرقام مثل 9-6 داخل النص العربي
const LE = x => L(esc(x));
const hd = z => z <= 18 ? (z + 12) + ' رجب' : (z - 18) + ' شعبان';
const today = () => Math.floor((Date.now() + 108e5 - D0) / 864e5) + 1;
const cnt = (n, a, b, c) => n === 1 ? a : n === 2 ? b : n <= 10 ? n + ' ' + c : n + ' ' + a.split(' ')[0];
const RY = { timeZone: 'Asia/Riyadh' };
const hijri = d => new Intl.DateTimeFormat('ar-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', ...RY }).format(d).replace(/\s*هـ/, '');
const greg = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', ...RY }).format(d);
const hm = d => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', ...RY }).format(d);
const ic = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = { home: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>', map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>', out: '<path d="M12 16V5M7 10l5-5 5 5M4 19h16"/>', back: '<path d="M9 5l7 7-7 7"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>' };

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
const S = { v: 'load', token: null, me: null, q: [], net: navigator.onLine, busy: false, z: 1, ft: 'all' };
const W = k => S.me.wc.find(w => w.k === k), items = () => S.me.items.flatMap(g => g[1]), item = id => items().find(i => i[0] === id);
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
const bar = c => `<div class="br">${[2, 3, 4, 1, 0].map(i => `<u style="width:${c[i] / items().length * 100}%;background:${SC[i]}"></u>`).join('')}</div>`;
const netBtn = () => `<button class="net ${S.busy ? 'bz' : S.net ? '' : 'off'}" data-a="sync"><i></i>${S.busy ? 'جارٍ الإرسال' : S.net ? 'متصل' : 'دون اتصال'}</button>`;
const head = (t, p, back) => `<div class="hd">${back ? `<button class="ic" data-a="back" aria-label="رجوع">${ic(I.back)}</button>` : '<span class="em"></span>'}<div><h2>${t}</h2><p>${p}</p></div>${netBtn()}${back ? '' : `<button class="ic" data-a="acc" aria-label="الحساب">${ic(I.user)}</button>`}</div>`;
const nav = () => `<nav class="nv">${[['home', 'مهامي'], ['map', 'الخريطة'], ['out', 'الإرسال']].map(([v, t]) => { const n = v === 'out' ? waiting().length + bad().length : 0; return `<button data-a="tab" data-v="${v}" class="${S.v === v ? 'on' : ''}">${ic(I[v])}${t}${n ? `<b>${n}</b>` : ''}</button>`; }).join('')}</nav>`;

/* ---------- التثبيت على الهاتف ---------- */
let ask = null; // طلب التثبيت من المتصفح (أندرويد وكمبيوتر)
const asApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(navigator.userAgent);
const inst = () => asApp() || !(ask || IOS || ANDROID) ? '' : '<button class="b o" type="button" data-a="install">تثبيت التطبيق على الهاتف</button>';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; if (S.v === 'login' || S.v === 'home') R(); });
addEventListener('appinstalled', () => { ask = null; S.sh = null; toast('ثُبّت التطبيق. افتحه من أيقونته على شاشة الهاتف.'); });

/* ---------- الشاشات ---------- */
const V = {};
V.load = () => '<div class="lo"></div>';
V.login = () => `<div class="lo"><div class="bx"><img src="logo.png" alt="شركة جمال بكر حريري للاستشارات الهندسية"><h2>المتابعة الميدانية</h2>${S.msg ? `<p class="er" role="alert">${esc(S.msg)}</p>` : ''}<form data-f="login"><label class="fd">البريد الإلكتروني<input id="em" type="email" autocomplete="username" dir="ltr" required value="${esc(S.em)}"></label><label class="fd">كلمة المرور<input id="pw" type="password" autocomplete="current-password" dir="ltr" required></label><button class="b" ${S.wait ? 'disabled' : ''}>${S.wait ? 'جارٍ الدخول…' : 'دخول'}</button></form>${inst()}<p class="sm" style="text-align:center">استخدم حساب داش بورد متابعة التنفيذ نفسه</p></div></div>`;
V.home = () => {
  const l = S.me.wc.map(w => ({ w, n: lateN(w), c: sum(w) })).sort((a, b) => b.n - a.n || (a.w.camp > b.w.camp ? 1 : -1)), f = S.ft === 'late' ? l.filter(x => x.n) : l;
  return head('مهامي اليوم', hijri(new Date()) + ' · ' + greg(new Date())) + `<div class="bd"><div class="cd hero"><h3>${esc(S.me.name)}</h3><div class="st"><div><b>${Object.keys(S.me.camps).length}</b>شواخص مسندة</div><div><b>${l.reduce((a, x) => a + x.n, 0)}</b>بنود متأخرة</div><div><b>${l.reduce((a, x) => a + x.c[3], 0)}</b>بانتظار الاعتماد</div></div></div>
  ${S.me.trial ? '<div class="al y">وضع التجربة: التسجيلات تظهر في الداش بورد، ويمكن مسحها كلها بعد التجربة.</div>' : ''}
  ${l.length ? `<div class="sg">${[['all', 'الكل'], ['late', 'المتأخر']].map(([k, t]) => `<button data-a="ft" data-v="${k}" class="${S.ft === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : `<div class="cd"><h3>لا توجد شواخص مسندة إليك</h3><p class="sm">${S.me.admin ? 'اختر الشواخص التي تريد التجربة عليها.' : 'تواصل مع مدير المشروع لإسناد الشواخص.'}</p></div>`}
  ${f.map(({ w, n, c }) => `<button class="cd" data-a="open" data-v="${esc(w.k)}"><div class="rw"><h3 class="f">${esc(w.name)} · المخيم ${LE(w.camp)}</h3>${n ? `<span class="pl sl">${cnt(n, 'بند متأخر', 'بندان متأخران', 'بنود متأخرة')}</span>` : pill(whole(c))}</div><p class="sm">المربع ${LE(w.sq || '—')}${w.u ? ` · ${w.u} وحدة` : ''} · تم ${c[2]} من ${items().length} بندًا</p>${bar(c)}</button>`).join('')}
  ${l.length && !f.length ? '<p class="sm">لا توجد بنود متأخرة.</p>' : ''}${S.me.admin ? '<button class="b o" data-a="pick">اختيار الشواخص</button>' : ''}${inst()}</div>` + nav();
};
V.pick = () => { const q = S.pq || ''; return head('اختيار الشواخص', `المختار ${S.ps.size} من 20 بحد أقصى`, 1) + `<div class="bd"><label class="fd">بحث<input id="pq" data-i="pq" value="${esc(q)}" placeholder="رقم الشاخص أو اسم الشركة"></label><div class="cd" style="padding:4px 14px" id="pl">${plist()}</div></div><div class="ft"><button class="b" data-a="savepick" ${S.wait ? 'disabled' : ''}>${S.wait ? 'جارٍ الحفظ…' : 'حفظ الاختيار'}</button></div>`; };
const plist = () => { const q = (S.pq || '').trim(), l = (S.me.all || []).filter(a => !q || a[0].includes(q) || a[1].includes(q)).sort((a, b) => S.ps.has(b[0]) - S.ps.has(a[0])); return l.slice(0, 60).map(a => `<label class="ck"><input type="checkbox" data-c="pick" value="${esc(a[0])}" ${S.ps.has(a[0]) ? 'checked' : ''}><span>${LE(a[0])}<small>${esc(a[1] || 'دون شركة')} · ${cnt(a[2], 'دورة واحدة', 'دورتان', 'دورات')}</small></span></label>`).join('') + (l.length > 60 ? `<p class="sm">اكتب في البحث لعرض باقي الشواخص (${l.length - 60}).</p>` : l.length ? '' : '<p class="sm">لا توجد نتائج.</p>'); };
V.map = () => {
  const cs = Object.entries(S.me.camps).filter(([, c]) => c.p.length), ws = S.me.wc.filter(w => w.ll);
  if (!ws.length) return head('الخريطة', 'لا توجد شواخص مسندة') + '<div class="bd"><p class="sm">تظهر هنا الشواخص المسندة إليك.</p></div>' + nav();
  const all = cs.flatMap(([, c]) => c.p).concat(ws.map(w => w.ll)), a0 = all[0], kx = 111320 * Math.cos(a0[1] * Math.PI / 180), P = q => [(q[0] - a0[0]) * kx, (a0[1] - q[1]) * 110700];
  const xy = all.map(P), X = xy.map(p => p[0]), Y = xy.map(p => p[1]), w0 = Math.max(...X) - Math.min(...X), h0 = Math.max(...Y) - Math.min(...Y), u = Math.max(w0, h0, 60) / 100, pad = u * 8, x0 = Math.min(...X) - pad, y0 = Math.min(...Y) - pad, w = w0 + 2 * pad, h = h0 + 2 * pad;
  const tx = (p, t) => `<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" font-size="${(u * 4).toFixed(1)}" fill="#1E3A5F" stroke="#fff" stroke-width="${u}" paint-order="stroke">${esc(t)}</text>`;
  return head('الخريطة', 'اضغط على الدائرة لفتح الدورة') + `<div class="bd"><div class="mp"><div class="sc" data-w="${w}" data-h="${h}"><svg class="m" viewBox="${x0} ${y0} ${w} ${h}">${cs.map(([, c]) => `<polygon points="${c.p.map(q => P(q).map(n => n.toFixed(1)).join()).join(' ')}" fill="#f3ede2" stroke="#1E3A5F" stroke-width="${u * .5}"/>`).join('')}${ws.map(o => { const p = P(o.ll); return `<circle data-a="open" data-v="${esc(o.k)}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${u * 2.6}" fill="${lateN(o) ? '#9E2A2B' : SC[whole(sum(o))]}" stroke="#fff" stroke-width="${u * .6}"/>` + tx([p[0], p[1] - u * 5.5], o.camp + (/\d$/.test(o.name) ? ' (' + o.name.match(/\d+$/)[0] + ')' : '')); }).join('')}</svg></div><div class="zb"><button data-a="zin" aria-label="تكبير">+</button><button data-a="zout" aria-label="تصغير">−</button></div></div><div class="lg">${[0, 1, 2].map(i => `<span><i style="background:${SC[i]}"></i>${SN[i]}</span>`).join('')}<span><i style="background:#9E2A2B"></i>متأخر</span></div></div>` + nav();
};
V.obj = () => {
  const w = W(S.k);
  return head(`${esc(w.name)}`, `المخيم ${LE(w.camp)} · المربع ${LE(w.sq || '—')}`, 1) + `<div class="bd"><p class="sm">${esc(w.co || 'دون شركة')}</p>${S.me.items.map(([g, l]) => `<div class="gh">${esc(g)}</div><div class="cd li">${l.map(m => { const s = stat(w, m[0]), lt = isLate(w, m); return `<button data-a="item" data-v="${esc(m[0])}"><span class="f">${esc(m[1])}${m[3] ? `<small ${lt ? 'style="color:#9E2A2B;font-weight:700"' : ''}>${lt ? 'متأخر، كان موعده' : 'الموعد النهائي'} ${hd(m[3])}</small>` : ''}</span>${pill(s)}</button>`; }).join('')}</div>`).join('')}</div>` + nav();
};
V.cam = () => { const w = W(S.k), m = item(S.m); return `<div class="cm"><div class="vf"><video id="vd" autoplay playsinline muted></video><div class="ms" id="ms">جارٍ تشغيل الكاميرا…</div><div class="tp"><div class="tg">${esc(w.name)} · المخيم ${LE(w.camp)}<br>${esc(m[1])}</div><button class="ic" data-a="back" aria-label="إلغاء" style="font-size:24px">×</button></div></div><div class="ct"><div class="gp bad" id="gp">جارٍ تحديد الموقع…</div><button class="sh1" id="sh" data-a="shot" aria-label="التقاط الصورة" disabled></button></div></div>`; };
V.shot = () => head('مراجعة الصورة', 'تأكد من وضوحها قبل الحفظ', 1) + `<div class="bd">${S.shot.dist > FAR ? `<div class="al">موقعك يبعد ${S.shot.dist} مترًا عن الدورة. تأكد أنك في المكان الصحيح، وستظهر المسافة عند الاعتماد.</div>` : ''}<img class="ph" src="${S.shot.url}" alt="الصورة وعليها بيانات الموقع والشعار"></div><div class="b2 ft"><button class="b o" data-a="retake">إعادة التصوير</button><button class="b k" data-a="keep" ${S.wait ? 'disabled' : ''}>حفظ الصورة</button></div>`;
V.out = () => {
  const row = (r, x) => { const w = W(r.k), m = item(r.item); return `<div class="cd rw">${r.th ? `<img class="th" src="${r.th}" alt="">` : ''}<div class="f"><h3>${esc(m ? m[1] : r.item)}</h3><p class="sm">${esc(w ? w.name : 'دورة المياه')} · المخيم ${LE(r.camp)}<br>${greg(new Date(r.at))} · ${L(hm(new Date(r.at)))}</p>${x}</div></div>`; };
  const s = mine().filter(r => r.s === 'sent').sort((a, b) => b.at < a.at ? -1 : 1);
  return head('الإرسال', S.net ? 'يُرسل كل تسجيل فور حفظه' : 'تُحفظ التسجيلات على الهاتف') + `<div class="bd">${S.err ? `<div class="al">${esc(S.err)}</div>` : ''}${!S.net ? '<div class="al y">لا يوجد اتصال. تابع التسجيل والتصوير، وسيُرسل كل شيء عند عودة الشبكة وفتح التطبيق.</div>' : ''}
  <div class="gh">في انتظار الإرسال (${waiting().length})</div>${waiting().map(r => row(r, '<span class="pl s1">محفوظ على الهاتف</span>')).join('') || '<p class="sm">لا يوجد شيء في الانتظار.</p>'}${waiting().length ? `<button class="b" data-a="sync" ${S.busy ? 'disabled' : ''}>${S.busy ? 'جارٍ الإرسال…' : 'إرسال الآن'}</button>` : ''}
  ${bad().length ? `<div class="gh">لم تُقبل (${bad().length})</div>` + bad().map(r => row(r, `<p style="color:#9E2A2B;font-weight:700;font-size:14px">${esc(r.why)}</p><button class="pl s0" style="border:0;min-height:44px" data-a="drop" data-v="${r.id}">حذف من الهاتف</button>`)).join('') : ''}
  <div class="gh">أُرسل من هذا الهاتف (${s.length})</div>${s.slice(0, 40).map(r => row(r, r.to === 2 ? '<span class="pl s2">وصل، بانتظار الاعتماد</span>' : '<span class="pl s2">وصل إلى الداش بورد</span>')).join('')}</div>` + nav();
};
const SH = {
  inst: () => `<h3>تثبيت التطبيق</h3>${(IOS ? ['افتح هذه الصفحة في متصفح Safari.', 'اضغط زر المشاركة، وهو مربع يخرج منه سهم إلى أعلى.', 'اختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».', 'افتح التطبيق من أيقونته وسجّل الدخول.'] : ['افتح هذه الصفحة في متصفح Chrome.', 'اضغط قائمة النقاط الثلاث أعلى الشاشة.', 'اختر «إضافة إلى الشاشة الرئيسية»، ثم «تثبيت».', 'افتح التطبيق من أيقونته.']).map((t, i) => `<div class="rw"><span class="pl s3">${i + 1}</span><p class="f">${t}</p></div>`).join('')}<button class="b" data-a="close">حسنًا</button>`,
  item: () => { const m = item(S.m), w = W(S.k), s = stat(w, S.m); return `<h3>${esc(m[1])}</h3><p class="sm">${esc(w.name)} · المخيم ${LE(w.camp)} · ${SN[s]}</p>${s === 2 ? '<p>البند معتمد «تم التنفيذ»، ولا يمكن تغييره من هنا.</p>' : s === 4 ? '<p>لهذا البند تسجيل محفوظ على الهاتف في انتظار الإرسال.</p>' : `<button class="b k" data-a="cam">${s === 3 ? 'التقاط صورة جديدة' : 'تم التنفيذ، التقاط الصورة'}</button>${s === 0 ? '<button class="b" style="background:#E0A030;color:#1f2733" data-a="wip">بدأ التنفيذ</button>' : ''}<p class="sm">الصورة والموقع إجباريان مع «تم التنفيذ».</p>`}<button class="b o" data-a="close">إغلاق</button>`; },
  acc: () => `<h3>${esc(S.me.name)}</h3><p class="sm">${LE(S.me.email)}<br>آخر تحديث للبيانات ${L(hm(new Date(S.me.t)))}، ${greg(new Date(S.me.t))}</p>${S.me.admin ? '<button class="b o" data-a="pick">اختيار الشواخص</button>' : ''}${S.me.admin && S.me.trial ? '<button class="b x" data-a="askclear">مسح سجلات التجربة</button>' : ''}<button class="b o" data-a="logout">تسجيل الخروج</button><button class="b" data-a="close">إغلاق</button>`,
  clear: () => `<h3>مسح سجلات التجربة</h3><p>تعود كل البنود التي سُجّلت من التطبيق إلى حالتها السابقة، وتُنقل صورها إلى سلة المهملات في Drive.</p><button class="b x" data-a="clear" ${S.wait ? 'disabled' : ''}>${S.wait ? 'جارٍ المسح…' : 'مسح السجلات'}</button><button class="b" data-a="close">إلغاء</button>`,
  out: () => `<h3>تسجيلات لم تُرسل</h3><p>على الهاتف ${cnt(waiting().length, 'تسجيل واحد لم يُرسل', 'تسجيلان لم يُرسلا', 'تسجيلات لم تُرسل')}. ستبقى محفوظة، وتُرسل عندما تدخل بالحساب نفسه.</p><button class="b x" data-a="logout2">خروج</button><button class="b" data-a="close">إلغاء</button>`
};

let last = '';
function R() {
  const key = S.v + (S.k || ''), a = $('.bd') && $('.bd').scrollTop;
  if (S.v === 'cam' && last === key && $('#vd')) return; // لا يُعاد رسم الكاميرا وهي تعمل
  const f = document.activeElement && document.activeElement.id, keep = S.v === 'login' && last === key && $('#pw') ? [$('#em').value, $('#pw').value] : null;
  $('#app').innerHTML = V[S.v]() + (S.sh ? `<div class="ov" data-a="close0"><div class="sh" role="dialog" aria-modal="true">${SH[S.sh]()}</div></div>` : '') + (S.t ? `<div class="ts" role="status">${esc(S.t)}</div>` : '');
  if (keep) { $('#em').value = keep[0]; $('#pw').value = keep[1]; }
  if (key === last && $('.bd')) $('.bd').scrollTop = a;
  if (f && key === last && document.getElementById(f)) document.getElementById(f).focus();
  last = key; zoom();
}
function zoom() { const s = $('.mp .sc'); if (!s) return; const w = +s.dataset.w, h = +s.dataset.h, k = Math.min(s.clientWidth / w, s.clientHeight / h) * S.z, v = s.firstElementChild; v.style.width = w * k + 'px'; v.style.height = h * k + 'px'; v.style.marginTop = Math.max(0, (s.clientHeight - h * k) / 2) + 'px'; }
let tm; const toast = t => { S.t = t; clearTimeout(tm); tm = setTimeout(() => { S.t = ''; const e = $('.ts'); if (e) e.remove(); }, 3200); R(); };
// زر الرجوع في الهاتف يعود خطوة داخل التطبيق
const go = (v, o = {}) => { Object.assign(S, o, { v, sh: null, z: 1 }); history.pushState({ d: (history.state && history.state.d || 0) + 1, v, k: S.k, m: S.m }, ''); R(); };
addEventListener('popstate', e => { stopCam(); const s = e.state; if (!S.me) return; if (S.sh) S.sh = null; let v = s && s.v || 'home'; if (v === 'shot' || v === 'login') v = 'home'; Object.assign(S, { v, k: s && s.k || S.k, m: s && s.m || S.m }); if (v === 'pick' && !S.ps) S.v = 'home'; if ((v === 'obj' || v === 'cam') && !W(S.k)) S.v = 'home'; last = ''; R(); if (S.v === 'cam') startCam(); });

/* ---------- الكاميرا والموقع ---------- */
let stream = null, watch = null, fix = null;
function stopCam() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; }
const live = () => S.v === 'cam';
function ready() { const b = $('#sh'); if (b) b.disabled = !(fix && stream && $('#vd') && $('#vd').videoWidth); }
async function startCam() {
  stopCam(); fix = null;
  const gp = (t, bad) => { const e = $('#gp'); if (e) { e.innerHTML = t; e.className = 'gp' + (bad ? ' bad' : ''); } };
  if (navigator.geolocation) watch = navigator.geolocation.watchPosition(p => {
    if (!live()) return;
    fix = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy), t: Date.now() };
    const d = dist(W(S.k), fix);
    gp(`الموقع محدد بدقة ${fix.acc} م${d > FAR ? `<br>تبعد ${d} م عن الدورة` : ''}<br>${L(fix.lat + ', ' + fix.lon)}`, d > FAR); ready();
  }, e => { if (live() && !fix) gp(e.code === 1 ? 'اسمح للمتصفح باستخدام الموقع من إعدادات الصفحة، ثم افتح الكاميرا من جديد' : 'لم يتحدد الموقع بعد. فعّل خدمة الموقع في الهاتف واقترب من مكان مكشوف', 1); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  else gp('هذا المتصفح لا يدعم تحديد الموقع', 1);
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    if (!live()) return s.getTracks().forEach(t => t.stop());
    stream = s; const v = $('#vd'); v.srcObject = s; v.onloadeddata = () => { const m = $('#ms'); if (m) m.remove(); ready(); }; v.play().catch(() => {});
  } catch (e) { const m = $('#ms'); if (m) m.textContent = e.name === 'NotAllowedError' ? 'اسمح للمتصفح باستخدام الكاميرا من إعدادات الصفحة، ثم افتحها من جديد.' : 'تعذّر تشغيل الكاميرا. أغلق أي تطبيق آخر يستخدمها ثم حاول من جديد.'; }
}
function dist(w, p) { if (!w || !w.ll) return 0; const r = Math.PI / 180, x = (p.lon - w.ll[0]) * r * Math.cos(p.lat * r), y = (p.lat - w.ll[1]) * r; return Math.round(Math.hypot(x, y) * 6371000); }
const logo = new Image(); logo.src = 'logo.png';
function fit(g, t, max, sz, w = 800) { do g.font = `${w} ${sz}px Almarai, Tahoma, sans-serif`; while (g.measureText(t).width > max && --sz > 12); }
async function shoot() {
  const v = $('#vd'), w = W(S.k), m = item(S.m), at = new Date(), p = fix, k0 = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement('canvas'), cw = c.width = Math.round(v.videoWidth * k0), ch = c.height = Math.round(v.videoHeight * k0), g = c.getContext('2d');
  g.drawImage(v, 0, 0, cw, ch); stopCam();
  await Promise.all([document.fonts.load('800 30px Almarai', 'شركة'), document.fonts.load('700 30px Almarai', 'شركة'), logo.decode ? logo.decode().catch(() => {}) : 0]);
  // شريط واحد أسفل الصورة من ثلاثة أسطر
  const u = Math.min(cw, ch * 1.1) / 900, U = n => n * u, ph = U(152), y = ch - ph, X = cw - U(24);
  g.fillStyle = 'rgba(16,30,52,.8)'; g.fillRect(0, y, cw, ph); g.fillStyle = '#C9A46A'; g.fillRect(0, y, cw, U(4));
  g.fillStyle = '#fff'; g.beginPath(); if (g.roundRect) g.roundRect(U(20), y + U(18), U(236), U(78), U(10)); else g.rect(U(20), y + U(18), U(236), U(78)); g.fill(); g.drawImage(logo, U(30), y + U(25), U(216), U(216 * 240 / 814));
  g.textAlign = 'right'; g.direction = 'rtl'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  let t = `${w.name} · المخيم ${L(w.camp)} · المربع ${L(w.sq || '—')}`; fit(g, t, X - U(280), U(33)); g.fillText(t, X, y + U(36));
  t = `${m[1]} · ${SN[2]}`; g.fillStyle = '#35B577'; g.beginPath(); g.arc(X - U(10), y + U(79), U(10), 0, 7); g.fill(); g.fillStyle = '#fff'; fit(g, t, X - U(320), U(31)); g.fillText(t, X - U(32), y + U(80));
  t = `${hijri(at)} · ${greg(at)} · ${L(hm(at))} · ${L(p.lat + ', ' + p.lon)} بدقة ${p.acc} م · ${S.me.name}`; fit(g, t, cw - U(48), U(26), 700); g.fillText(t, X, y + U(124));
  const url = c.toDataURL('image/jpeg', .8), th = document.createElement('canvas'); th.width = 124; th.height = 156; const q = Math.max(124 / cw, 156 / ch); th.getContext('2d').drawImage(c, (124 - cw * q) / 2, 0, cw * q, ch * q);
  S.shot = { url, th: th.toDataURL('image/jpeg', .6), at: at.toISOString(), ...p, dist: dist(w, p) };
  Object.assign(S, { v: 'shot' }); R();
}

/* ---------- الحفظ والإرسال ---------- */
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
async function add(r) {
  const o = { id: uuid(), s: 'wait', email: S.me.email, k: S.k, camp: W(S.k).camp, item: S.m, at: new Date().toISOString(), ...r };
  await qPut(o); S.q.push(o); // يُحفظ على الهاتف أولًا دائمًا، ثم يُرسل
}
let again = 0, timer;
async function sync(quiet) {
  if (S.busy || !S.me || !S.token) return;
  if (!waiting().length && quiet) return;
  S.busy = true; S.err = ''; if (S.v !== 'login') R();
  try {
    for (const r of waiting().sort((a, b) => a.at < b.at ? -1 : 1)) {
      const { id, k, item, to, at, lat, lon, acc, img } = r;
      try {
        const v = await call('record', { r: { id, k, item, to, at, lat, lon, acc, img } });
        const w = W(k); if (w) w.st = v.st;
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
async function refresh() { const m = await call('boot'); S.me = m; S.net = true; await kv.set('me', m); }
async function relogin() { S.token = null; await kv.del('token'); Object.assign(S, { v: 'login', sh: null, em: S.me ? S.me.email : '', msg: 'انتهت الجلسة. سجّل الدخول من جديد، وتسجيلاتك محفوظة على الهاتف.' }); R(); }

/* ---------- الأوامر ---------- */
const A = {
  tab: d => go(d.v), back: () => history.back(), ft: d => { S.ft = d.v; R(); }, open: d => go('obj', { k: d.v }),
  item: d => { S.m = d.v; S.sh = 'item'; R(); }, close: () => { S.sh = null; R(); }, close0: (d, e) => { if (e.target.classList.contains('ov')) A.close(); },
  acc: () => { S.sh = 'acc'; R(); }, askclear: () => { S.sh = 'clear'; R(); }, sync: () => { again = 0; sync(); },
  cam: () => { go('cam'); startCam(); }, shot: () => { $('#sh').disabled = true; shoot().catch(e => { S.v = 'obj'; toast('تعذّر حفظ الصورة: ' + e.message); }); },
  install: async () => { if (!ask) { S.sh = 'inst'; return R(); } const p = ask; ask = null; p.prompt(); const c = await p.userChoice.catch(() => null); if (!c || c.outcome !== 'accepted') ask = null; R(); },
  retake: () => { S.shot = null; S.v = 'cam'; R(); startCam(); },
  wip: async () => { await add({ to: 1 }); S.sh = null; toast(S.net ? 'سُجّل البند قيد التنفيذ' : 'حُفظ على الهاتف في انتظار الإرسال'); sync(true); },
  keep: async () => {
    if (S.wait) return; S.wait = true; const s = S.shot;
    try { await add({ to: 2, at: s.at, lat: s.lat, lon: s.lon, acc: s.acc, img: s.url.split(',')[1], th: s.th }); }
    catch (e) { S.wait = false; return toast('لم تُحفظ الصورة. تأكد من وجود مساحة على الهاتف ثم حاول من جديد.'); }
    S.wait = false; S.shot = null; S.v = 'obj'; history.back(); toast(S.net ? 'حُفظت الصورة، وجارٍ إرسالها' : 'حُفظت على الهاتف في انتظار الإرسال'); sync(true);
  },
  drop: async d => { await qDel(d.v); S.q = S.q.filter(r => r.id !== d.v); R(); },
  pick: () => { if (!S.net) { S.sh = null; return toast('اختيار الشواخص يحتاج إلى اتصال'); } go('pick', { ps: new Set(Object.keys(S.me.camps)), pq: '' }); },
  savepick: async () => {
    if (S.ps.size > 20) return toast('اختر 20 شاخصًا بحد أقصى');
    S.wait = true; R();
    try { S.me = await call('camps', { camps: [...S.ps] }); await kv.set('me', S.me); S.wait = false; go('home'); }
    catch (e) { S.wait = false; if (e.message === 'AUTH') return relogin(); toast(e instanceof Srv ? e.message : 'تعذّر الاتصال. حاول مرة أخرى.'); }
  },
  clear: async () => {
    S.wait = true; R();
    try { const r = await call('clearTrial', {}, 300000); for (const x of S.q.filter(x => x.s === 'sent')) await qDel(x.id); S.q = S.q.filter(x => x.s !== 'sent'); await refresh(); S.sh = null; S.wait = false; toast(r.n ? `مُسح ${cnt(r.n, 'تسجيل واحد', 'تسجيلان', 'تسجيلات')}` : 'لا توجد سجلات تجربة'); }
    catch (e) { S.wait = false; S.sh = null; toast(e instanceof Srv ? e.message : 'تعذّر الاتصال. حاول مرة أخرى.'); }
  },
  logout: () => { if (waiting().length) { S.sh = 'out'; return R(); } A.logout2(); },
  logout2: async () => { call('logout').catch(() => {}); await kv.del('token'); await kv.del('me'); Object.assign(S, { token: null, me: null, v: 'login', sh: null, msg: '', em: '' }); R(); },
  zin: () => { S.z = Math.min(8, S.z * 1.5); zoom(); }, zout: () => { S.z = Math.max(1, S.z / 1.5); zoom(); }
};
async function login() {
  const em = $('#em').value.trim(), pw = $('#pw').value; if (S.wait) return;
  S.wait = true; S.msg = ''; S.em = em; R();
  try {
    S.token = (await call('login', { email: em, pw })).token;
    await refresh(); await kv.set('token', S.token); S.wait = false; S.v = 'home'; history.replaceState({ v: 'home', d: 0 }, '');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    R(); sync(true);
  } catch (e) { S.wait = false; S.token = null; S.msg = e instanceof Srv ? e.message : 'تعذّر الاتصال بالسيرفر. تأكد من الشبكة ثم حاول مرة أخرى.'; R(); }
}
const app = $('#app');
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset, e); });
app.addEventListener('submit', e => { e.preventDefault(); login(); });
app.addEventListener('change', e => { if (e.target.dataset.c === 'pick') { e.target.checked ? S.ps.add(e.target.value) : S.ps.delete(e.target.value); $('.hd p').textContent = `المختار ${S.ps.size} من 20 بحد أقصى`; } });
app.addEventListener('input', e => { if (e.target.dataset.i === 'pq') { S.pq = e.target.value; $('#pl').innerHTML = plist(); } });
addEventListener('resize', zoom);
addEventListener('online', () => { S.net = true; again = 0; if (S.me) { R(); sync(true); } });
addEventListener('offline', () => { S.net = false; if (S.me) R(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (live()) stopCam(); } else { if (live()) startCam(); sync(true); } });

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  R();
  try { [S.token, S.me, S.q] = await Promise.all([kv.get('token'), kv.get('me'), qAll()]); } catch (e) { S.msg = 'لا يسمح هذا المتصفح بالحفظ على الهاتف. افتح الصفحة من متصفح Chrome دون وضع التصفح الخفي.'; }
  if (!S.token || !S.me) { S.me = null; S.v = 'login'; return R(); }
  S.v = 'home'; history.replaceState({ v: 'home', d: 0 }, ''); R();
  if (!navigator.onLine) return;
  try { S.busy = true; R(); await refresh(); S.busy = false; R(); sync(true); } catch (e) { S.busy = false; if (e.message === 'AUTH') return relogin(); if (!(e instanceof Srv)) S.net = false; R(); }
})();
})();
