(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = { oriental: 'شرقية', western: 'غربية', bodysplash: 'بادي سبلاش', blends: 'تركيبات عطرية' };
const QK = [['original', 'أوريجينال'], ['outlet', 'أوتلت'], ['copy', 'هاي كوبي'], ['std', 'تركيبات وبادي سبلاش']];
const priceGrid = (attr, ml, vals, defs) => '<div class="pgrid">' + QK.map(([k, t]) => `<label><small>${t}</small><input type="number" inputmode="decimal" min="0" ${attr}="${ml}:${k}" placeholder="${defs && defs[k] != null ? 'الافتراضي ' + defs[k] : 'السعر'}" value="${vals && vals[k] != null ? vals[k] : ''}"></label>`).join('') + '</div>';
const GEN = { men: 'رجالي', women: 'نسائي', unisex: 'للجنسين' };
const AR = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const KEY = 'jb_gh_v1';
let cfg = {}; try { cfg = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
let DB = null, sha = null, dirty = false, shown = 80;
const pending = {};   // path -> {b64, preview}
const imgSrc = p => (pending[p] && pending[p].preview) || p;

const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 2600); };
const status = m => { $('#status').textContent = m; };
function markDirty(v = true) { dirty = v; $('#saveBtn').disabled = !v; }
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- GitHub ---------- */
const ready = () => cfg.repo && cfg.token;
const api = p => `https://api.github.com/repos/${cfg.repo}/contents/${p}`;
const hdr = () => ({ Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' });
const br = () => cfg.branch || 'main';
function u8b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
const textB64 = t => u8b64(new TextEncoder().encode(t));
async function ghGet(path) {
  const r = await fetch(api(path) + '?ref=' + encodeURIComponent(br()) + '&t=' + Date.now(), { headers: hdr() });
  if (r.status === 404) return null;
  if (r.status === 401 || r.status === 403) throw new Error('الرمز (Token) غير صحيح أو بلا صلاحية كتابة على المستودع');
  if (!r.ok) throw new Error('خطأ من GitHub: ' + r.status);
  return r.json();
}
async function ghPut(path, b64, msg, tries = 2) {
  const ex = path === 'site-data.json' && sha ? { sha } : await ghGet(path);
  const body = { message: msg, content: b64, branch: br() }; if (ex && ex.sha) body.sha = ex.sha;
  const r = await fetch(api(path), { method: 'PUT', headers: hdr(), body: JSON.stringify(body) });
  if ((r.status === 409 || r.status === 422) && tries > 1) { if (path === 'site-data.json') { const g = await ghGet(path); sha = g && g.sha; } return ghPut(path, b64, msg, tries - 1); }
  if (!r.ok) throw new Error('تعذر رفع ' + path + ' (' + r.status + ')');
  const j = await r.json(); if (path === 'site-data.json') sha = j.content.sha;
}
async function loadDB() {
  status('جارٍ تحميل البيانات…');
  try {
    if (ready()) {
      const g = await ghGet('site-data.json');
      if (!g) throw new Error('الملف site-data.json غير موجود في المستودع');
      sha = g.sha; DB = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(g.content.replace(/\s/g, '')), c => c.charCodeAt(0))));
      status('متصل بـ ' + cfg.repo + ' — التعديلات تُنشر مباشرة عند الحفظ');
    } else {
      DB = await (await fetch('site-data.json', { cache: 'no-cache' })).json();
      status('غير مربوط بـ GitHub — اذهب لتبويب «الربط مع GitHub» لتفعيل النشر');
    }
  } catch (e) {
    status('⚠ ' + e.message);
    if (!DB) { try { DB = await (await fetch('site-data.json', { cache: 'no-cache' })).json(); } catch (_) {} }
  }
  if (DB) renderAll();
}
async function save() {
  if (!DB) return;
  const out = JSON.parse(JSON.stringify(DB));
  if (!ready()) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })); a.download = 'site-data.json'; a.click();
    toast('غير مربوط بـ GitHub: تم تنزيل الملف فقط (الصور الجديدة لا تُرفع بهذه الطريقة)'); return;
  }
  const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
  try {
    for (const [p, v] of Object.entries(pending)) { status('رفع صورة ' + p); await ghPut(p, v.b64, 'رفع صورة'); delete pending[p]; }
    status('نشر البيانات…');
    await ghPut('site-data.json', textB64(JSON.stringify(out, null, 1)), 'تحديث بيانات المتجر من لوحة التحكم');
    markDirty(false); status('تم الحفظ ✔ — يظهر في الموقع خلال دقيقة تقريباً'); toast('تم الحفظ والنشر');
  } catch (e) { markDirty(true); status('⚠ ' + e.message); toast('فشل الحفظ: ' + e.message); }
  btn.textContent = 'حفظ ونشر التغييرات';
}
$('#saveBtn').addEventListener('click', save);

/* ---------- صور ---------- */
function resize(file, max = 1000) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', 0.86); URL.revokeObjectURL(url);
      res({ b64: d.split(',')[1], preview: d });
    };
    im.onerror = () => rej(new Error('تعذر قراءة الصورة'));
    im.src = url;
  });
}
const stamp = () => Date.now().toString(36);
async function stageImage(file, path) { pending[path] = await resize(file); return path; }

/* ---------- تبويبات ---------- */
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  [...$('#tabs').children].forEach(x => x.classList.toggle('on', x === b));
  ['products', 'offers', 'sizes', 'bulk', 'settings'].forEach(t => $('#t-' + t).hidden = t !== b.dataset.t);
});
function renderAll() { renderProducts(); renderOffers(); renderSizes(); renderBulk(); renderSettings(); }

/* ---------- العطور ---------- */
let fq = '', fc = 'all';
function filtered() {
  const q = AR(fq).trim().toLowerCase();
  return DB.products.filter(p => {
    if (fc === 'none' && p.cat) return false;
    if (fc !== 'all' && fc !== 'none' && p.cat !== fc) return false;
    if (fc === 'hidden') return false;
    return !q || String(p.id) === q || AR(p.name).toLowerCase().includes(q);
  });
}
function renderProducts() {
  const el = $('#t-products');
  const keep = document.activeElement && document.activeElement.id === 'pq';
  el.innerHTML = `<div class="bar"><input id="pq" type="search" placeholder="بحث بالرقم أو الاسم" value="${esc(fq)}">
    <select id="pf"><option value="all">كل العطور</option><option value="none">غير مصنفة</option><option value="oriental">شرقية</option><option value="western">غربية</option><option value="bodysplash">بادي سبلاش</option><option value="blends">تركيبات عطرية</option></select>
    <button class="btn fill" id="addP">إضافة عطر</button></div>
    <div class="note" style="margin-bottom:8px">إجمالي ${DB.products.length} عطر — الأكثر مبيعاً: ${DB.products.filter(p => p.best).length}/6 — المخفي: ${DB.products.filter(p => p.hidden).length}</div><div id="plist"></div>`;
  $('#pf').value = fc;
  const list = filtered(), part = list.slice(0, shown);
  $('#plist').innerHTML = part.map(p => `<button class="arow" data-id="${p.id}"><img src="${esc(imgSrc(p.img))}" alt="" loading="lazy">
    <span class="m"><b>${esc(p.name)}</b><small>${p.cat ? `<span class="tag g">${CATS[p.cat]}</span>` : '<span class="tag">غير مصنف</span>'}${p.gender ? `<span class="tag g">${GEN[p.gender]}</span>` : ''}${p.best ? '<span class="tag g">★ الأكثر مبيعاً</span>' : ''}${p.hidden ? '<span class="tag">مخفي</span>' : ''}</small></span></button>`).join('') +
    (list.length > shown ? `<button class="btn" id="more" style="width:100%">عرض المزيد (${list.length - shown})</button>` : '') + (list.length ? '' : '<p class="note">لا توجد نتائج.</p>');
  if (keep) { const q = $('#pq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
$('#t-products').addEventListener('input', e => { if (e.target.id === 'pq') { fq = e.target.value; shown = 80; renderProducts(); } });
$('#t-products').addEventListener('change', e => { if (e.target.id === 'pf') { fc = e.target.value; shown = 80; renderProducts(); } });
$('#t-products').addEventListener('click', e => {
  if (e.target.id === 'more') { shown += 80; return renderProducts(); }
  if (e.target.id === 'addP') return editProduct(null);
  const r = e.target.closest('.arow'); if (r) editProduct(DB.products.find(p => p.id === +r.dataset.id));
});

/* ---------- نافذة التعديل ---------- */
const sheet = $('#sheet'), scrim = $('#scrim');
function openSheet(html) { sheet.innerHTML = html; sheet.classList.add('on'); scrim.classList.add('on'); sheet.scrollTop = 0; }
function closeSheet() { sheet.classList.remove('on'); scrim.classList.remove('on'); renderAll(); }
scrim.addEventListener('click', closeSheet);

function editProduct(p) {
  const isNew = !p;
  if (isNew) p = { id: Math.max(0, ...DB.products.map(x => x.id)) + 1, name: '', img: '', cat: null, gender: null, best: false, hidden: false, over: {}, _new: true };
  const sel = (map, v, blank) => `<option value="">${blank}</option>` + Object.entries(map).map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${t}</option>`).join('');
  const sizes = DB.settings.sizes.map(s => {
    const o = (p.over || {})[s.ml] || {}, on = o.on != null ? o.on : s.on;
    return `<div class="card"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-on="${s.ml}" ${on ? 'checked' : ''}>${s.ml} مل</label>${priceGrid('data-pr', s.ml, o.price, s.price)}</div>`;
  }).join('');
  openSheet(`<h2>${isNew ? 'إضافة عطر جديد' : 'عطر رقم ' + p.id}</h2>
    ${p.img ? `<img class="thumb" id="pthumb" src="${esc(imgSrc(p.img))}" alt="">` : '<img class="thumb" id="pthumb" alt="" hidden>'}
    <label class="f"><span>${isNew ? 'صورة العطر (إلزامية)' : 'تغيير الصورة'}</span><input type="file" id="pfile" accept="image/*"></label>
    <label class="f"><span>الاسم (يظهر تحت الصورة)</span><input type="text" id="pname" value="${esc(p.name)}" placeholder="مثال: اسم العطر"></label>
    <label class="f"><span>القسم</span><select id="pcat">${sel(CATS, p.cat, 'غير مصنف (يظهر في كل الأقسام)')}</select></label>
    <label class="f"><span>الفئة</span><select id="pgen">${sel(GEN, p.gender, 'غير مصنف (يظهر في كل الفئات)')}</select></label>
    <label class="ck"><input type="checkbox" id="pbest" ${p.best ? 'checked' : ''}>من الأكثر مبيعاً (6 كحد أقصى)</label>
    <label class="ck"><input type="checkbox" id="phid" ${p.hidden ? 'checked' : ''}>إخفاء هذا العطر من الموقع</label>
    <h3 style="margin:16px 0 4px;color:#e8c765;font-size:17px">الأحجام والأسعار لهذا العطر</h3><p class="note" style="margin:0 0 8px">اترك السعر فارغاً لاستخدام السعر الافتراضي. أزل العلامة لإخفاء الحجم.</p>${sizes}
    <button class="btn fill" id="pdone" style="width:100%;margin-top:6px">${isNew ? 'إضافة العطر' : 'تم'}</button>
    ${isNew ? '' : '<button class="btn red" id="pdel" style="width:100%;margin-top:10px">حذف العطر نهائياً</button>'}`);
  p.over = p.over || {};
  const bestCount = () => DB.products.filter(x => x.best && x.id !== p.id).length;
  sheet.onchange = async e => {
    const t = e.target; markDirty();
    if (t.id === 'pfile' && t.files[0]) {
      try { const path = p._new ? `assets/images/p/${p.id}.jpg` : `assets/images/p/${p.id}-${stamp()}.jpg`; p.img = await stageImage(t.files[0], path); const th = $('#pthumb'); th.src = imgSrc(p.img); th.hidden = false; } catch (er) { toast(er.message); }
    } else if (t.id === 'pname') p.name = t.value.trim();
    else if (t.id === 'pcat') p.cat = t.value || null;
    else if (t.id === 'pgen') p.gender = t.value || null;
    else if (t.id === 'phid') p.hidden = t.checked;
    else if (t.id === 'pbest') { if (t.checked && bestCount() >= 6) { t.checked = false; toast('الحد الأقصى 6 عطور في الأكثر مبيعاً. أزل واحداً أولاً.'); } else p.best = t.checked; }
    else if (t.dataset.on) {
      const ml = t.dataset.on, def = DB.settings.sizes.find(s => String(s.ml) === ml).on; const o = p.over[ml] = p.over[ml] || {};
      if (t.checked === def) delete o.on; else o.on = t.checked; if (!Object.keys(o).length) delete p.over[ml];
    } else if (t.dataset.pr) {
      const [ml, k] = t.dataset.pr.split(':'), o = p.over[ml] = p.over[ml] || {}; o.price = o.price || {};
      if (t.value === '') delete o.price[k]; else o.price[k] = Math.max(0, +t.value);
      if (!Object.keys(o.price).length) delete o.price; if (!Object.keys(o).length) delete p.over[ml];
    }
  };
  sheet.onclick = e => {
    if (e.target.id === 'pdel') { if (confirm('حذف العطر رقم ' + p.id + ' نهائياً؟')) { DB.products = DB.products.filter(x => x.id !== p.id); markDirty(); closeSheet(); } return; }
    if (e.target.id === 'pdone') {
      const nm = $('#pname').value.trim(); if (nm) p.name = nm;
      if (isNew) {
        if (!p.img) return toast('اختر صورة للعطر أولاً');
        if (!p.name) p.name = String(p.id);
        delete p._new; DB.products.push(p); markDirty();
      }
      closeSheet();
    }
  };
}

/* ---------- العروض ---------- */
function renderOffers() {
  const el = $('#t-offers');
  el.innerHTML = `<div class="bar"><button class="btn fill" id="addO">إضافة عرض</button></div>
    <p class="note">يظهر قسم العروض في آخر الصفحة الرئيسية. أي عرض تخفيه لا يظهر للعملاء، ولو أخفيت كل العروض يختفي القسم كله.</p>` +
    (DB.offers || []).map((o, i) => `<div class="card" data-i="${i}"><div style="display:flex;gap:10px;align-items:center"><img src="${esc(imgSrc(o.img))}" alt="" style="width:76px;height:76px;border-radius:8px;object-fit:cover"><div style="flex:1">
      <textarea rows="3" data-txt placeholder="نص العرض أو الخصم">${esc(o.text)}</textarea></div></div>
      <label class="ck"><input type="checkbox" data-vis ${o.visible ? 'checked' : ''}>إظهار العرض في الموقع</label>
      <label class="f"><span>تغيير صورة العرض</span><input type="file" accept="image/*" data-file></label>
      <button class="btn red" data-del style="margin-top:10px">حذف العرض</button></div>`).join('');
}
$('#t-offers').addEventListener('change', async e => {
  const c = e.target.closest('.card'); if (!c) return; const o = DB.offers[+c.dataset.i]; markDirty();
  if (e.target.matches('[data-txt]')) o.text = e.target.value;
  else if (e.target.matches('[data-vis]')) o.visible = e.target.checked;
  else if (e.target.matches('[data-file]') && e.target.files[0]) { try { o.img = await stageImage(e.target.files[0], `assets/images/offers/${o.id}-${stamp()}.jpg`); renderOffers(); } catch (er) { toast(er.message); } }
});
$('#t-offers').addEventListener('click', e => {
  if (e.target.id === 'addO') return addOffer();
  if (e.target.matches('[data-del]')) { const c = e.target.closest('.card'); if (confirm('حذف هذا العرض؟')) { DB.offers.splice(+c.dataset.i, 1); markDirty(); renderOffers(); } }
});
function addOffer() {
  openSheet(`<h2>إضافة عرض</h2><label class="f"><span>صورة العرض (إلزامية)</span><input type="file" id="ofile" accept="image/*"></label>
    <label class="f"><span>نص العرض أو الخصم</span><textarea id="otxt" rows="3"></textarea></label>
    <button class="btn fill" id="odone" style="width:100%;margin-top:14px">إضافة</button>`);
  sheet.onchange = null;
  sheet.onclick = async e => {
    if (e.target.id !== 'odone') return;
    const f = $('#ofile').files[0]; if (!f) return toast('اختر صورة للعرض');
    const id = 'o' + stamp();
    try { const img = await stageImage(f, `assets/images/offers/${id}.jpg`); (DB.offers = DB.offers || []).push({ id, img, text: $('#otxt').value.trim(), visible: true }); markDirty(); closeSheet(); } catch (er) { toast(er.message); }
  };
}

/* ---------- الأحجام الافتراضية ---------- */
function renderSizes() {
  $('#t-sizes').innerHTML = `<p class="note">الأسعار الافتراضية تنطبق على كل العطور، ويمكنك تغيير الحجم أو السعر لعطر معين من صفحة تعديله. أوريجينال وأوتلت وهاي كوبي لقسمي الشرقية والغربية، والسعر الأخير لتركيبات عطرية وبادي سبلاش. الحجم بلا سعر يظهر للعميل «السعر عند التأكيد».</p>` +
    DB.settings.sizes.map(s => `<div class="card"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-d="${s.ml}" ${s.on ? 'checked' : ''}>${s.ml} مل</label>${priceGrid('data-dp', s.ml, s.price, null)}</div>`).join('');
}
$('#t-sizes').addEventListener('change', e => {
  const t = e.target; markDirty();
  if (t.dataset.d) DB.settings.sizes.find(s => String(s.ml) === t.dataset.d).on = t.checked;
  if (t.dataset.dp) { const [ml, k] = t.dataset.dp.split(':'), s = DB.settings.sizes.find(x => String(x.ml) === ml); s.price = s.price || {}; s.price[k] = t.value === '' ? null : Math.max(0, +t.value); }
});

/* ---------- تصنيف جماعي ---------- */
function parseIds(txt) {
  const ids = new Set();
  AR(txt).split(/[,،\s]+/).filter(Boolean).forEach(part => {
    const m = /^(\d+)-(\d+)$/.exec(part);
    if (m) { for (let i = +m[1]; i <= +m[2]; i++) ids.add(i); } else if (/^\d+$/.test(part)) ids.add(+part);
  });
  return [...ids];
}
function renderBulk() {
  const opt = (map, blank) => `<option value="">${blank}</option>` + Object.entries(map).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  $('#t-bulk').innerHTML = `<div class="card"><h3>تصنيف مجموعة عطور دفعة واحدة</h3>
    <p>اكتب أرقام العطور، مثال: 1-20, 25, 30-35</p>
    <textarea id="bids" rows="2" placeholder="أرقام العطور"></textarea>
    <label class="f"><span>القسم</span><select id="bcat">${opt(CATS, 'بدون تغيير')}</select></label>
    <label class="f"><span>الفئة</span><select id="bgen">${opt(GEN, 'بدون تغيير')}</select></label>
    <label class="f"><span>الظهور</span><select id="bvis"><option value="">بدون تغيير</option><option value="hide">إخفاء</option><option value="show">إظهار</option></select></label>
    <button class="btn fill" id="bapply" style="width:100%;margin-top:12px">تطبيق</button></div>
    <div class="card"><h3>الأكثر مبيعاً (6 عطور كحد أقصى)</h3><p>اكتب أرقام العطور الستة التي تظهر في الصفحة الرئيسية.</p>
    <input type="text" id="bbest" value="${DB.products.filter(p => p.best).map(p => p.id).join(', ')}">
    <button class="btn fill" id="bbapply" style="width:100%;margin-top:12px">تعيين الأكثر مبيعاً</button></div>`;
}
$('#t-bulk').addEventListener('click', e => {
  if (e.target.id === 'bapply') {
    const ids = parseIds($('#bids').value).filter(i => DB.products.some(p => p.id === i));
    const cat = $('#bcat').value, gen = $('#bgen').value, vis = $('#bvis').value;
    if (!ids.length) return toast('اكتب أرقام عطور صحيحة');
    if (!cat && !gen && !vis) return toast('اختر قسماً أو فئة أو ظهوراً لتطبيقه');
    DB.products.forEach(p => { if (ids.includes(p.id)) { if (cat) p.cat = cat; if (gen) p.gender = gen; if (vis) p.hidden = vis === 'hide'; } });
    markDirty(); toast('تم تعديل ' + ids.length + ' عطر'); renderProducts(); $('#bids').value = '';
  }
  if (e.target.id === 'bbapply') {
    const ids = parseIds($('#bbest').value).filter(i => DB.products.some(p => p.id === i));
    if (ids.length > 6) return toast('الحد الأقصى 6 عطور');
    DB.products.forEach(p => p.best = ids.includes(p.id)); markDirty(); toast('تم تعيين الأكثر مبيعاً'); renderProducts();
  }
});

/* ---------- الربط مع GitHub ---------- */
function renderSettings() {
  $('#t-settings').innerHTML = `<div class="card"><h3>ربط لوحة التحكم بالمستودع</h3>
    <p class="note">لكي تُنشر التعديلات تلقائياً على الموقع، أدخل بيانات المستودع ورمز الوصول (Token). يُحفظ الرمز على هذا الجهاز فقط ولا يظهر لأحد.</p>
    <label class="f"><span>المستودع (اسم المستخدم/اسم المستودع)</span><input type="text" id="gRepo" dir="ltr" placeholder="username/aljabali-perfumes" value="${esc(cfg.repo || '')}"></label>
    <label class="f"><span>الفرع</span><input type="text" id="gBr" dir="ltr" placeholder="main" value="${esc(cfg.branch || 'main')}"></label>
    <label class="f"><span>رمز الوصول (Token)</span><input type="password" id="gTok" dir="ltr" placeholder="github_pat_…" value="${esc(cfg.token || '')}"></label>
    <button class="btn fill" id="gSave" style="width:100%;margin-top:12px">حفظ وإعادة تحميل البيانات</button>
    ${cfg.token ? '<button class="btn red" id="gOut" style="width:100%;margin-top:10px">فصل هذا الجهاز</button>' : ''}</div>
    <div class="card"><h3>طريقة إنشاء الرمز</h3><p class="note">من GitHub: Settings ← Developer settings ← Personal access tokens ← Fine-grained tokens ← Generate new token. اختر هذا المستودع فقط، وفي Permissions اجعل Contents = Read and write. انسخ الرمز والصقه هنا.</p></div>`;
}
$('#t-settings').addEventListener('click', async e => {
  if (e.target.id === 'gSave') {
    cfg = { repo: $('#gRepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''), branch: $('#gBr').value.trim() || 'main', token: $('#gTok').value.trim() };
    localStorage.setItem(KEY, JSON.stringify(cfg)); sha = null; DB = null; await loadDB();
  }
  if (e.target.id === 'gOut') { localStorage.removeItem(KEY); cfg = {}; sha = null; DB = null; await loadDB(); }
});

loadDB();
})();
