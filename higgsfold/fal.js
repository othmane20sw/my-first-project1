// Les modèles li ma kayninch f OpenRouter: kaydozo mn fal.ai, b key dyalha.
// Taman mn fal.ai, 2026-12-22. L'app kat3awd t9rah mn lpage dyalhom mlli tkon l'internet.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const FAL_MODELS = [{
  id: 'kling/v4.5-preview', via: 'fal', kind: 'video', maker: 'Kling', name: 'Kling 4.5 Preview', pick: true,
  ratios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'auto'], resolutions: ['480p', '1080p'], qualities: [], durations: range(3, 45),
  refMin: 0, refMax: 1, audio: false, ratioFromImage: true,
  skus: { duration_seconds_480p: 0.066, duration_seconds_1080p: 0.246 },
}];
// "$0.066** per second of output at **480p**" -> { duration_seconds_480p: 0.066 }
export function readPrices(text, m) {
  const out = {};
  for (const [, usd, res] of String(text).matchAll(/\$(\d+(?:\.\d+)?)\*\* per second[^$]{0,40}?\*\*(\d+p)\*\*/g)) if (m.resolutions.includes(res) && usd > 0) out[`duration_seconds_${res}`] ??= Number(usd);
  return m.resolutions.every((r) => out[`duration_seconds_${r}`]) ? out : null;
}
export const falRequest = (m, prompt, opt, image) => (image
  ? { path: `/${m.id}/image-to-video`, body: { prompt, start_image_url: image, duration: opt.duration, resolution: opt.resolution } }
  : { path: `/${m.id}/text-to-video`, body: { prompt, aspect_ratio: opt.ratio, duration: opt.duration, resolution: opt.resolution } });
