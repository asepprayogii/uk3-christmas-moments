// Rumusnya sama dengan filter CSS, jadi pratinjau (CSS) dan hasil (piksel) terlihat sama.
// Diproses per piksel karena Safari di iPhone belum bisa diandalkan untuk ctx.filter.
export const FILTERS = [
  { id: 'asli', label: 'Asli', name: 'Asli', ops: [] },
  { id: 'natal', label: 'Hangat', name: 'Natal Hangat', ops: [['sepia', 0.3], ['saturate', 1.25], ['contrast', 1.06], ['brightness', 1.04]] },
  { id: 'mono', label: 'Mono', name: 'Hitam Putih', ops: [['grayscale', 1], ['contrast', 1.12], ['brightness', 1.03]] },
];
const find = id => FILTERS.find(f => f.id === id) || FILTERS[0];
export const cssFilter = id => find(id).ops.map(([k, v]) => `${k}(${v})`).join(' ') || 'none';

// Setiap langkah: matriks 3x3 + geseran
function matrix([kind, v]) {
  const s = 1 - v;
  if (kind === 'sepia') return [.393 + .607 * s, .769 - .769 * s, .189 - .189 * s, .349 - .349 * s, .686 + .314 * s, .168 - .168 * s, .272 - .272 * s, .534 - .534 * s, .131 + .869 * s, 0];
  if (kind === 'grayscale') return [.2126 + .7874 * s, .7152 - .7152 * s, .0722 - .0722 * s, .2126 - .2126 * s, .7152 + .2848 * s, .0722 - .0722 * s, .2126 - .2126 * s, .7152 - .7152 * s, .0722 + .9278 * s, 0];
  if (kind === 'saturate') return [.213 + .787 * v, .715 - .715 * v, .072 - .072 * v, .213 - .213 * v, .715 + .285 * v, .072 - .072 * v, .213 - .213 * v, .715 - .715 * v, .072 + .928 * v, 0];
  if (kind === 'contrast') return [v, 0, 0, 0, v, 0, 0, 0, v, 127.5 * (1 - v)];
  return [v, 0, 0, 0, v, 0, 0, 0, v, 0];
}
const clamp = x => (x < 0 ? 0 : x > 255 ? 255 : x);

export function applyPixels(d, id) {
  const steps = find(id).ops.map(matrix);
  if (!steps.length) return;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    for (let k = 0; k < steps.length; k++) {
      const m = steps[k];
      const nr = clamp(m[0] * r + m[1] * g + m[2] * b + m[9]);
      const ng = clamp(m[3] * r + m[4] * g + m[5] * b + m[9]);
      b = clamp(m[6] * r + m[7] * g + m[8] * b + m[9]); r = nr; g = ng;
    }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
}
export function applyFilter(canvas, id) {
  if (!find(id).ops.length) return canvas;
  const g = canvas.getContext('2d'), img = g.getImageData(0, 0, canvas.width, canvas.height);
  applyPixels(img.data, id); g.putImageData(img, 0, 0);
  return canvas;
}
