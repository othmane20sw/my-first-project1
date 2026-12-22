// Kay7seb taman t9ribi 9bl Generate. Kayrja3 { usd, kind } :
//   'exact' = taman mn la liste, 'max' = ma ymkench yfout hadchi, 'unknown' = ma m3roufch
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
const first = (o, keys) => { for (const k of keys) { const n = num(o[k]); if (n !== null && !Number.isNaN(n)) return n; } return null; };
const unknown = { usd: null, kind: 'unknown' };

export function videoPrice(skus, { resolution, duration, audio, images = 0 }) {
  if (!skus || !duration) return unknown;
  const r = String(resolution || '').toLowerCase();
  const a = audio ? 'with_audio' : 'without_audio';
  const long = duration > 15 ? [`long_duration_seconds_${r}`] : [];
  let perSec = first(skus, [
    `duration_seconds_${a}_${r}`, `duration_seconds_${a}`,
    `duration_seconds_with_audio_${r}`, `duration_seconds_with_audio`,
    ...long, `duration_seconds_${r}`, `video_output_seconds_${r}`, 'duration_seconds',
  ]);
  if (perSec === null) {
    const cents = first(skus, [
      `cents_per_video_output_second_${r}`, `cents_per_second_output_high_${r}`,
      `cents_per_second_output_${r}`, 'cents_per_second_output',
    ]);
    if (cents === null) return unknown;
    perSec = cents / 100;
  }
  const perImage = (first(skus, ['cents_per_image_input']) ?? 0) / 100 || (first(skus, ['reference_input_images', 'reference_images']) ?? 0);
  return { usd: round(perSec * duration + perImage * images), kind: 'exact' };
}

export function imagePrice(pricing, { resolution, quality, images = 0 }) {
  const out = (pricing || []).filter((p) => p.billable === 'output_image');
  if (!out.length || out.some((p) => p.unit !== 'image')) return unknown;
  const input = (pricing || []).filter((p) => /^input_(image|reference)/.test(p.billable) && p.unit === 'image');
  const extra = images * Math.max(0, ...input.map((p) => Number(p.cost_usd)));
  const r = String(resolution || '').toLowerCase();
  const q = String(quality || '').toLowerCase();
  if (out.length === 1) return { usd: round(Number(out[0].cost_usd) + extra), kind: 'exact' };
  const hit = out.find((p) => p.variant && [`${q}_${r}`, r, q].filter(Boolean).includes(String(p.variant).toLowerCase()));
  if (hit) return { usd: round(Number(hit.cost_usd) + extra), kind: 'exact' };
  // Entrée bla variant hiya taman l3adi (1K); "high_resolution" o khoutha homa l kbar.
  const plain = out.find((p) => !p.variant);
  if (plain && r === '1k') return { usd: round(Number(plain.cost_usd) + extra), kind: 'exact' };
  return { usd: round(Math.max(...out.map((p) => Number(p.cost_usd))) + extra), kind: 'max' };
}
const round = (n) => Math.round(n * 1e5) / 1e5;
