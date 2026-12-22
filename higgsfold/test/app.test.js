import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { createApp } from '../server.js';
import { videoPrice, imagePrice } from '../pricing.js';

const KEY = 'sk-or-v1-test-0000000000';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let fake, origin, app, base, dir, seen, polls, mode;
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const post = async (p, b, h = {}) => { const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
const state = async () => (await fetch(`${base}/api/state`)).json();
const until = async (id) => { for (let i = 0; i < 200; i++) { const x = (await state()).items.find((y) => y.id === id); if (x.status !== 'pending') return x; await new Promise((r) => setTimeout(r, 25)); } throw new Error('timeout'); };
const start = async () => { app = createApp({ dataDir: dir, origin, pollMs: 30 }); base = `http://127.0.0.1:${await listen(app)}`; };
const img = { model: 'a/img', prompt: 'qitt', ratio: '1:1', resolution: '1K' };
const vid = { model: 'a/vid', prompt: 'mwja', ratio: '16:9', resolution: '720p', duration: 4, audio: true };

before(async () => {
  seen = []; polls = 0; mode = 'ok';
  fake = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    seen.push({ m: q.method, u: q.url, auth: q.headers.authorization, b: b && JSON.parse(b) });
    const j = (v, c = 200) => { s.writeHead(c, { 'Content-Type': 'application/json' }); s.end(JSON.stringify(v)); };
    if (q.url === '/api/v1/images/models') return j({ data: [{ id: 'a/img', name: 'A: Img', supported_parameters: { aspect_ratio: { type: 'enum', values: ['1:1'] }, resolution: { type: 'enum', values: ['1K'] }, input_references: { type: 'range', min: 0, max: 2 } } }, { id: 'a/tok', name: 'A: Tok', supported_parameters: {} }] });
    if (q.url === '/api/v1/videos/models') return j({ data: [{ id: 'a/vid', name: 'A: Vid', supported_durations: [4], supported_resolutions: ['720p'], supported_aspect_ratios: ['16:9'], supported_frame_images: ['first_frame'], generate_audio: true, pricing_skus: { duration_seconds_with_audio: '0.10' } }] });
    if (q.url.endsWith('/img/endpoints')) return j({ endpoints: [{ pricing: [{ billable: 'output_image', unit: 'image', cost_usd: 0.02 }] }] });
    if (q.url.endsWith('/tok/endpoints')) return j({ endpoints: [{ pricing: [{ billable: 'output_image', unit: 'token', cost_usd: 0.00003 }] }] });
    if (q.headers.authorization !== `Bearer ${KEY}`) return j({ error: { message: 'no' } }, 401);
    if (q.url === '/api/v1/key') return j({ data: { limit_remaining: 5 } });
    if (q.url === '/api/v1/images') return mode === 'broke' ? j({ error: { message: 'x' } }, 402) : j({ data: [{ b64_json: PNG, media_type: 'image/png' }], usage: { cost: 0.021 } });
    if (q.method === 'POST' && q.url === '/api/v1/videos') return j({ id: 'v1', status: 'pending', polling_url: mode === 'evil' ? 'http://127.0.0.1:1/steal' : `${origin}/api/v1/videos/v1` }, 202);
    if (q.url === '/api/v1/videos/v1') { polls++; if (polls === 2) return j({ error: { message: 'hiccup' } }, 503); return j(polls < 4 ? { status: 'in_progress' } : { status: 'completed', unsigned_urls: [`${origin}/api/v1/videos/v1/content?index=0`], usage: { cost: 0.4 } }); }
    if (q.url.startsWith('/api/v1/videos/v1/content')) { s.writeHead(200, { 'Content-Type': 'video/mp4' }); return s.end('0123456789'); }
    j({ error: { message: 'nope' } }, 404);
  });
  origin = `http://127.0.0.1:${await listen(fake)}`;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l9ta-')); await start();
});
after(() => { app.close(); fake.close(); app.closeAllConnections(); fake.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); });
const posts = (u) => seen.filter((x) => x.m === 'POST' && x.u === u).length;

test('taman', () => {
  const veo = { duration_seconds_with_audio: '0.08', duration_seconds_without_audio: '0.05', duration_seconds_with_audio_720p: '0.05', duration_seconds_without_audio_720p: '0.03' };
  assert.equal(videoPrice(veo, { resolution: '720p', duration: 8, audio: true }).usd, 0.4);
  assert.equal(videoPrice(veo, { resolution: '1080p', duration: 8, audio: false }).usd, 0.4);
  assert.equal(videoPrice({ cents_per_image_input: '1', cents_per_video_output_second_720p: '3' }, { resolution: '720p', duration: 5, images: 1 }).usd, 0.16);
  assert.equal(videoPrice({ video_tokens: '0.0000117' }, { resolution: '720p', duration: 5 }).usd, null);
  const flux = [{ billable: 'output_image', unit: 'image', cost_usd: 0.01125, variant: 'low_1k' }, { billable: 'output_image', unit: 'image', cost_usd: 0.21, variant: 'high_4k' }];
  assert.deepEqual(imagePrice(flux, { resolution: '1K', quality: 'low' }), { usd: 0.01125, kind: 'exact' });
  assert.deepEqual(imagePrice(flux, { resolution: '2K', quality: 'low' }), { usd: 0.21, kind: 'max' });
  const seed = [{ billable: 'output_image', unit: 'image', cost_usd: 0.02 }, { billable: 'output_image', unit: 'image', cost_usd: 0.079, variant: 'ultra_high_resolution' }];
  assert.equal(imagePrice(seed, { resolution: '1K' }).usd, 0.02); assert.deepEqual(imagePrice(seed, { resolution: '2K' }), { usd: 0.079, kind: 'max' });
});
test('démo ma kay3iyetch 3la OpenRouter b flous', async () => {
  for (const b of [img, vid]) { const r = await post('/api/generate', b); assert.equal(r.status, 200); const i = await until(r.body.id); assert.equal(i.status, 'done'); assert.equal(i.demo, true); assert.match(await (await fetch(`${base}/media/${i.file}`)).text(), /^<svg/); }
  assert.equal(posts('/api/v1/images') + posts('/api/v1/videos'), 0);
});
test('site akhor mamnou3', async () => {
  assert.equal((await post('/api/generate', img, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(`${base}/api/generate`, { method: 'POST', body: '{}' })).status, 415);
  const code = await new Promise((r) => http.get(`${base}/api/state`, { headers: { Host: 'evil.example' } }, (x) => { x.resume(); r(x.statusCode); })); assert.equal(code, 403);
  for (const p of ['/data/config.json', '/..%2fdata%2fconfig.json', '/media/..%2f..%2fconfig.json', '/server.js']) assert.equal((await fetch(base + p)).status, 404);
});
test('key ghalta ma kattsejjelch, s7i7a ma kattrje3ch l navigateur', async () => {
  assert.equal((await post('/api/settings', { key: 'sk-or-v1-wrong-000000000' })).status, 401); assert.equal((await state()).hasKey, false);
  const r = await post('/api/settings', { key: KEY, dailyLimit: 1 }); assert.equal(r.body.hasKey, true); assert.equal(r.body.remaining, 5);
  assert.ok(!JSON.stringify([r.body, await state()]).includes(KEY));
});
test('tswira 7a9i9iya', async () => {
  const r = await post('/api/generate', { ...img, styleText: 'STYLE', shown: 0.02, image: `data:image/png;base64,${PNG}` }); const i = await until(r.body.id);
  assert.equal(i.status, 'done'); assert.equal(i.cost, 0.021); assert.equal((await state()).usedToday, 0.021);
  const sent = seen.findLast((x) => x.u === '/api/v1/images').b; assert.match(sent.prompt, /qitt\nSTYLE/); assert.equal(sent.input_references[0].type, 'image_url');
  assert.deepEqual(Buffer.from(await (await fetch(`${base}/media/${i.file}`)).arrayBuffer()), Buffer.from(PNG, 'base64'));
});
test('tswira -> vidéo, kat3awd tsowel mora 503 o kattkhelles mrra wa7da', async () => {
  const src = (await state()).items.find((i) => i.kind === 'image' && !i.demo); const n = posts('/api/v1/videos');
  const r = await post('/api/generate', { ...vid, fromItem: src.id, shown: 0.4 }); assert.equal((await state()).usedToday, 0.421);
  const i = await until(r.body.id); assert.equal(i.status, 'done'); assert.equal(posts('/api/v1/videos') - n, 1); assert.equal((await state()).usedToday, 0.421);
  assert.equal(seen.findLast((x) => x.m === 'POST' && x.u === '/api/v1/videos').b.frame_images[0].frame_type, 'first_frame');
  const part = await fetch(`${base}/media/${i.file}`, { headers: { Range: 'bytes=2-4' } }); assert.equal(part.status, 206); assert.equal(await part.text(), '234');
});
test('limite, taman tbeddel, taman ma m3roufch, format ghalet', async () => {
  const n = seen.filter((x) => x.m === 'POST').length;
  await post('/api/settings', { dailyLimit: 0.43 }); assert.equal((await post('/api/generate', img)).status, 409); await post('/api/settings', { dailyLimit: 5 });
  assert.equal((await post('/api/generate', { ...img, shown: 0.01 })).status, 409);
  assert.equal((await post('/api/generate', { model: 'a/tok', prompt: 'x' })).body.needAccept, true);
  assert.equal((await post('/api/generate', { ...img, ratio: '7:1' })).status, 400);
  const demo = (await state()).items.find((i) => i.demo && i.kind === 'image'); assert.equal((await post('/api/generate', { ...vid, fromItem: demo.id })).status, 400);
  assert.equal(seen.filter((x) => x.m === 'POST').length, n);
});
test('credit salat, o lien ghrib ma kayakhodch l key', async () => {
  mode = 'broke'; let i = await until((await post('/api/generate', img)).body.id); assert.match(i.error, /credit/);
  mode = 'evil'; i = await until((await post('/api/generate', vid)).body.id); assert.equal(i.status, 'failed'); assert.match(i.error, /n7miw l key/); mode = 'ok';
});
test('vidéo katkemmel mlli l\'app tseddat o t7ellat', async () => {
  polls = -30; const { id } = (await post('/api/generate', vid)).body; await new Promise((r) => setTimeout(r, 100));
  const n = posts('/api/v1/videos'); app.close(); app.closeAllConnections(); polls = 3; await start();
  assert.equal((await until(id)).status, 'done'); assert.equal(posts('/api/v1/videos'), n);
});
