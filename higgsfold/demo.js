// Mode démo: rsoma sghar b SVG, bla internet o bla flous. Machi natija dyal AI.
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const PALETTES = [
  ['#f3c9a5', '#d9653b', '#7a2f3b', '#fbe9c8'], ['#bfe0dc', '#2f7f86', '#173f5a', '#fdf3d3'],
  ['#f6d3dc', '#c9577c', '#4b2a59', '#fff1da'], ['#d9e2b4', '#7b9a3e', '#2f4a35', '#fff6d6'],
  ['#c5d3f2', '#4a67c0', '#1f2a5c', '#ffe2b0'],
];
export function demoArt(prompt, ratio, moving) {
  let s = hash(prompt + ratio) || 1;
  const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  const [a, b] = /^\d+(\.\d+)?:\d+(\.\d+)?$/.test(ratio || '') ? ratio.split(':').map(Number) : [1, 1];
  const k = 960 / Math.max(a, b), W = Math.round(a * k), H = Math.round(b * k), m = Math.min(W, H);
  const [sky, mid, dark, sun] = PALETTES[Math.floor(r() * PALETTES.length)];
  const move = (dx, dur) => (moving ? `<animateTransform attributeName="transform" type="translate" values="0 0;${dx} 0;0 0" dur="${dur}s" repeatCount="indefinite"/>` : '');
  const hill = (base, amp, fill, dx, dur) => {
    let d = `M${-W * 0.2} ${H * 1.1}L${-W * 0.2} ${base}`; const n = 5;
    for (let i = 1; i <= n; i++) { const x = -W * 0.2 + (W * 1.4 * i) / n; d += `Q${(x - (W * 1.4) / n / 2).toFixed(0)} ${(base - amp * (0.3 + r())).toFixed(0)} ${x.toFixed(0)} ${(base + amp * (r() - 0.5) * 0.4).toFixed(0)}`; }
    return `<g>${move(dx, dur)}<path d="${d}L${W * 1.2} ${H * 1.1}Z" fill="${fill}"/></g>`;
  };
  const sx = W * (0.25 + r() * 0.5), sy = H * (0.25 + r() * 0.15), dx = W * (0.2 + r() * 0.55), dw = m * 0.2, dy = H * 0.86;
  const birds = Array.from({ length: 4 }, () => { const x = W * (0.1 + r() * 0.7), y = H * (0.1 + r() * 0.25), q = m * 0.022; return `<path d="M${x - q} ${y}q${q / 2} ${-q} ${q} 0q${q / 2} ${-q} ${q} 0" fill="none" stroke="${dark}" stroke-width="${m * 0.006}" stroke-linecap="round"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${sky}"/>`
    + `<circle cx="${sx}" cy="${sy}" r="${m * 0.14}" fill="${sun}">${moving ? `<animate attributeName="cy" values="${sy};${sy - H * 0.05};${sy}" dur="8s" repeatCount="indefinite"/>` : ''}</circle>`
    + `<g>${move(W * 0.08, 7)}${birds}</g>${hill(H * 0.62, H * 0.2, mid + '99', W * 0.03, 12)}${hill(H * 0.74, H * 0.16, mid, -W * 0.05, 10)}`
    + `<g fill="${sun}"><rect x="${dx}" y="${dy - dw}" width="${dw}" height="${dw * 1.4}"/><path d="M${dx + dw * 0.1} ${dy - dw}a${dw * 0.4} ${dw * 0.45} 0 0 1 ${dw * 0.8} 0z"/></g><path d="M${dx + dw * 0.32} ${dy + dw * 0.4}v${-dw * 0.65}a${dw * 0.18} ${dw * 0.18} 0 0 1 ${dw * 0.36} 0v${dw * 0.65}z" fill="${dark}"/>`
    + `${hill(H * 0.93, H * 0.07, dark, W * 0.08, 9)}</svg>`;
}
