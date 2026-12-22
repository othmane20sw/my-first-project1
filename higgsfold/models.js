// Liste dyal les modèles. Kan7wloha l format wa7d bach l'interface tkhdm b nfs tari9a.
export const DEFAULT_IMAGE = 'bytedance-seed/seedream-5-5';
export const DEFAULT_VIDEO = 'google/veo-3.1-lite';
const PICKS = new Set([DEFAULT_IMAGE, 'google/gemini-nano-banana-3', 'black-forest-labs/flux-3-1-image', 'qwen/qwen-image-3-pro',
  DEFAULT_VIDEO, 'google/veo-3.1-fast', 'x-ai/grok-imagine-video-1.5-lite', 'alibaba/wan-3.0', 'bytedance/seedance-2.6', 'minimax/hailuo-3-max']);
const values = (p) => (p && p.type === 'enum' ? p.values : []);
const split = (name) => { const i = name.indexOf(': '); return i > 0 ? [name.slice(0, i), name.slice(i + 2)] : ['', name]; };

export function normaliseImage(m) {
  const p = m.supported_parameters || {};
  const [maker, name] = split(m.name || m.id);
  const ref = p.input_references;
  return {
    id: m.id, kind: 'image', maker: maker || m.id.split('/')[0], name, pick: PICKS.has(m.id),
    ratios: values(p.aspect_ratio), resolutions: values(p.resolution), qualities: values(p.quality), durations: [],
    refMin: ref?.min ?? 0, refMax: ref?.max ?? 0, audio: false,
  };
}
export function normaliseVideo(m) {
  const need = m.required_input_modalities || [];
  if (need.includes('video') || need.includes('audio') || !m.supported_durations) return null;
  const [maker, name] = split(m.name || m.id);
  return {
    id: m.id, kind: 'video', maker: maker || m.id.split('/')[0], name, pick: PICKS.has(m.id),
    ratios: m.supported_aspect_ratios || [], resolutions: m.supported_resolutions || [], qualities: [],
    durations: m.supported_durations.filter((d) => d > 0).sort((a, b) => a - b),
    refMin: need.includes('image') ? 1 : 0, refMax: (m.supported_frame_images || []).includes('first_frame') ? 1 : 0,
    audio: !!m.generate_audio, skus: m.pricing_skus || {},
  };
}
