import { STYLES, MOVES, EXAMPLES } from '/presets.js';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 3adi */ } };
const money = (n) => `$${n >= 1 || n === 0 ? n.toFixed(2) : n >= 0.01 ? n.toFixed(3).replace(/0$/, '') : n.toFixed(4)}`;
const ratioOf = (r) => { const m = /^([\d.]+):([\d.]+)$/.exec(r || ''); return m ? m[1] / m[2] : 1; };

let state = { items: [], hasKey: false };
let models = []; let defaults = {};
let tab = load('tab', 'home'); let kind = tab === 'video' ? 'video' : 'image';
let current = null; let style = load('style', ''); let move = '';
let picture = null; // { image } mn l PC, wla { fromItem } mn la galerie
let price = null; let sending = false; let timer = null;
const chosen = load('chosen', {});

async function api(path, body) {
  let r;
  try { r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); }
  catch { throw new Error('L\'app tseddat. 3awd 7ellha b start, 3ad rje3 hna.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Mochkil f l\'app.'), d);
  return d;
}
const showError = (id, m) => { $(id).textContent = m || ''; $(id).hidden = !m; };
const anyKey = () => state.hasKey || state.hasFal;
const keyed = (m) => (m?.via === 'fal' ? state.hasFal : state.hasKey);
const model = () => models.find((m) => m.id === $('model').value);

// ---------- Lmenus ----------
function fill(sel, list, value, label = (x) => x) {
  sel.replaceChildren(...list.map((x) => el('option', { value: x, textContent: label(x) })));
  if (list.includes(value)) sel.value = value;
  sel.closest('label').hidden = !list.length;
}
const prefer = (list, ...want) => want.find((w) => list.includes(w)) ?? list[0];
function fillModels() {
  const list = models.filter((m) => m.kind === kind);
  const opt = (m) => el('option', { value: m.id, textContent: m.refMin ? `${m.name} (khassha tswira)` : m.name });
  const makers = [...new Set(list.map((m) => m.maker))].sort((a, b) => a.localeCompare(b));
  $('model').replaceChildren(
    el('optgroup', { label: 'Bda b hado' }, ...list.filter((m) => m.pick).map(opt)),
    ...makers.map((k) => [k, list.filter((m) => m.maker === k && !m.pick)]).filter(([, l]) => l.length).map(([k, l]) => el('optgroup', { label: k }, ...l.map(opt))),
  );
  const want = chosen[kind]?.model;
  $('model').value = list.some((m) => m.id === want) ? want : defaults[kind];
  fillOptions(chosen[kind]);
}
function fillOptions(keep = {}) {
  const m = model(); if (!m) return;
  document.querySelector('.controls').classList.remove('loading');
  fill($('ratio'), m.ratios, m.ratios.includes(keep.ratio) ? keep.ratio : prefer(m.ratios, '16:9', '1:1'), (r) => (r === 'auto' ? 'Auto' : r));
  fill($('resolution'), m.resolutions, m.resolutions.includes(keep.resolution) ? keep.resolution : prefer(m.resolutions, '1K', '720p', '768p'));
  fill($('quality'), m.qualities, m.qualities.includes(keep.quality) ? keep.quality : prefer(m.qualities, 'low', 'auto'), (q) => ({ auto: 'Auto', low: 'Sghira', medium: 'Metwesta', high: 'Kbira', xhigh: 'Kbira bzzaf', max: 'Max' }[q] || q));
  const d = Number(keep.duration);
  fill($('duration'), m.durations.map(String), String(m.durations.includes(d) ? d : prefer(m.durations, 4, 5, 6)), (x) => `${x}s`);
  $('audio').closest('label').hidden = !m.audio;
  $('attach').disabled = m.refMax < 1;
  $('attach').title = m.refMax < 1 ? 'Had l modèle ma kay9belch tswira' : '';
}
const form = () => {
  const m = model();
  return { model: m.id, ratio: $('ratio').value || undefined, resolution: $('resolution').value || undefined, quality: $('quality').value || undefined, duration: m.durations.length ? Number($('duration').value) : undefined, audio: m.audio && $('audio').checked };
};
let priceRun = 0; let priceWait;
function askPrice() {
  clearTimeout(priceWait); const run = ++priceRun; price = null; drawPrice('Kan7sbo taman');
  if (model()) { chosen[kind] = form(); store('chosen', chosen); $('ratio').closest('label').hidden = !model().ratios.length || !!(picture && model().ratioFromImage); }
  priceWait = setTimeout(async () => {
    if (!model()) return;
    try { const p = await api('/api/estimate', { ...form(), hasImage: !!picture }); if (run === priceRun) { price = p; drawPrice(); } }
    catch (e) { if (run === priceRun) drawPrice(e.message); }
  }, 150);
}
function drawPrice(message) {
  const unknown = !!price && price.usd === null;
  $('acceptBox').hidden = !(unknown && keyed(model()));
  if (!unknown) $('accept').checked = false;
  const ready = !!price && !sending;
  $('generate').disabled = !ready;
  if (!price) { $('price').replaceChildren(el('small', { textContent: message || '' })); return; }
  const text = unknown ? 'Ma m3roufch 9bl' : `${price.kind === 'max' ? '7tta l ' : '~'}${money(price.usd)}`;
  $('price').replaceChildren(...(anyKey() && !keyed(model())
    ? [el('b', { textContent: text }), el('small', { textContent: `Khass key dyal ${model()?.via === 'fal' ? 'fal.ai' : 'OpenRouter'} f Settings` })]
    : anyKey()
    ? [el('b', { textContent: text }), el('small', { textContent: `Lyoum: ${money(state.usedToday)} mn ${money(state.dailyLimit)}` })]
    : [el('b', { textContent: 'Démo: $0' }), el('small', { textContent: unknown ? 'B l key: taman ma m3roufch 9bl' : `B l key: ${text}` })]));
}

// ---------- Lwr9a ----------
function radios(box, list, name, value, onpick) {
  box.replaceChildren(...list.map((s) => {
    const input = el('input', { type: 'radio', name, value: s.id, checked: s.id === value }); input.onchange = () => onpick(s.id);
    const span = el('span', { textContent: s.name }); if (s.paper) span.style.setProperty('--c', s.paper);
    return el('label', {}, input, span);
  }));
}
function setStyle(id) { style = STYLES.some((s) => s.id === id) ? id : ''; store('style', style); document.documentElement.style.setProperty('--paper', STYLES.find((s) => s.id === style).paper); }
const isMovie = (i) => i.kind === 'video' && !i.file.endsWith('.svg');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Tswira jdida katt7ell b7al wr9a mtwya 3la khamsa.
function unfold(img) {
  if (calm.matches) return;
  img.style.visibility = 'hidden';
  const run = () => {
    if (!img.isConnected || !img.offsetWidth) { img.style.visibility = ''; return; }
    const sheet = el('div', { className: 'opening', ariaHidden: 'true' });
    Object.assign(sheet.style, { left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px`, justifyContent: 'center' });
    sheet.style.setProperty('--w', `${img.offsetWidth / 5}px`);
    for (let k = 0; k < 5; k++) { const f = el('i'); f.style.backgroundImage = `url("${img.src}")`; f.style.backgroundPosition = `${k * 25}% 0`; sheet.append(f); }
    const end = () => { sheet.remove(); img.style.visibility = ''; };
    sheet.onanimationend = end; setTimeout(end, 1400); img.after(sheet);
  };
  if (img.complete && img.naturalWidth) run(); else { img.onload = run; img.onerror = () => { img.style.visibility = ''; }; }
}
let drawn = ''; let awaited = null;
function drawStage() {
  const i = state.items.find((x) => x.id === current);
  const sig = i ? `${i.id}${i.status}${i.note || ''}` : `empty${kind}`;
  if (sig === drawn) return; drawn = sig;
  const stage = $('stage'); $('actions').hidden = !i || i.status === 'pending';
  if (!i) {
    stage.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: kind === 'video' ? 'Chno ghadi yt7errek lyoum?' : 'Chno ghadi nsawro lyoum?' }),
      ...EXAMPLES[kind].map((t) => { const b = el('button', { type: 'button', textContent: t }); b.onclick = () => { $('prompt').value = t; $('prompt').focus(); }; return b; })));
    return;
  }
  if (i.status === 'pending') {
    awaited = i.id;
    const w = el('div', { className: 'waiting' }, el('b', { textContent: i.kind === 'video' ? 'Lvidéo katsayeb' : 'Tswira katsayeb' }),
      el('span', { textContent: i.note ? `${i.note} Ghan3awdo nsowlo.` : i.kind === 'video' && !i.demo ? 'T9der tched chi d9aye9. T9der tsedd l\'app o trje3 mn b3d.' : 'Chwiya d sber.' }), el('progress', { ariaLabel: 'Khddam' }));
    w.style.setProperty('--r', ratioOf(i.ratio)); stage.replaceChildren(w); return;
  }
  const again = el('button', { type: 'button', className: 'link', textContent: '3awd b nfs prompt' }); again.onclick = () => reuse(i);
  const del = el('button', { type: 'button', className: 'link', textContent: 'Ms7' }); del.onclick = () => remove(i);
  if (i.status === 'failed') {
    stage.replaceChildren(el('div', { className: 'failed' }, el('h2', { textContent: 'Had l9ta ma nej7atch' }), el('p', { textContent: i.error })));
    $('actions').replaceChildren(el('p', { textContent: i.prompt, title: i.prompt }), again, del); return;
  }
  stage.replaceChildren(isMovie(i) ? el('video', { className: 'shot', src: `/media/${i.file}`, controls: true, loop: true, autoplay: true, muted: true, playsInline: true }) : el('img', { className: 'shot', src: `/media/${i.file}`, alt: i.prompt }));
  if (awaited === i.id) { awaited = null; if (!isMovie(i)) unfold(stage.firstChild); }
  const animate = i.kind === 'image' ? el('button', { type: 'button', className: 'link', textContent: '7errekha (vidéo)' }) : null;
  if (animate) animate.onclick = () => { setPicture({ fromItem: i.id, src: `/media/${i.file}` }); setTab('video', null, true); $('prompt').value = ''; $('prompt').placeholder = 'Kteb kifach bghitiha tt7errek'; $('prompt').focus(); };
  $('actions').replaceChildren(el('p', { textContent: `${i.modelName}, ${i.demo ? 'démo' : money(i.cost || 0)}: ${i.prompt}`, title: i.prompt }),
    el('a', { className: 'link', href: `/media/${i.file}?download`, textContent: 'Télécharger' }), ...(animate ? [animate] : []), again, del);
}
function reuse(i) {
  chosen[i.kind] = { ...chosen[i.kind], model: i.model, ratio: i.ratio, resolution: i.resolution, duration: i.duration };
  if (kind !== i.kind || tab === 'gallery') setTab(i.kind, i.id); else { fillModels(); askPrice(); }
  pickStyle(i.style); $('prompt').value = i.prompt; $('prompt').focus();
}
async function remove(i) {
  if (!confirm('Tms7 had l9ta? Ma ymkench trje3.')) return;
  try { update(await api('/api/delete', { id: i.id })); if (picture?.fromItem === i.id) setPicture(null); current = null; drawStage(); } catch (e) { showError('error', e.message); }
}

// ---------- Galerie ----------
let sheetSig = '';
function drawSheet() {
  const sig = JSON.stringify(state.items.map((i) => [i.id, i.status])); if (sig === sheetSig && $('sheet').childElementCount) return; sheetSig = sig;
  if (!state.items.length) {
    const go = el('button', { type: 'button', className: 'link', textContent: 'Sayeb awel tswira' }); go.onclick = () => setTab('image');
    $('sheet').replaceChildren(el('div', { className: 'none' }, el('p', { textContent: 'La galerie khawya. Kolchi li tsaybo ghadi yb9a hna.' }), go)); return;
  }
  $('sheet').replaceChildren(...state.items.map((i) => {
    const pic = el('div', { className: 'pic' }, i.status !== 'done' ? (i.status === 'pending' ? 'Khddam' : 'Ma nej7atch') : isMovie(i) ? el('video', { src: `/media/${i.file}#t=0.1`, muted: true, preload: 'metadata' }) : el('img', { src: `/media/${i.file}`, alt: '', loading: 'lazy' }));
    const b = el('button', { type: 'button', className: 'tile' }, pic, el('span', { className: 't', textContent: i.prompt }),
      el('span', { className: 'm', textContent: `${i.kind === 'video' ? 'Vidéo' : 'Tswira'}, ${i.demo ? 'démo' : i.status === 'done' ? money(i.cost || 0) : i.modelName}` }));
    b.style.setProperty('--r', Math.min(2.4, Math.max(0.5, ratioOf(i.ratio)))); b.onclick = () => setTab(i.kind, i.id); return b;
  }));
}

// ---------- State ----------
function setTab(t, show = null, keepPicture = false) {
  tab = t; store('tab', t);
  for (const b of document.querySelectorAll('[data-tab]')) { if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  $('home').hidden = t !== 'home'; $('gallery').hidden = t !== 'gallery'; $('studio').hidden = t === 'home' || t === 'gallery';
  scrollTo(0, 0);
  if (t === 'home') return;
  if (t === 'gallery') { drawSheet(); return; }
  const changed = kind !== t; kind = t; if (changed && !keepPicture) setPicture(null); current = show ?? (changed ? null : current);
  $('movesBox').hidden = kind !== 'video'; $('prompt').placeholder = 'Kteb chno bghiti tchof';
  showError('error'); fillModels(); askPrice(); drawn = ''; drawStage();
}
function update(s) {
  state = s;
  $('openSettings').textContent = s.hasKey || s.hasFal ? `Settings, lyoum ${money(s.usedToday)}` : 'Démo: 7ett l key';
  if (price) drawPrice(); drawStage(); if (tab === 'gallery') drawSheet();
  clearTimeout(timer); if (s.items.some((i) => i.status === 'pending')) timer = setTimeout(refresh, 1500);
}
async function refresh() { try { update(await api('/api/state')); } catch (e) { showError('error', e.message); timer = setTimeout(refresh, 5000); } }
function setPicture(p) {
  picture = p; $('attached').hidden = !p; $('attach').hidden = !!p;
  if (p) $('attached').querySelector('img').src = p.src; else $('file').value = '';
}
async function takeFile(f) {
  if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) { showError('error', 'Tswira khassha tkon PNG, JPG wla WebP.'); return; }
  if (model()?.refMax < 1) { showError('error', 'Had l modèle ma kay9belch tswira. Khtar wa7d akhor.'); return; }
  try {
    const bmp = await createImageBitmap(f); const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
    const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }); const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.92); setPicture({ image: url, src: url }); showError('error'); askPrice();
  } catch { showError('error', 'Ma 9derthach n7ell had tswira. Jerreb wa7da khra.'); }
}

$('dock').onsubmit = async (ev) => {
  ev.preventDefault(); if (sending || !price) return; showError('error');
  if (!$('prompt').value.trim()) { showError('error', 'Kteb chno bghiti tchof, 3ad Generate.'); $('prompt').focus(); return; }
  sending = true; drawPrice();
  try {
    const i = await api('/api/generate', { ...form(), prompt: $('prompt').value, style, styleText: STYLES.find((s) => s.id === style)?.text, moveText: kind === 'video' ? MOVES.find((m) => m.id === move)?.text : '', image: picture?.image, fromItem: picture?.fromItem, shown: price.usd ?? undefined, acceptUnknown: $('accept').checked });
    current = i.id; $('accept').checked = false; await refresh();
  } catch (e) { showError('error', e.message); if (e.price) price = e.price; }
  sending = false; drawPrice();
};
$('prompt').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('dock').requestSubmit(); };
$('prompt').onpaste = (e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); takeFile(f); } };
$('model').onchange = () => { fillOptions(chosen[kind]); if (picture && model().refMax < 1) { setPicture(null); showError('error', 'Had l modèle ma kay9belch tswira, 7eyednaha.'); } askPrice(); };
for (const id of ['ratio', 'resolution', 'quality', 'duration', 'audio']) $(id).onchange = askPrice;
$('attach').onclick = () => $('file').click(); $('file').onchange = () => takeFile($('file').files[0]);
$('detach').onclick = () => { setPicture(null); askPrice(); };
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => setTab(b.dataset.tab);

// ---------- Settings ----------
function drawSettings(extra = '') {
  $('keyState').textContent = extra || (anyKey() ? `Key m7touta: ${[state.hasKey && 'OpenRouter', state.hasFal && 'fal.ai (Kling)'].filter(Boolean).join(', ')}.` : 'Daba nta f démo: rsoma d\'exemple, bla flous. 7ett l key bach tkhdm b AI.');
  $('removeKey').hidden = !state.hasKey; $('limit').value = state.dailyLimit; $('key').value = ''; $('removeFalKey').hidden = !state.hasFal; $('falKey').value = ''; showError('settingsError');
  $('usedToday').textContent = `Lyoum tkhser ${money(state.usedToday)}. Mlli twsel limite, l'app kat7bes.`;
}
$('openSettings').onclick = () => { drawSettings(); $('settings').showModal(); };
$('closeSettings').onclick = () => $('settings').close();
$('settingsForm').onsubmit = async (e) => {
  e.preventDefault(); $('saveSettings').disabled = true;
  try {
    const s = await api('/api/settings', { key: $('key').value || undefined, falKey: $('falKey').value || undefined, dailyLimit: $('limit').value === '' ? undefined : Number($('limit').value) });
    const withKey = !!$('key').value; const withFal = !!$('falKey').value; update(s); drawSettings(withFal && !withKey ? 'L key dyal fal.ai t9eblat. Kling 4.5 wajd.' : withKey ? `L key khddama.${typeof s.remaining === 'number' ? ` B9a fiha ${money(s.remaining)}.` : ' Ma 3ndhach limite f OpenRouter: 7sen dir liha wa7da.'}` : 'Tsejjel.');
  } catch (x) { showError('settingsError', x.message); }
  $('saveSettings').disabled = false;
};
for (const id of ['removeKey', 'removeFalKey']) $(id).onclick = async () => { if (!confirm('T7eyyed l key mn had l PC?')) return; try { update(await api('/api/settings', { [id]: true })); drawSettings(); } catch (x) { showError('settingsError', x.message); } };

// ---------- Lbdya ----------
const pickStyle = (id) => { setStyle(id); radios($('styles'), STYLES, 'style', style, setStyle); };
const pickMove = (id) => { move = id; radios($('moves'), MOVES, 'move', move, (x) => { move = x; }); };
$('looks').replaceChildren(...['zellige', 'anime', 'affiche', 'cine', 'aquarelle'].map((id) => {
  const s = STYLES.find((x) => x.id === id);
  const b = el('button', { type: 'button' }, el('img', { src: `/img/${id}.webp`, alt: '', loading: 'lazy' }), el('span', { textContent: s.name }));
  b.style.setProperty('--c', s.paper); b.onclick = () => { pickStyle(id); setTab('image'); $('prompt').focus(); }; return b;
}));
let demoMove = 'in';
$('moveButtons').replaceChildren(...MOVES.filter((m) => m.id).map((m) => {
  const b = el('button', { type: 'button', textContent: m.name }); b.setAttribute('aria-pressed', 'false');
  b.onclick = () => {
    demoMove = m.id; for (const x of $('moveButtons').children) x.setAttribute('aria-pressed', String(x === b));
    const img = $('moveDemo'); img.className = ''; void img.offsetWidth; img.className = `go-${m.id}`;
  };
  return b;
}));
$('toVideo').onclick = () => { pickMove(demoMove); setTab('video'); $('prompt').focus(); };
$('quick').onsubmit = (e) => { e.preventDefault(); $('prompt').value = $('quickPrompt').value.trim() || $('quickPrompt').placeholder; setTab('image'); $('prompt').focus(); };
async function drawCosts() {
  const rows = [
    ['bytedance-seed/seedream-5-5', 'Tswira, 1K', { ratio: '1:1', resolution: '1K' }],
    ['black-forest-labs/flux-3-1-image', 'Tswira, 1K, qualité sghira', { ratio: '1:1', resolution: '1K', quality: 'low' }],
    ['google/veo-3.1-lite', 'Vidéo, 4s, 720p, b sout', { ratio: '16:9', resolution: '720p', duration: 4, audio: true }],
    ['kling/v4.5-preview', 'Vidéo, 4s, 1080p', { ratio: '16:9', resolution: '1080p', duration: 4 }],
    ['google/veo-3.1', 'Vidéo, 4s, 720p, b sout', { ratio: '16:9', resolution: '720p', duration: 4, audio: true }],
  ];
  const got = await Promise.all(rows.map(async ([id, what, q]) => {
    const m = models.find((x) => x.id === id); if (!m) return null;
    try { const p = await api('/api/estimate', { model: id, ...q }); return p.usd === null ? null : el('tr', {}, el('th', { scope: 'row' }, el('b', { textContent: m.name }), el('span', { textContent: what })), el('td', { textContent: money(p.usd) })); } catch { return null; }
  }));
  $('costs').replaceChildren(...got.filter(Boolean)); document.querySelector('.costs').hidden = !got.some(Boolean);
}

setStyle(style); pickStyle(style); pickMove('');
if (!['home', 'image', 'video', 'gallery'].includes(tab)) tab = 'home';
$('home').hidden = tab !== 'home'; $('gallery').hidden = tab !== 'gallery'; $('studio').hidden = tab === 'home' || tab === 'gallery';
try {
  const wait = api('/api/models'); wait.catch(() => {});
  update(await api('/api/state')); drawPrice('Kanjibo les modèles');
  const m = await wait; models = m.list; defaults = m.defaults;
  setTab(tab); if (tab === 'gallery' || tab === 'home') { fillModels(); askPrice(); }
  drawCosts();
} catch (e) { showError('error', e.message); $('openSettings').textContent = 'L\'app tseddat'; }
