'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, loadImage, makeCanvas, toBlob } from '../../lib/client';
import { detectSlots } from '../../lib/slots';
import { parseCoords } from '../../lib/coords';
import Loading from '../../components/Loading';
import { confirmUI, toast } from '../../lib/ui';
import LocationMap from '../../components/LocationMap';
import { BUILTIN_FRAMES } from '../../lib/builtin';

const BUILTIN_NAMES = [...new Set(BUILTIN_FRAMES.map(f => f.name))];

const SWITCHES = [
  ['uploads_open', 'Terima foto baru', 'Matikan untuk menutup kamera Share.'],
  ['booth_open', 'Photobooth', 'Capture with Our Frame.'],
  ['gallery_open', 'Galeri di beranda', 'Matikan untuk menyembunyikan semua foto.'],
  ['sealed', 'Segel album', 'Foto terkumpul dulu, lalu dibuka serentak.'],
];
const toLocal = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function Toggle({ label, hint, on, onChange }) {
  return <button type="button" role="switch" aria-checked={on} className="toggle" onClick={() => onChange(!on)}>
    <span>{label}<small>{hint}</small></span><i aria-hidden="true" /></button>;
}

export default function Admin() {
  const [auth, setAuth] = useState(null);
  const [tab, setTab] = useState('settings');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [reportedCount, setReportedCount] = useState(0);
  const dirty = useRef(false);

  const check = useCallback(() => api('/api/admin/settings').then(() => setAuth(true)).catch(e => { setAuth(false); if (e.status !== 401) setMsg(e.message); }), []);
  useEffect(() => { check(); }, [check]);
  useEffect(() => { if (auth) api('/api/admin/photos?filter=reported').then(d => setReportedCount(d.reportedCount)).catch(() => {}); }, [auth]);

  async function login(e) {
    e.preventDefault(); setMsg('');
    if (!password) return setMsg('Isi kata sandinya dulu.');
    try { await api('/api/admin/login', { method: 'POST', json: { password } }); setPassword(''); setAuth(true); }
    catch (err) { setMsg(err.message); }
  }
  const leave = async () => !dirty.current || confirmUI({ title: 'Belum disimpan, lho', text: 'Kalau pindah sekarang, perubahanmu hilang.', confirm: 'Buang perubahan', cancel: 'Tetap di sini', danger: true });
  async function logout() { if (!(await leave())) return; dirty.current = false; await api('/api/admin/login', { method: 'DELETE' }); setAuth(false); }
  async function go(next) { if (next === tab || !(await leave())) return; dirty.current = false; setTab(next); }

  if (auth === null) return <div className="page"><Loading /></div>;
  if (!auth) return <form className="page" onSubmit={login}>
    <Link href="/" className="back">&#8592; Beranda</Link><h1>Ruang Panitia</h1>
    <label>Kata sandi admin<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
    {msg && <div className="notice" role="alert">{msg}</div>}
    <button className="btn">Masuk</button></form>;

  return <div className="admin">
    <header className="adminhead"><img src="/logo-uk3.png" alt="Logo UK3" /><h1>Ruang Panitia</h1><button className="textbtn" onClick={logout}>Keluar</button></header>
    <nav className="seg">{[['settings', 'Pengaturan'], ['photos', 'Foto'], ['frames', 'Frame']].map(([k, t]) =>
      <button key={k} aria-pressed={tab === k} onClick={() => go(k)}>{t}{k === 'photos' && reportedCount > 0 && <span className="count-pill" title="Foto dilaporkan">{reportedCount}</span>}</button>)}</nav>
    {tab === 'settings' ? <Settings dirty={dirty} /> : tab === 'photos' ? <Photos onCount={setReportedCount} startReported={reportedCount > 0} /> : <Frames />}
  </div>;
}

function Settings({ dirty }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => api('/api/admin/settings').then(d => { setData(d); setForm(d.settings); }).catch(e => setMsg(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const patch = useCallback(values => { setForm(f => ({ ...f, ...values })); setChanged(true); setMsg(''); dirty.current = true; }, [dirty]);
  useEffect(() => {
    if (!changed) return;
    const warn = e => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  if (!form) return msg ? <div className="notice">{msg}</div> : <Loading />;
  const s = form;
  async function save() {
    setSaving(true);
    try { await api('/api/admin/settings', { method: 'PUT', json: s }); setChanged(false); dirty.current = false; setMsg('Pengaturan tersimpan.'); }
    catch (e) { setMsg(e.message); }
    finally { setSaving(false); }
  }
  const used = data.storage_bytes / 1048576;
  return <>
    <Place s={s} patch={patch} />
    <section className="panel">
      <h2>Acara</h2>
      {SWITCHES.map(([k, t, h]) => <Toggle key={k} label={t} hint={h} on={!!s[k]} onChange={v => patch({ [k]: v })} />)}
      {s.sealed && <>
        <label className="field"><span>Buka otomatis (boleh kosong)</span><input type="datetime-local" value={toLocal(s.reveal_at)} onChange={e => patch({ reveal_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>
        <p className="muted">{s.reveal_at && Date.parse(s.reveal_at) <= Date.now() ? 'Album TERBUKA karena jadwalnya sudah lewat.' : s.reveal_at ? 'Album tersegel sampai jadwal di atas.' : 'Album tersegel sampai segel dimatikan.'}</p>
      </>}
    </section>
    <section className="panel">
      <h2>Batas</h2>
      <label className="field"><span>Kesempatan foto per browser</span><input type="number" min="1" max="100" inputMode="numeric" value={s.take_limit} onChange={e => patch({ take_limit: e.target.value })} /></label>
      <div className="meterbar" aria-hidden="true"><span style={{ width: `${Math.min(100, used / (Number(s.max_storage_mb) || 1) * 100)}%` }} /></div>
      <p className="muted">Penyimpanan terpakai {used.toFixed(1)} MB dari {s.max_storage_mb} MB</p>
      <details><summary>Ubah batas penyimpanan</summary>
        <label className="field"><span>Batas (MB)</span><input type="number" min="50" inputMode="numeric" value={s.max_storage_mb} onChange={e => patch({ max_storage_mb: e.target.value })} /></label></details>
    </section>
    {(changed || msg) && <div className="savebar" role="status">
      <span>{msg || 'Ada perubahan belum disimpan.'}</span>
      {changed ? <button className="btn" disabled={saving} onClick={save}>{saving ? 'Menyimpan...' : 'Simpan'}</button> : <button className="textbtn" onClick={() => setMsg('')}>Tutup</button>}
    </div>}
  </>;
}

// Pencarian Nominatim: hanya saat tombol ditekan, jeda minimal 1 detik, hasil disimpan sementara
const found = new Map();
let lastSearch = 0;

function Place({ s, patch }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const lat = Number(s.lat), lng = Number(s.lng), radius = Number(s.radius_m);
  const round = n => Math.round(n * 1e7) / 1e7;
  const move = useCallback((a, b) => patch({ lat: round(a), lng: round(((b + 540) % 360) - 180) }), [patch]);

  async function search(e) {
    e.preventDefault(); setNote(''); setResults(null);
    const text = query.trim();
    const point = parseCoords(text);
    if (point) { move(point.lat, point.lng); return setNote('Titik dipindahkan ke koordinat itu.'); }
    if (/^https?:/i.test(text)) return setNote('Link pendek belum bisa dibaca. Buka link itu di browser, lalu salin alamat panjangnya atau angka koordinatnya.');
    if (!s.map_search) return setNote('Pencarian nama dimatikan. Tempel koordinat, atau ketuk titiknya di peta.');
    if (text.length < 3) return setNote('Ketik minimal 3 huruf.');
    const key = text.toLowerCase();
    if (found.has(key)) return setResults(found.get(key));
    setBusy(true);
    try {
      const wait = lastSearch + 1100 - Date.now();
      if (wait > 0) await new Promise(r => setTimeout(r, wait));
      lastSearch = Date.now();
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=id&accept-language=id&q=${encodeURIComponent(text)}`);
      if (!res.ok) throw new Error();
      const list = (await res.json()).map(r => ({ id: r.place_id, label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
      found.set(key, list); setResults(list);
    } catch { setNote('Pencarian sedang tidak bisa dipakai. Ketuk titiknya langsung di peta.'); }
    finally { setBusy(false); }
  }

  function here() {
    setNote('Mencari lokasimu...');
    if (!navigator.geolocation) return setNote('Browser ini tidak bisa membaca lokasi.');
    navigator.geolocation.getCurrentPosition(p => { move(p.coords.latitude, p.coords.longitude); setNote(`Titik dipindah ke lokasimu (akurasi sekitar ${Math.round(p.coords.accuracy)} m).`); },
      () => setNote('Lokasi tidak bisa dibaca. Izinkan akses lokasi, lalu coba lagi.'), { enableHighAccuracy: true, timeout: 15000 });
  }

  return <section className="panel">
    <h2>Lokasi acara</h2>
    <Toggle label="Mode Bebas Lokasi" hint={s.free_location ? 'Aktif: foto bisa diambil dari mana saja (untuk tes).' : 'Mati: foto hanya bisa diambil di dalam lingkaran.'} on={!!s.free_location} onChange={v => patch({ free_location: v })} />
    <form className="search" onSubmit={search}>
      <input type="text" value={query} onChange={e => setQuery(e.target.value)} placeholder="Nama tempat atau koordinat" aria-label="Cari nama tempat atau tempel koordinat" enterKeyHint="search" />
      <button className="btn" disabled={busy || !query.trim()}>{busy ? '...' : 'Cari'}</button>
    </form>
    {results && (results.length ? <><ul className="results">{results.map(r => <li key={r.id}><button type="button" onClick={() => { move(r.lat, r.lng); setResults(null); }}>{r.label}</button></li>)}</ul>
      <p className="muted">Hasil pencarian &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p></> : <p className="muted">Tidak ketemu. Coba nama yang lebih umum, lalu geser pin di peta.</p>)}
    <LocationMap lat={lat} lng={lng} radius={radius} onPick={move} />
    <p className="muted">Ketuk peta atau geser pin untuk memilih titik. Lingkaran menunjukkan area yang diizinkan.</p>
    <div className="radius">
      <div className="line1"><label htmlFor="radius">Radius</label><output>{radius || 0} m</output></div>
      <input id="radius" type="range" min="20" max={Math.max(1000, radius || 0)} step="10" value={radius || 20} onChange={e => patch({ radius_m: Number(e.target.value) })} />
    </div>
    <button type="button" className="btn line" onClick={here}>Pakai lokasi saya sekarang</button>
    {note && <p className="muted" role="status">{note}</p>}
    <details><summary>Lanjutan</summary>
      <p className="muted">Titik: {s.lat}, {s.lng}</p>
      <label className="field"><span>Radius persis (20 sampai 5000 m)</span><input type="number" min="20" max="5000" inputMode="numeric" value={s.radius_m} onChange={e => patch({ radius_m: e.target.value })} /></label>
      <Toggle label="Pencarian nama tempat" hint="Memakai layanan gratis OpenStreetMap." on={!!s.map_search} onChange={v => patch({ map_search: v })} />
    </details>
  </section>;
}

function Photos({ onCount, startReported }) {
  const [filter, setFilter] = useState(startReported ? 'reported' : 'all');
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api(`/api/admin/photos?filter=${filter}&page=${page}`).then(d => { setData(d); onCount(d.reportedCount); setMsg(''); }).catch(e => setMsg(e.message)), [filter, page, onCount]);
  useEffect(() => { load(); }, [load]);
  async function act(id, action) {
    if (action === 'delete') {
      const who = data.photos.find(p => p.id === id)?.author;
      if (!(await confirmUI({ title: 'Hapus foto ini?', text: `Foto ${who ? `dari ${who} ` : ''}hilang permanen. Jatah cekreknya tidak kembali.`, confirm: 'Hapus', danger: true }))) return;
    }
    try {
      await api('/api/admin/photos', { method: 'POST', json: { id, action } });
      toast({ hide: 'Foto disembunyikan.', restore: 'Beres. Foto tampil dan laporannya dibersihkan.', delete: 'Foto dihapus.' }[action], 'good');
      await load();
    } catch (e) { toast(e.message, 'bad'); }
  }
  const reasons = list => {
    const counts = {};
    list.forEach(r => { const k = r.reason || 'Tanpa alasan'; counts[k] = (counts[k] || 0) + 1; });
    return <ul className="why">{Object.entries(counts).map(([k, n]) => <li key={k}><b>{n}x</b> {k}</li>)}{list.filter(r => r.note).slice(0, 5).map((r, i) => <li key={i}>&ldquo;{r.note}&rdquo;</li>)}</ul>;
  };
  return <>
    <div className="seg">{[['all', 'Semua'], ['reported', 'Dilaporkan']].map(([k, t]) => <button key={k} aria-pressed={filter === k} onClick={() => { if (k === filter) return; setData(null); setFilter(k); setPage(0); }}>{t}</button>)}</div>
    <div className="field"><p className="muted">Laporan tidak menyembunyikan foto. Panitia yang memutuskan.</p><button className="textbtn" onClick={load}>Muat ulang</button></div>
    {msg && <div className="notice">{msg}</div>}
    {!data ? <Loading /> : !data.photos.length ? <p className="state">{filter === 'reported' ? 'Tidak ada laporan.' : 'Belum ada foto.'}</p> : <div className="gridadmin">{data.photos.map(p => <figure key={p.id} className={p.reports.length ? 'flagged' : ''}>
      <a className="photo" href={p.url} target="_blank" rel="noreferrer"><img src={p.thumb} alt={`Foto dari ${p.author || 'peserta'}`} loading="lazy" />{p.hidden && <span className="tag bad">Disembunyikan</span>}</a>
      <div className="who"><b>{p.author || 'Tanpa nama'}</b><span>{new Date(p.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span></div>
      {p.reports.length > 0 && reasons(p.reports)}
      <div className="acts">
        <button className="btn line" onClick={() => act(p.id, p.hidden ? 'restore' : 'hide')}>{p.hidden ? 'Tampilkan' : 'Sembunyikan'}</button>
        {!p.hidden && p.reports.length > 0 && <button className="btn line" onClick={() => act(p.id, 'restore')}>Abaikan laporan</button>}
        <button className="btn danger" onClick={() => act(p.id, 'delete')}>Hapus</button>
      </div></figure>)}</div>}
    {(page > 0 || data?.more) && <div className="pager"><button className="btn line" disabled={!page} onClick={() => setPage(page - 1)}>Sebelumnya</button><button className="btn line" disabled={!data?.more} onClick={() => setPage(page + 1)}>Berikutnya</button></div>}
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
      if (slots.overlap) throw new Error('Ada kotak foto yang terlalu berdekatan atau miring, sehingga fotonya bisa bocor ke kotak sebelah. Beri jarak lebih lebar atau tegakkan kotaknya.');
      if (![1, 2, 3, 4, 6].includes(slots.length)) throw new Error(`Terbaca ${slots.length} kotak transparan (harus 1, 2, 3, 4, atau 6). Pastikan lubang fotonya benar-benar transparan, bukan gambar pola kotak-kotak, dan tidak tersambung ke tepi.`);
      const blob = await toBlob(c, 'image/png');
      if (blob.size > 8 * 1024 * 1024) throw new Error('File terlalu besar (maksimal 8 MB).');
      const mini = makeCanvas(270, 480); mini.getContext('2d').drawImage(c, 0, 0, 270, 480);
      const small = await toBlob(mini, 'image/png');
      g.font = '900 120px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      slots.forEach((s, i) => { g.fillStyle = 'rgba(166,130,74,.85)'; g.fillRect(s.x, s.y, s.w, s.h); g.fillStyle = '#101111'; g.fillText(String(i + 1), s.x + s.w / 2, s.y + s.h / 2); });
      setDraft({ blob, small, slots, preview: c.toDataURL('image/png') });
    } catch (err) { setMsg(err.message); }
    finally { URL.revokeObjectURL(url); }
  }

  async function save() {
    setBusy(true); setMsg('');
    try {
      const { path, signedUrl, thumbSignedUrl } = await api('/api/admin/frames', { method: 'POST', json: { step: 'url' } });
      const put = (url, body) => fetch(url, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body });
      const sent = await Promise.all([put(signedUrl, draft.blob), put(thumbSignedUrl, draft.small)]);
      if (sent.some(res => !res.ok)) throw new Error('Unggah frame gagal. Coba lagi.');
      await api('/api/admin/frames', { method: 'POST', json: { name, path, slots: draft.slots } });
      setDraft(null); toast('Frame tersimpan dan sudah tampil di photobooth.', 'good'); await load(); // nama desain dipertahankan untuk unggahan berikutnya
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }
  async function change(method, json) {
    if (method === 'DELETE' && !(await confirmUI({ title: 'Hapus frame ini?', text: 'Peserta tidak bisa memilihnya lagi.', confirm: 'Hapus', danger: true }))) return;
    try { await api('/api/admin/frames', { method, json }); await load(); } catch (e) { setMsg(e.message); }
  }

  return <>
    <section className="panel">
      <h2>Unggah frame baru</h2>
      <p className="muted">PNG 9:16. Kotak foto harus transparan. Jumlah kotak (1, 2, 3, 4, atau 6) dibaca otomatis.</p>
      <label>Nama desain<input type="text" maxLength={40} list="designs" placeholder="mis. Salju Emas" value={name} onChange={e => setName(e.target.value)} /></label>
      <datalist id="designs">{[...new Set((frames || []).map(f => f.name))].map(d => <option key={d} value={d} />)}</datalist>
      <p className="muted">Pakai nama yang sama untuk 1, 2, 3, 4, dan 6 foto dari satu desain, supaya terkelompok di photobooth.</p>
      <label className="btn line">Pilih file PNG<input type="file" accept="image/png" onChange={pick} /></label>
      {msg && <div className="notice" role="status">{msg}</div>}
      {draft && <><p><b>Terbaca {draft.slots.length} kotak.</b> Cek posisi dan urutannya.</p>
        <img src={draft.preview} alt="Pratinjau posisi kotak" style={{ width: 220, alignSelf: 'center' }} />
        <button className="btn" disabled={!name.trim() || busy} onClick={save}>{busy ? 'Mengunggah...' : 'Simpan frame'}</button></>}
    </section>
    <section className="panel">
      <h2>Frame yang diunggah</h2>
      <p className="muted">{BUILTIN_NAMES.length} desain bawaan selalu tersedia dalam 1, 2, 3, 4, dan 6 foto: {BUILTIN_NAMES.join(', ')}.</p>
      {frames?.length > 0 && <ul className="sets">{[...new Set(frames.filter(f => f.active).map(f => f.name))].map(d => {
        const have = new Set(frames.filter(f => f.active && f.name === d).map(f => f.slots.length));
        BUILTIN_FRAMES.filter(f => f.name === d).forEach(f => have.add(f.slots.length));
        const missing = [1, 2, 3, 4, 6].filter(k => !have.has(k));
        return <li key={d}><b>{d}</b><span>{missing.length ? `belum ada: ${missing.join(', ')} foto` : 'lengkap \u2713'}</span></li>;
      })}</ul>}
      {!frames ? <Loading /> : <div className="gridadmin">{frames.map(f => <figure key={f.id}>
        <img src={f.thumb} alt={f.name} loading="lazy" onError={e => { if (e.currentTarget.src !== f.url) e.currentTarget.src = f.url; }} /><span>{f.name} · {f.slots.length} foto</span>
        <div className="acts"><button className="btn line" onClick={() => change('PATCH', { id: f.id, active: !f.active })}>{f.active ? 'Sembunyikan' : 'Tampilkan'}</button>
        <button className="btn danger" onClick={() => change('DELETE', { id: f.id })}>Hapus</button></div></figure>)}</div>}
    </section>
  </>;
}
