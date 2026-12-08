// Antrean kirim: jepretan disimpan di browser, lalu dikirim satu per satu di belakang layar.
// Dibuat di tingkat modul supaya tetap jalan saat peserta pindah halaman.
import { api, toBlob, makeCanvas, loadImage } from './client';
import { listShots, saveShot, removeShot } from './roll';

const UPLOAD_MAX = 200_000; // dijaga kecil: 250 orang x 15 foto harus muat di penyimpanan
const WAIT = [2000, 5000, 12000, 25000];

let shots = [], server = null, started = null, busy = false, retryAt = null, notice = '';
const listeners = new Set();
const emit = () => listeners.forEach(fn => fn({ shots, server, notice }));
export function subscribe(fn) { listeners.add(fn); fn({ shots, server, notice }); return () => listeners.delete(fn); }

const withUrl = s => ({ ...s, url: URL.createObjectURL(s.blob) });
const persist = ({ url, sending, ...s }) => saveShot(s);
function patch(id, data) {
  shots = shots.map(s => (s.takeId === id ? { ...s, ...data } : s)); emit();
  const s = shots.find(x => x.takeId === id);
  if (s) persist(s).catch(() => {});
}

export function startQueue() {
  return (started ??= listShots()
    .then(list => {
      const known = new Set(shots.map(s => s.takeId));
      shots = [...shots, ...list.filter(s => !known.has(s.takeId)).map(s => withUrl({ ...s, tries: 0 }))];
    })
    .then(reconcile)
    .catch(() => { notice = 'Browser ini tidak bisa menyimpan hasil jepretan. Jangan pakai mode privat.'; })
    .then(() => { window.addEventListener('online', () => retryAll()); emit(); pump(); }));
}

// Buang dari daftar lokal foto yang sudah terkirim tapi datanya sudah tidak ada di server (data direset)
async function reconcile() {
  const ids = shots.filter(s => s.sent).map(s => s.takeId);
  let sid = null; try { sid = localStorage.getItem('uk3-sid'); } catch {}
  if (!ids.length && !shots.length && !sid) return;
  try {
    const res = await api('/api/mine', { method: 'POST', json: { ids, sid } });
    try { if (res.sid) localStorage.setItem('uk3-sid', res.sid); else if (res.wipe) localStorage.removeItem('uk3-sid'); } catch {}
    const bye = new Set(res.wipe ? shots.map(s => s.takeId) : res.gone || []);
    if (!bye.size) return;
    shots.filter(s => bye.has(s.takeId)).forEach(s => { URL.revokeObjectURL(s.url); removeShot(s.takeId).catch(() => {}); });
    shots = shots.filter(s => !bye.has(s.takeId)); emit();
  } catch {} // tidak ada sinyal: biarkan saja, dicek lagi lain kali
}

export function addShot(blob, where, name) {
  const shot = withUrl({ takeId: crypto.randomUUID(), blob, at: Date.now(), auto: true, sent: false, where, name, tries: 0 });
  shots = [shot, ...shots]; notice = ''; emit();
  persist(shot).catch(() => { notice = 'Foto tidak bisa disimpan di browser. Jangan tutup halaman sampai terkirim.'; emit(); });
  pump();
}

export function retryAll(where) {
  shots = shots.map(s => (s.auto && !s.sent ? { ...s, error: '', tries: 0, where: s.where?.lat !== undefined || s.where?.code ? s.where : where || s.where } : s));
  clearTimeout(retryAt); retryAt = null; emit(); pump();
}

async function shrink(shot) {
  const img = await loadImage(shot.url);
  const k = Math.min(1, 900 / img.width);
  const full = makeCanvas(img.width * k, img.height * k); full.getContext('2d').drawImage(img, 0, 0, full.width, full.height);
  let q = 0.82, image = await toBlob(full, 'image/jpeg', q);
  while (image.size > UPLOAD_MAX && q > 0.45) { q -= 0.07; image = await toBlob(full, 'image/jpeg', q); }
  const small = makeCanvas(360, 640); small.getContext('2d').drawImage(img, 0, 0, 360, 640);
  return { image, thumb: await toBlob(small, 'image/jpeg', 0.65) };
}

async function pump() {
  if (busy || retryAt) return;
  // Yang paling lama dikirim lebih dulu. Foto dari versi lama (tanpa "auto") tidak pernah dikirim otomatis.
  const shot = [...shots].reverse().find(s => s.auto && !s.sent && !s.error);
  if (!shot) return;
  busy = true; patch(shot.takeId, { sending: true });
  try {
    const { image, thumb } = await shrink(shot);
    const form = new FormData();
    form.append('shotId', shot.takeId);
    if (shot.name) form.append('name', shot.name);
    for (const [k, v] of Object.entries(shot.where || {})) if (v !== undefined && v !== '') form.append(k, v);
    form.append('image', image, 'foto.jpg'); form.append('thumb', thumb, 'kecil.jpg');
    const res = await api('/api/photos', { method: 'POST', body: form });
    if (res.used !== undefined) server = { used: res.used, limit: res.limit, at: Date.now() };
    patch(shot.takeId, { sent: true, sending: false, error: '' });
  } catch (e) {
    if (e.status === 410) { // jatah benar-benar habis menurut server
      shots = shots.filter(s => s.takeId !== shot.takeId); URL.revokeObjectURL(shot.url);
      removeShot(shot.takeId).catch(() => {}); notice = e.message; emit();
    } else if ([400, 403, 507].includes(e.status) || shot.tries >= WAIT.length) {
      patch(shot.takeId, { sending: false, error: e.message });
    } else { // jaringan atau server sedang bermasalah: coba lagi sendiri
      patch(shot.takeId, { sending: false, tries: shot.tries + 1 });
      retryAt = setTimeout(() => { retryAt = null; pump(); }, WAIT[shot.tries]);
    }
  } finally { busy = false; pump(); }
}
