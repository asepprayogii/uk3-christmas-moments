'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, loadImage, makeCanvas, toBlob } from '../../lib/client';
import { detectSlots } from '../../lib/slots';
import Loading from '../../components/Loading';

const SWITCHES = [['free_location', 'Mode Bebas Lokasi'], ['uploads_open', 'Unggahan'], ['booth_open', 'Photobooth'], ['gallery_open', 'Galeri'], ['sealed', 'Segel album (buka serentak)']];
const toLocal = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const NUMBERS = [['radius_m', 'Radius (meter)'], ['take_limit', 'Jepretan per browser'], ['report_threshold', 'Sembunyikan setelah laporan'], ['max_storage_mb', 'Batas penyimpanan (MB)'], ['lat', 'Latitude gedung'], ['lng', 'Longitude gedung']];

export default function Admin() {
  const [auth, setAuth] = useState(null);
  const [tab, setTab] = useState('settings');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');

  const check = useCallback(() => api('/api/admin/settings').then(() => setAuth(true)).catch(e => { setAuth(false); if (e.status !== 401) setMsg(e.message); }), []);
  useEffect(() => { check(); }, [check]);

  async function login(e) {
    e.preventDefault(); setMsg('');
    try { await api('/api/admin/login', { method: 'POST', json: { password } }); setPassword(''); setAuth(true); }
    catch (err) { setMsg(err.message); }
  }
  async function logout() { await api('/api/admin/login', { method: 'DELETE' }); setAuth(false); }

  if (auth === null) return <div className="page"><Loading /></div>;
  if (!auth) return <form className="page" onSubmit={login}>
    <Link href="/" className="back">&#8592; Beranda</Link><h1>Ruang Panitia</h1>
    <label>Kata sandi admin<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></label>
    {msg && <div className="notice" role="alert">{msg}</div>}
    <button className="btn">Masuk</button></form>;

  return <div className="page admin" style={{ paddingBottom: 30 }}>
    <div className="row"><h1>Ruang Panitia</h1><button className="switch" onClick={logout}>Keluar</button></div>
    <div className="tabs">{[['settings', 'Pengaturan'], ['photos', 'Foto'], ['frames', 'Frame']].map(([k, t]) => <button key={k} className={`btn ${tab === k ? '' : 'line'}`} onClick={() => setTab(k)}>{t}</button>)}</div>
    {tab === 'settings' ? <Settings /> : tab === 'photos' ? <Photos /> : <Frames />}
  </div>;
}

function Settings() {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/api/admin/settings').then(setData).catch(e => setMsg(e.message)); }, []);
  if (!data) return msg ? <div className="notice">{msg}</div> : <Loading />;
  const s = data.settings, set = (k, v) => setData({ ...data, settings: { ...s, [k]: v } });
  async function save() {
    try { await api('/api/admin/settings', { method: 'PUT', json: s }); setMsg('Pengaturan tersimpan.'); } catch (e) { setMsg(e.message); }
  }
  function here() {
    navigator.geolocation.getCurrentPosition(p => { setData(d => ({ ...d, settings: { ...d.settings, lat: p.coords.latitude, lng: p.coords.longitude } })); setMsg(`Lokasi terisi (akurasi sekitar ${Math.round(p.coords.accuracy)} m). Tekan Simpan.`); },
      () => setMsg('Lokasi tidak bisa dibaca.'), { enableHighAccuracy: true });
  }
  return <>
    <p>Penyimpanan foto: <b>{(data.storage_bytes / 1048576).toFixed(1)} MB</b> dari {s.max_storage_mb} MB</p>
    <div>{SWITCHES.map(([k, t]) => <div className="row" key={k}><span>{t}</span><button role="switch" aria-checked={!!s[k]} aria-label={t} className="switch" onClick={() => set(k, !s[k])}>{s[k] ? 'AKTIF' : 'MATI'}</button></div>)}
      <label className="row"><span>Jadwal buka otomatis (boleh kosong)</span><input type="datetime-local" value={toLocal(s.reveal_at)} onChange={e => set('reveal_at', e.target.value ? new Date(e.target.value).toISOString() : null)} /></label>
      <p className="row">{!s.sealed ? 'Album: TERBUKA, foto langsung tampil.' : s.reveal_at && Date.parse(s.reveal_at) <= Date.now() ? 'Album: TERBUKA karena jadwalnya sudah lewat. Ganti atau kosongkan jadwal untuk menyegel.' : s.reveal_at ? 'Album: TERSEGEL sampai jadwal di atas.' : 'Album: TERSEGEL sampai segel dimatikan.'}</p>
      {NUMBERS.map(([k, t]) => <label className="row" key={k}><span>{t}</span><input type="number" step="any" value={s[k]} onChange={e => set(k, e.target.value)} /></label>)}</div>
    <button className="btn line" onClick={here}>Pakai lokasi saya sekarang</button>
    {msg && <div className="notice" role="status">{msg}</div>}
    <button className="btn" onClick={save}>Simpan pengaturan</button>
  </>;
}

function Photos() {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api(`/api/admin/photos?filter=${filter}&page=${page}`).then(setData).catch(e => setMsg(e.message)), [filter, page]);
  useEffect(() => { load(); }, [load]);
  async function act(id, action) {
    if (action === 'delete' && !window.confirm('Hapus permanen foto ini dari website?')) return;
    try { await api('/api/admin/photos', { method: 'POST', json: { id, action } }); await load(); } catch (e) { setMsg(e.message); }
  }
  return <>
    <div className="two">{[['all', 'Semua'], ['reported', 'Dilaporkan']].map(([k, t]) => <button key={k} className={`btn ${filter === k ? 'paper' : 'line'}`} onClick={() => { setFilter(k); setPage(0); }}>{t}</button>)}</div>
    {msg && <div className="notice">{msg}</div>}
    {!data ? <Loading /> : !data.photos.length ? <p>Belum ada foto di daftar ini.</p> : <div className="gridadmin">{data.photos.map(p => <figure key={p.id}>
      <a href={p.url} target="_blank" rel="noreferrer"><img src={p.thumb} alt="Foto peserta" loading="lazy" /></a>
      <span>{p.hidden ? 'Disembunyikan' : 'Tampil'} · {p.reports} laporan</span>
      <button className="btn line" onClick={() => act(p.id, p.hidden ? 'restore' : 'hide')}>{p.hidden ? 'Pulihkan' : 'Sembunyikan'}</button>
      {!p.hidden && p.reports > 0 && <button className="btn line" onClick={() => act(p.id, 'restore')}>Abaikan laporan</button>}
      <button className="btn danger" onClick={() => act(p.id, 'delete')}>Hapus</button></figure>)}</div>}
    <div className="two"><button className="btn line" disabled={!page} onClick={() => setPage(page - 1)}>Sebelumnya</button><button className="btn line" disabled={!data?.more} onClick={() => setPage(page + 1)}>Berikutnya</button></div>
  </>;
}

function Frames() {
  const [frames, setFrames] = useState(null);
  const [name, setName] = useState('');
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api('/api/admin/frames').then(d => setFrames(d.frames)).catch(e => setMsg(e.message)), []);
  useEffect(() => { load(); }, [load]);

  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setDraft(null); setMsg('');
    const url = URL.createObjectURL(file);
    try {
      if (file.type !== 'image/png') throw new Error('Frame harus berupa PNG.');
      const img = await loadImage(url);
      if (Math.abs(img.width / img.height - 9 / 16) > 0.01) throw new Error(`Rasio harus 9:16. File ini ${img.width}×${img.height}.`);
      const c = makeCanvas(1080, 1920), g = c.getContext('2d');
      g.drawImage(img, 0, 0, 1080, 1920);
      const slots = detectSlots(g.getImageData(0, 0, 1080, 1920).data, 1080, 1920);
      if (![1, 2, 3, 4, 6].includes(slots.length)) throw new Error(`Terbaca ${slots.length} kotak transparan (harus 1, 2, 3, 4, atau 6). Pastikan lubang fotonya benar-benar transparan, bukan gambar pola kotak-kotak, dan tidak tersambung ke tepi.`);
      const blob = await toBlob(c, 'image/png');
      if (blob.size > 8 * 1024 * 1024) throw new Error('File terlalu besar (maksimal 8 MB).');
      g.font = '900 120px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      slots.forEach((s, i) => { g.fillStyle = 'rgba(166,130,74,.85)'; g.fillRect(s.x, s.y, s.w, s.h); g.fillStyle = '#101111'; g.fillText(String(i + 1), s.x + s.w / 2, s.y + s.h / 2); });
      setDraft({ blob, slots, preview: c.toDataURL('image/png') });
    } catch (err) { setMsg(err.message); }
    finally { URL.revokeObjectURL(url); }
  }

  async function save() {
    setBusy(true); setMsg('');
    try {
      const { path, signedUrl } = await api('/api/admin/frames', { method: 'POST', json: { step: 'url' } });
      const res = await fetch(signedUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: draft.blob });
      if (!res.ok) throw new Error('Unggah frame gagal. Coba lagi.');
      await api('/api/admin/frames', { method: 'POST', json: { name, path, slots: draft.slots } });
      setDraft(null); setName(''); setMsg('Frame tersimpan dan sudah tampil di photobooth.'); await load();
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }
  async function change(method, json) {
    if (method === 'DELETE' && !window.confirm('Hapus frame ini?')) return;
    try { await api('/api/admin/frames', { method, json }); await load(); } catch (e) { setMsg(e.message); }
  }

  return <>
    <h2>Unggah frame baru</h2>
    <p>PNG 9:16. Kotak foto harus transparan. Jumlah kotak (1, 2, 3, 4, atau 6) dibaca otomatis.</p>
    <label>Nama frame<input type="text" maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label>
    <label className="btn line">Pilih file PNG<input type="file" accept="image/png" onChange={pick} /></label>
    {msg && <div className="notice" role="status">{msg}</div>}
    {draft && <><p><b>Terbaca {draft.slots.length} kotak.</b> Cek posisi dan urutannya.</p>
      <img src={draft.preview} alt="Pratinjau posisi kotak" style={{ width: 240, alignSelf: 'center' }} />
      <button className="btn" disabled={!name.trim() || busy} onClick={save}>{busy ? 'Mengunggah...' : 'Simpan frame'}</button></>}
    <h2>Frame yang diunggah</h2>
    <p>Frame bawaan "Immanuel Klasik" (4 foto) selalu tersedia.</p>
    {!frames ? <Loading /> : <div className="gridadmin">{frames.map(f => <figure key={f.id}>
      <img src={f.url} alt={f.name} /><span>{f.name} · {f.slots.length} foto</span>
      <button className="btn line" onClick={() => change('PATCH', { id: f.id, active: !f.active })}>{f.active ? 'Sembunyikan' : 'Tampilkan'}</button>
      <button className="btn danger" onClick={() => change('DELETE', { id: f.id })}>Hapus</button></figure>)}</div>}
  </>;
}
