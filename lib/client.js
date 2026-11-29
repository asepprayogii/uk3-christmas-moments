export async function api(url, options = {}) {
  const init = { ...options };
  if (init.json !== undefined) { init.body = JSON.stringify(init.json); init.headers = { 'Content-Type': 'application/json' }; delete init.json; }
  let res;
  try { res = await fetch(url, init); }
  catch { throw Object.assign(new Error('Benangnya terputus sebentar. Cek internet, lalu coba lagi.'), { status: 0 }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Ada gangguan. Coba lagi.'), { status: res.status });
  return data;
}

export async function openCamera(facing) {
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
}

export const toBlob = (canvas, type, quality) => new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Gagal membuat gambar.'))), type, quality));

export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }

export function loadImage(url, cors) {
  return new Promise((res, rej) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => res(img); img.onerror = () => rej(new Error('Gambar tidak bisa dibuka. Coba format JPG atau PNG.'));
    img.src = url;
  });
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// Posisi foto di dalam kotak: selalu menutupi penuh, tidak boleh ada celah
export function placement(item, iw, ih, slot) {
  const scale = Math.max(slot.w / iw, slot.h / ih) * item.zoom;
  const w = iw * scale, h = ih * scale;
  const limit = (v, m) => Math.max(-m, Math.min(m, v));
  const ox = limit(item.ox, (w - slot.w) / 2), oy = limit(item.oy, (h - slot.h) / 2);
  return { x: slot.x + (slot.w - w) / 2 + ox, y: slot.y + (slot.h - h) / 2 + oy, w, h, ox, oy };
}
