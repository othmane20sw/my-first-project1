import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { videoPrice, imagePrice } from './pricing.js';
import { normaliseImage, normaliseVideo, DEFAULT_IMAGE, DEFAULT_VIDEO } from './models.js';
import { demoArt } from './demo.js';
import { FAL_MODELS, readPrices, falRequest } from './fal.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4' };
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'image/gif': '.gif' };
const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_BODY = 30 * 1024 * 1024;

class Oops extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; } }
const NAMES = { or: 'OpenRouter', fal: 'fal.ai' };
const FAL = { queue: 'https://queue.fal.run', api: 'https://api.fal.ai', site: 'https://fal.ai' };
const day = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

export function createApp({ dataDir = path.join(HERE, 'data'), origin = 'https://openrouter.ai', fal = FAL, pollMs = 10000 } = {}) {
  const media = path.join(dataDir, 'media');
  fs.mkdirSync(media, { recursive: true });
  const readJson = (f, d) => {
    const p = path.join(dataDir, f);
    if (!fs.existsSync(p)) return d;
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { fs.renameSync(p, `${p}.khaser-${Date.now()}`); return d; }
  };
  const writeJson = (f, v) => { const p = path.join(dataDir, f); fs.writeFileSync(`${p}.tmp`, JSON.stringify(v, null, 1), { mode: 0o600 }); fs.renameSync(`${p}.tmp`, p); };
  const config = { key: '', falKey: '', dailyLimit: 2, ...readJson('config.json', {}) };
  const keyOf = (via) => (via === 'fal' ? config.falKey : config.key);
  let items = readJson('gallery.json', []);
  const save = () => writeJson('gallery.json', items);
  const spend = readJson('spend.json', {}); // b nhar; kayb9a wakha tms7 tswira
  const addSpend = (usd, when) => { const k = day(when); spend[k] = (spend[k] || 0) + usd; writeJson('spend.json', spend); };
  const usedToday = () => (spend[day()] || 0) + items.filter((i) => i.status === 'pending' && !i.demo && !i.billed).reduce((s, i) => s + (i.estimate || 0), 0);

  // Tswira li b9at m3l9a mlli tsedd l'app: ma n9drouch n3rfo wach tkhellsat.
  for (const i of items) if (i.status === 'pending' && !i.job) { i.status = 'failed'; i.error = i.demo ? 'L\'app tseddat 9bl ma tsali.' : `L'app tseddat o hiya khddama. Chof Activity f ${NAMES[i.via || 'or']} wach tkhellsat, 9bl ma t3awd.`; }
  save();

  async function call(url, init = {}, { auth = true, timeout = 60000, via = 'or' } = {}) {
    const site = NAMES[via];
    const u = new URL(url, via === 'fal' ? fal.queue : origin);
    const ok = via === 'fal' ? Object.values(fal).some((x) => u.origin === new URL(x).origin) : u.origin === new URL(origin).origin || (u.protocol === 'https:' && u.hostname.endsWith('.openrouter.ai'));
    if (!ok) throw new Oops(410, `${site} rj3 lien machi dyalo. W9efna bach n7miw l key.`);
    const headers = { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(auth ? { Authorization: `${via === 'fal' ? 'Key' : 'Bearer'} ${init.key || keyOf(via)}` } : {}) };
    let res;
    try { res = await fetch(u, { method: init.method || 'GET', body: init.body, headers, redirect: 'error', signal: AbortSignal.timeout(timeout) }); }
    catch (e) { throw new Oops(502, e.name === 'TimeoutError' ? `${site} t3etel bzzaf o ma jawbch.` : `Ma wselnach l ${site}. Chof l'internet dyalk.`, { network: true }); }
    if (!res.ok) throw (via === 'fal' ? explainFal : explain)(res.status, await res.text());
    return res;
  }
  function explainFal(status, text) {
    let msg = text;
    try { const d = JSON.parse(text); const e = d.detail ?? d.error; msg = Array.isArray(e) ? e.map((x) => x.msg).join('. ') : typeof e === 'string' ? e : e?.message || ''; } catch { /* machi JSON */ }
    if (status === 401) return new Oops(status, 'L key dyal fal.ai ghalta wla mms7a. 7ett wa7da jdida f Settings.');
    if (/exhausted balance|top up/i.test(msg)) return new Oops(status, 'Ma b9ach credit f fal.ai. Zid credit f fal.ai/dashboard/billing o 3awd.');
    if (status === 429) return new Oops(status, 'Bzzaf d talabat f fal.ai. Tsenna chwiya o 3awd.');
    const clean = String(msg).split(config.falKey || '\0').join('[key]').slice(0, 300);
    return new Oops(status, `fal.ai rfed talab (${status})${clean ? `: ${clean}` : '.'}`);
  }
  function explain(status, text) {
    let msg = ''; let src = '';
    try { const e = JSON.parse(text).error; msg = typeof e === 'string' ? e : e?.message || ''; src = e?.metadata?.limit_source || ''; } catch { /* machi JSON */ }
    const known = {
      401: 'L key ghalta wla mms7a. 7ett wa7da jdida f Settings.',
      402: src === 'openrouter_in_flight_budget' ? 'Bzzaf d talabat f nfs lwe9t. Tsenna chwiya o 3awd.' : 'Ma b9ach credit kafi f OpenRouter. Zid credit o 3awd.',
      429: 'Bzzaf d talabat. Tsenna chwiya o 3awd.',
    };
    if (status === 403 && src === 'openrouter_key_limit') return new Oops(status, 'L key wselat l limite dyalha f OpenRouter.');
    const clean = String(msg).replace(/sk-or-[\w-]+/g, '[key]').slice(0, 300);
    return new Oops(status, known[status] || `OpenRouter rfed talab (${status})${clean ? `: ${clean}` : '.'}`);
  }

  // Taman kan9rawh mn lpage dyal l modèle. Ila ma n9drnach, kanb9aw 3la li mktoub f fal.js.
  const falModels = () => Promise.all(FAL_MODELS.map(async (m) => {
    try { const skus = readPrices(await (await call(`${fal.site}/models/${m.id}/text-to-video/llms.txt`, {}, { auth: false, timeout: 8000, via: 'fal' })).text(), m); return skus ? { ...m, skus } : m; } catch { return m; }
  }));
  let cache = null;
  async function models() {
    if (cache && Date.now() - cache.at < 3600000) return cache;
    const extra = falModels();
    try {
      const [img, vid] = await Promise.all(['/api/v1/images/models', '/api/v1/videos/models'].map(async (p) => (await call(p, {}, { auth: false, timeout: 12000 })).json()));
      cache = { at: Date.now(), live: true, list: [...img.data.map(normaliseImage), ...vid.data.map(normaliseVideo).filter(Boolean), ...await extra] };
    } catch {
      cache = { at: Date.now() - 3570000, live: false, list: [...JSON.parse(fs.readFileSync(path.join(HERE, 'models-snapshot.json'), 'utf8')), ...await extra] };
    }
    return cache;
  }
  const endpointPrices = new Map();
  async function estimate(m, q) {
    const images = q.images || 0;
    if (m.kind === 'video') return videoPrice(m.skus, { ...q, images });
    if (!endpointPrices.has(m.id)) {
      try {
        const d = await (await call(`/api/v1/images/models/${m.id}/endpoints`, {}, { auth: false, timeout: 12000 })).json();
        endpointPrices.set(m.id, (d.endpoints || d.data?.endpoints || []).map((e) => e.pricing));
      } catch { return { usd: null, kind: 'unknown' }; }
    }
    const all = endpointPrices.get(m.id).map((p) => imagePrice(p, { ...q, images }));
    if (!all.length || all.some((p) => p.usd === null)) return { usd: null, kind: 'unknown' };
    const top = all.reduce((x, y) => (y.usd > x.usd ? y : x));
    return all.every((p) => p.usd === top.usd) ? top : { usd: top.usd, kind: 'max' };
  }

  function options(m, b) {
    const pick = (name, list, v) => {
      if (!list.length) return undefined;
      if (!list.includes(v)) throw new Oops(400, `${name} "${v ?? ''}" ma kaynach f had l modèle.`);
      return v;
    };
    return {
      ratio: pick('Format', m.ratios, b.ratio), resolution: pick('Résolution', m.resolutions, b.resolution),
      quality: pick('Qualité', m.qualities, b.quality), duration: pick('Lmodda', m.durations, b.duration), audio: m.audio ? !!b.audio : undefined,
    };
  }
  const itemFile = (i) => path.join(media, path.basename(i.file));
  function source(b) {
    if (b.fromItem) {
      const i = items.find((x) => x.id === b.fromItem && x.status === 'done' && x.kind === 'image');
      if (!i) throw new Oops(400, 'Had tswira ma b9atch f la galerie.');
      const type = Object.keys(EXT).find((t) => EXT[t] === path.extname(i.file));
      return { demo: !!i.demo, ratio: i.ratio, type, url: `data:${type};base64,${fs.readFileSync(itemFile(i)).toString('base64')}` };
    }
    if (b.image) { if (typeof b.image !== 'string' || !DATA_IMAGE.test(b.image)) throw new Oops(400, 'Tswira khassha tkon PNG, JPG wla WebP.'); return { url: b.image, type: '' }; }
    return null;
  }

  async function generate(b) {
    const m = (await models()).list.find((x) => x.id === b.model);
    if (!m) throw new Oops(400, 'Had l modèle ma b9ach kayn. Khtar wa7d akhor.');
    const prompt = typeof b.prompt === 'string' ? b.prompt.trim() : '';
    if (!prompt) throw new Oops(400, 'Kteb chno bghiti tchof.');
    if (prompt.length > 5000) throw new Oops(400, 'Prompt twil bzzaf (7tta l 5000 7erf).');
    const opt = options(m, b);
    const src = source(b);
    if (m.refMin > 0 && !src) throw new Oops(400, `${m.name} khasso tswira bach ybda. Zidha b "Zid tswira".`);
    if (src && m.refMax < 1) throw new Oops(400, `${m.name} ma kay9belch tswira. 7eyydha wla khtar modèle akhor.`);
    const via = m.via || 'or';
    const demo = !config.key && !config.falKey;
    if (!demo && !keyOf(via)) throw new Oops(409, `${m.name} khasso key dyal ${NAMES[via]}. 7ettha f Settings.`);
    if (!demo && src && (src.demo || src.type === 'image/svg+xml')) throw new Oops(400, 'Had tswira dyal démo (wla SVG), ma t9derch tmchi l AI. Khtar tswira 7a9i9iya.');
    const full = [prompt, ...[b.styleText, b.moveText].filter((x) => typeof x === 'string' && x).map((x) => x.slice(0, 400))].join('\n');
    const item = { id: randomUUID(), kind: m.kind, model: m.id, modelName: m.name, prompt, style: String(b.style || '').slice(0, 40), ratio: (m.ratioFromImage && src?.ratio) || opt.ratio || '1:1', resolution: opt.resolution, duration: opt.duration, audio: opt.audio, via, demo, created: Date.now(), status: 'pending' };

    if (!demo) {
      const est = await estimate(m, { ...opt, images: src ? 1 : 0 });
      if (est.usd === null && !b.acceptUnknown) throw new Oops(409, 'Ma n9drouch n3rfo taman dyal had l modèle 9bl. Khassek twafe9 lwl.', { needAccept: true });
      if (est.usd !== null && typeof b.shown === 'number' && est.usd > b.shown + 1e-6) throw new Oops(409, `Taman tbeddel: daba $${est.usd}. Chofo o 3awd Generate.`, { price: est });
      if (usedToday() + (est.usd || 0) > config.dailyLimit) throw new Oops(409, `Hadi ghadi tfout limite dyal lyoum ($${config.dailyLimit}). Bdelha f Settings ila bghiti.`);
      item.estimate = est.usd;
    }
    items.unshift(item); save();
    if (demo) {
      setTimeout(() => finish(item, Buffer.from(demoArt(full, item.ratio, m.kind === 'video')), '.svg', 0), m.kind === 'video' ? 2200 : 1100);
    } else if (via === 'fal') {
      runFal(item, falRequest(m, full, opt, src?.url));
    } else if (m.kind === 'image') {
      runImage(item, { model: m.id, prompt: full, aspect_ratio: opt.ratio, resolution: opt.resolution, quality: opt.quality, input_references: src ? [{ type: 'image_url', image_url: { url: src.url } }] : undefined });
    } else {
      const body = { model: m.id, prompt: full, duration: opt.duration, aspect_ratio: opt.ratio, resolution: opt.resolution, generate_audio: opt.audio, frame_images: src ? [{ type: 'image_url', image_url: { url: src.url }, frame_type: 'first_frame' }] : undefined };
      runVideo(item, body);
    }
    return item;
  }
  function finish(item, buf, ext, cost) {
    if (!items.includes(item)) return;
    item.file = item.id + ext; fs.writeFileSync(path.join(media, item.file), buf);
    item.status = 'done'; item.cost = cost; item.finished = Date.now(); delete item.job; save();
  }
  function fail(item, e) { item.status = 'failed'; item.error = e.message || 'Mochkil ma m3roufch.'; delete item.job; save(); }
  // Ila ma jach taman f jawab, kan7sbo estimation bach limite tb9a s7i7a.
  const settle = (item, usage) => { const c = typeof usage?.cost === 'number' ? usage.cost : item.estimate || 0; if (!item.billed) { item.billed = true; addSpend(c); } return c; };

  async function runImage(item, body) {
    try {
      const d = await (await call('/api/v1/images', { method: 'POST', body: JSON.stringify(body) }, { timeout: 600000 })).json();
      const cost = settle(item, d.usage);
      const im = d.data?.[0];
      if (!im?.b64_json) throw new Oops(502, 'OpenRouter jawb bla tswira.');
      finish(item, Buffer.from(im.b64_json, 'base64'), EXT[im.media_type] || '.png', cost);
    } catch (e) { fail(item, e.extra?.network ? new Oops(502, `${e.message} Chof Activity f OpenRouter 9bl ma t3awd, y9der ykon tkhelles.`) : e); }
  }
  async function runVideo(item, body) {
    try {
      const d = await (await call('/api/v1/videos', { method: 'POST', body: JSON.stringify(body) }, { timeout: 120000 })).json();
      if (!d.polling_url) throw new Oops(502, 'OpenRouter ma 3tanach ra9m dyal lvidéo.');
      item.job = { id: d.id, url: d.polling_url }; save();
      setTimeout(() => poll(item), pollMs).unref?.();
    } catch (e) { fail(item, e.extra?.network ? new Oops(502, `${e.message} Chof Activity f OpenRouter 9bl ma t3awd, y9der ykon tkhelles.`) : e); }
  }
  async function runFal(item, { path: to, body }) {
    try {
      const d = await (await call(to, { method: 'POST', body: JSON.stringify(body) }, { timeout: 120000, via: 'fal' })).json();
      if (!d.status_url || !d.response_url) throw new Oops(502, 'fal.ai ma 3tanach ra9m dyal lvidéo.');
      item.job = { id: d.request_id, url: d.status_url, result: d.response_url }; save();
      setTimeout(() => poll(item), pollMs).unref?.();
    } catch (e) { fail(item, e.extra?.network ? new Oops(502, `${e.message} Chof fal.ai/dashboard 9bl ma t3awd, y9der ykon tkhelles.`) : e); }
  }
  // Kayrja3 true mlli lvidéo tsali. fal.ai ma kaygolch taman f jawab, donc kan7sbo estimation.
  async function pollFal(item) {
    const s = await (await call(item.job.url, {}, { via: 'fal' })).json();
    if (closed || s.status !== 'COMPLETED') return;
    if (s.error) throw new Oops(410, `Lvidéo ma nej7atch: ${String(s.error).slice(0, 300)}`);
    let d;
    try { d = await (await call(item.job.result, {}, { via: 'fal' })).json(); } catch (e) { if (e.status === 422) throw new Oops(410, e.message); throw e; }
    const cost = settle(item);
    if (!d.video?.url) throw new Oops(410, 'Lvidéo salat walakin ma kaynch lien dyalha. Chof fal.ai/dashboard.');
    finish(item, await download(d.video.url), '.mp4', cost);
  }
  // L fichier kayji mn serveur akhor: kannzloh bla key.
  async function download(url) {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.origin !== new URL(fal.queue).origin) throw new Oops(410, 'fal.ai 3ta lien ma mamounch.');
    let res;
    try { res = await fetch(u, { signal: AbortSignal.timeout(600000) }); if (res.ok) return Buffer.from(await res.arrayBuffer()); } catch { throw new Oops(502, 'Lvidéo wajda walakin ma n9dernach nnzloha.'); }
    throw new Oops([403, 404, 410].includes(res.status) ? 410 : 502, `Lvidéo wajda walakin ma tnzlatch (${res.status}). Chof fal.ai/dashboard.`);
  }
  const polling = new Set(); let closed = false;
  async function poll(item) {
    if (closed || item.status !== 'pending' || !item.job || !keyOf(item.via) || polling.has(item.id)) return;
    polling.add(item.id);
    try {
      if (item.via === 'fal') return await pollFal(item);
      const s = await (await call(item.job.url)).json();
      if (closed) return;
      if (s.status === 'completed') {
        const cost = settle(item, s.usage);
        const link = s.unsigned_urls?.[0];
        if (!link) throw new Oops(410, 'Lvidéo salat walakin ma kaynch lien dyalha.');
        finish(item, Buffer.from(await (await call(link, {}, { timeout: 600000 })).arrayBuffer()), '.mp4', cost);
      } else if (['failed', 'cancelled', 'expired'].includes(s.status)) {
        if (s.usage?.cost) settle(item, s.usage);
        const why = typeof s.error === 'string' ? s.error : s.error?.message;
        throw new Oops(410, `Lvidéo ma nej7atch${why ? `: ${String(why).slice(0, 300)}` : '.'}`);
      }
    } catch (e) {
      if (closed) return;
      // Ghir jawab niha2i kaywe9ef. Internet, key wla 5xx: kan3awdo nsowlo (sou2al fabor), lvidéo ma katdi3ch.
      if (e.status === 410 || e.status === 404 || e.status === 400) fail(item, e);
      else { item.note = e.message; save(); }
    } finally {
      polling.delete(item.id);
      if (!closed && item.status === 'pending') setTimeout(() => poll(item), pollMs).unref?.();
    }
  }
  const resume = () => items.filter((i) => i.status === 'pending' && i.job).forEach(poll);
  resume();

  const view = () => ({ hasKey: !!config.key, hasFal: !!config.falKey, dailyLimit: config.dailyLimit, usedToday: Math.round(usedToday() * 1e4) / 1e4, items: items.map(({ job, billed, ...i }) => i) });

  const routes = {
    'GET /api/state': async () => view(),
    'GET /api/models': async () => { const c = await models(); return { live: c.live, defaults: { image: DEFAULT_IMAGE, video: DEFAULT_VIDEO }, list: c.list.map(({ skus, ...m }) => m) }; },
    'POST /api/estimate': async (b) => {
      const m = (await models()).list.find((x) => x.id === b.model);
      if (!m) throw new Oops(400, 'Had l modèle ma b9ach kayn.');
      return estimate(m, { ...options(m, b), images: b.hasImage ? 1 : 0 });
    },
    'POST /api/generate': generate,
    'POST /api/settings': async (b) => {
      const out = {};
      if (b.dailyLimit !== undefined) {
        const n = Number(b.dailyLimit);
        if (!Number.isFinite(n) || n < 0 || n > 1000) throw new Oops(400, 'Limite khassha tkon mn 0 l 1000 dollar.');
        config.dailyLimit = n;
      }
      if (b.key) {
        const key = String(b.key).trim();
        if (!/^sk-or-[\w-]{10,200}$/.test(key)) throw new Oops(400, 'Had l key ma bach key dyal OpenRouter. Katbda b sk-or-');
        const d = (await (await call('/api/v1/key', { key }, { timeout: 20000 })).json()).data || {};
        config.key = key; out.remaining = d.limit_remaining ?? null;
      }
      if (b.falKey) {
        const key = String(b.falKey).trim();
        if (!/^[\w-]{8,80}:[\w-]{8,200}$/.test(key)) throw new Oops(400, 'Had l key ma bach key dyal fal.ai. Fiha jouj l9ism w binathom ":"');
        try { await call(`${fal.api}/v1/models/pricing?endpoint_id=${FAL_MODELS[0].id}/text-to-video`, { key }, { timeout: 20000, via: 'fal' }); }
        catch (e) { if (e.status === 401 || e.extra?.network) throw e; } // 403: key s7i7a walakin ma 3ndhach l7e9 tchof tamanat
        config.falKey = key;
      }
      if (b.removeKey) config.key = '';
      if (b.removeFalKey) config.falKey = '';
      writeJson('config.json', config); if (b.key || b.falKey) resume();
      return { ...view(), ...out };
    },
    'POST /api/delete': async (b) => {
      const i = items.find((x) => x.id === b.id);
      if (!i) return view();
      if (i.status === 'pending') throw new Oops(409, 'Ba9i khddam. Tsenna ysali 3ad ms7o.');
      if (i.file) fs.rmSync(itemFile(i), { force: true });
      items = items.filter((x) => x !== i); save(); return view();
    },
  };

  function sendFile(req, res, file, { download, isMedia } = {}) {
    let st; try { st = fs.statSync(file); } catch { res.writeHead(404).end('Ma kaynch'); return; }
    if (!st.isFile()) { res.writeHead(404).end('Ma kaynch'); return; }
    const h = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': isMedia ? 'private, max-age=86400' : 'no-cache' };
    if (isMedia) h['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    if (download) h['Content-Disposition'] = `attachment; filename="higgsfold-${path.basename(file).slice(0, 8)}${path.extname(file)}"`;
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let start = 0; let end = st.size - 1; let code = 200;
    if (r && (r[1] || r[2])) {
      start = r[1] ? Number(r[1]) : Math.max(0, st.size - Number(r[2])); end = r[1] && r[2] ? Math.min(Number(r[2]), end) : end;
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end(); return; }
      code = 206; h['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    h['Content-Length'] = Math.max(0, end - start + 1);
    res.writeHead(code, h);
    if (!st.size) { res.end(); return; }
    fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  }
  const readBody = (req) => new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n <= MAX_BODY) parts.push(c); });
    req.on('end', () => { if (n > MAX_BODY) return no(new Oops(413, 'Tswira kbira bzzaf.')); try { const v = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'); ok(v && typeof v === 'object' ? v : {}); } catch { no(new Oops(400, 'Talab ma mfhomch.')); } });
    req.on('error', no);
  });

  const server = http.createServer(async (req, res) => {
    const json = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); };
    try {
      // Ghir had l PC: ma n9bloch site akhor y3iyet 3la l'app o ykhsser flous.
      const port = server.address().port; const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
      if (!hosts.includes(req.headers.host)) throw new Oops(403, 'Mamnou3');
      const o = req.headers.origin; if (o && !hosts.some((h) => o === `http://${h}`)) throw new Oops(403, 'Mamnou3');
      res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
      const url = new URL(req.url, `http://${hosts[0]}`);
      const route = routes[`${req.method} ${url.pathname}`];
      if (route) {
        if (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] || '')) throw new Oops(415, 'Mamnou3');
        return json(200, await route(req.method === 'POST' ? await readBody(req) : {}));
      }
      if (req.method !== 'GET') throw new Oops(404, 'Ma kaynch');
      const md = /^\/media\/([0-9a-f-]{36}\.[a-z0-9]{3,4})$/.exec(url.pathname);
      if (md) return sendFile(req, res, path.join(media, md[1]), { isMedia: true, download: url.searchParams.has('download') });
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!/^(fonts\/|img\/)?[\w-]+\.(html|css|js|woff2|svg|webp)$/.test(name)) throw new Oops(404, 'Ma kaynch');
      res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
      return sendFile(req, res, path.join(HERE, 'public', name));
    } catch (e) {
      if (!(e instanceof Oops)) console.error(e);
      if (!res.headersSent) json(e.status || 500, { error: e instanceof Oops ? e.message : 'Mochkil f l\'app. Chof lktaba f lfenetre lk7la.', ...e.extra });
    }
  });
  server.on('close', () => { closed = true; });
  return server;
}
