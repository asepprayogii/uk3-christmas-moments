// Cari kotak foto dari area transparan yang tidak menyentuh tepi gambar
export function detectSlots(rgba, W, H) {
  const seen = new Uint8Array(W * H), owner = new Uint8Array(W * H), stack = [], found = [];
  const clear = i => rgba[i * 4 + 3] < 30;
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || !clear(start)) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, area = 0, edge = false;
    const pixels = [];
    seen[start] = 1; stack.push(start);
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i - x) / W;
      pixels.push(i); area++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j >= 0 && j < W * H && !seen[j] && clear(j)) { seen[j] = 1; stack.push(j); }
      }
    }
    if (!edge && area > W * H * 0.02) {
      found.push({ x: x0 - 4, y: y0 - 4, w: x1 - x0 + 9, h: y1 - y0 + 9 });
      for (const i of pixels) owner[i] = found.length;
    }
  }
  // Foto digambar sebesar persegi pembungkus lubang. Kalau persegi itu mengenai lubang lain, fotonya bocor ke sana.
  let overlap = false;
  found.forEach((s, n) => {
    for (let y = Math.max(0, s.y); y < Math.min(H, s.y + s.h) && !overlap; y++)
      for (let x = Math.max(0, s.x); x < Math.min(W, s.x + s.w); x++) {
        const o = owner[y * W + x];
        if (o && o !== n + 1) { overlap = true; break; }
      }
  });
  // Urutkan per baris, lalu kiri ke kanan
  found.sort((a, b) => (Math.abs(a.y - b.y) > H * 0.06 ? a.y - b.y : a.x - b.x));
  found.overlap = overlap;
  return found;
}
