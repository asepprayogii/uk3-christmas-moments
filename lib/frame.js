export const W = 1080, H = 1920;
export const LAYOUTS = { 1: [1, 1], 2: [1, 2], 3: [1, 3], 4: [2, 2], 6: [2, 3] }; // [kolom, baris]
export const THEMES = { Emerald: '#154230', Burgundy: '#5D1E21' };
export const MAX_TAKES = 10;

// Posisi kotak foto: tepi 60, atas 120, bawah 300, jarak 30
export function getSlots(count) {
  const [cols, rows] = LAYOUTS[count];
  const w = (960 - 30 * (cols - 1)) / cols;
  const h = (1500 - 30 * (rows - 1)) / rows;
  return Array.from({ length: count }, (_, i) => ({
    x: 60 + (i % cols) * (w + 30), y: 120 + Math.floor(i / cols) * (h + 30), w, h,
  }));
}

// Potong bagian tengah sumber agar pas dengan rasio kotak
export function cropToCanvas(source, sw, sh, slot, mirror) {
  const c = document.createElement('canvas');
  c.width = Math.round(slot.w); c.height = Math.round(slot.h);
  const scale = Math.max(c.width / sw, c.height / sh);
  const cw = c.width / scale, ch = c.height / scale;
  const ctx = c.getContext('2d');
  if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(source, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, c.width, c.height);
  return c;
}

// Frame sementara. Nanti diganti PNG transparan dari panitia.
export function compose(count, color, photos) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, W, H);
  getSlots(count).forEach((s, i) => {
    g.drawImage(photos[i], s.x, s.y, s.w, s.h);
    g.strokeStyle = '#A6824A'; g.lineWidth = 4; g.strokeRect(s.x, s.y, s.w, s.h);
  });
  g.textAlign = 'center';
  g.fillStyle = '#A6824A'; g.font = '56px serif'; g.fillText('✦', W / 2, 80);
  g.fillStyle = '#E6E2DA'; g.font = '600 96px Georgia, serif'; g.fillText('IMMANUEL', W / 2, 1735);
  g.font = 'italic 40px Georgia, serif'; g.fillText('Offline, But Never Disconnected', W / 2, 1800);
  g.font = '32px system-ui, sans-serif'; g.fillText('UK3 CHRISTMAS 2026', W / 2, 1865);
  return c;
}
