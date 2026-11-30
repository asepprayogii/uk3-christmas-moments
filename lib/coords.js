// Membaca "lat, lng" atau link panjang Google Maps, tanpa layanan pencarian
export function parseCoords(text) {
  const s = decodeURIComponent(String(text || '').trim().replace(/%(?![0-9a-f]{2})/gi, '%25'));
  const num = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const found = [`!3d${num}!4d${num}`, `[?&](?:q|query|ll)=${num},\\s*${num}`, `@${num},${num}`, `^\\(?\\s*${num}\\s*[,;]\\s*${num}\\s*\\)?$`]
    .map(p => s.match(new RegExp(p))).find(Boolean);
  if (!found) return null;
  const lat = Number(found[1]), lng = Number(found[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
