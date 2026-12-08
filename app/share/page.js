'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, openCamera, toBlob, makeCanvas, download } from '../../lib/client';
import { startQueue, subscribe, addShot, retryAll } from '../../lib/queue';
import { cssFilter, applyFilter } from '../../lib/filters';
import Countdown from '../../components/Countdown';
import TimerToggle from '../../components/TimerToggle';
import FilterPicker from '../../components/FilterPicker';
import Icon from '../../components/Icon';
import PhotoViewer from '../../components/PhotoViewer';
import { toast } from '../../lib/ui';
import { cleanName, NAME_MAX } from '../../lib/names';

const CACHE = 'uk3-status';
const readCache = () => { try { return JSON.parse(sessionStorage.getItem(CACHE)); } catch { return null; } };

// Sisa kesempatan cekrek: angka lama jatuh, angka baru menimpa dari atas
function Counter({ value, busy }) {
  const prev = useRef(value);
  const [anim, setAnim] = useState(null);
  useEffect(() => {
    if (prev.current === value) return;
    setAnim(a => ({ from: prev.current, k: (a?.k || 0) + 1 })); prev.current = value;
    const t = setTimeout(() => setAnim(null), 600); return () => clearTimeout(t);
  }, [value]);
  return (
    <span className={`count${anim ? ' hit' : ''}${busy ? ' busy' : ''}${value === 0 ? ' zero' : ''}`} key={anim ? `b${anim.k}` : 'b'} aria-hidden="true">
      {anim && <i className="n out" key={`o${anim.k}`}>{anim.from}</i>}
      <i className={`n${anim ? ' in' : ''}`} key={`i${anim?.k || 0}`}>{value}</i>
    </span>
  );
}

export default function Share() {
  const [info, setInfo] = useState(null);
  const [queue, setQueue] = useState({ shots: [], server: null, notice: '' });
  const [error, setError] = useState('');
  const [facing, setFacing] = useState('environment');
  const [ready, setReady] = useState(false);
  const [timerOn, setTimerOn] = useState(false);
  const [filter, setFilter] = useState('asli');
  const [n, setN] = useState(0);
  const [working, setWorking] = useState(false);
  const [flash, setFlash] = useState(0);
  const [place, setPlace] = useState({ state: 'wait', message: '' });
  const [code, setCode] = useState('');
  const [editName, setEditName] = useState(false);
  const [draft, setDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const video = useRef(null), timer = useRef(null), lock = useRef(false);
  const pos = useRef(null), usedCode = useRef(''), checking = useRef(false), checkedAt = useRef(0), filterRef = useRef('asli');

  const load = useCallback(() => api('/api/status').then(d => {
    setInfo(d); try { sessionStorage.setItem(CACHE, JSON.stringify(d)); } catch {}
  }).catch(e => setError(e.message)), []);
  useEffect(() => {
    setInfo(readCache()); load(); startQueue();
    try { setDraft(localStorage.getItem('uk3-name') || ''); } catch {}
    return subscribe(setQueue);
  }, [load]);

  async function saveName(e) {
    e.preventDefault(); setError('');
    const clean = cleanName(draft);
    if (!clean) return setError('Isi nama 2 sampai 20 karakter.');
    setSavingName(true);
    try {
      const res = await api('/api/name', { method: 'POST', json: { name: clean } });
      try { localStorage.setItem('uk3-name', res.name); } catch {}
      setInfo(i => { const next = { ...i, name: res.name }; try { sessionStorage.setItem(CACHE, JSON.stringify(next)); } catch {} return next; });
      setEditName(false);
    } catch (err) { setError(err.message); }
    finally { setSavingName(false); }
  }

  // Server menolak foto (misalnya pengaturan diubah panitia): ambil pengaturan terbaru
  const failures = queue.shots.filter(s => s.error).length;
  useEffect(() => { if (failures) load(); }, [failures, load]);

  const needPlace = !!info?.ready && !info.free_location;
  const check = useCallback(async (typed) => {
    if (checking.current) return;
    checking.current = true; checkedAt.current = Date.now();
    const c = typed ?? usedCode.current;
    try {
      await api('/api/check', { method: 'POST', json: { ...pos.current, code: c } });
      usedCode.current = c; setPlace({ state: 'ok', message: '' });
    } catch (e) {
      // Kalau hanya jaringan yang bermasalah, kamera tetap bisa dipakai. Server memeriksa lagi saat foto diterima.
      setPlace(e.status === 403 ? { state: 'out', message: e.message } : { state: 'ok', message: '' });
    } finally { checking.current = false; }
  }, []);

  // Lokasi dicek sejak halaman dibuka, bukan saat menjepret
  useEffect(() => {
    if (!info?.ready) return;
    if (!needPlace) { check(); return; }
    setPlace({ state: 'wait', message: '' });
    const denied = message => setPlace(p => (p.state === 'ok' ? p : { state: 'out', message }));
    if (!navigator.geolocation) { denied('Browser ini tidak mendukung lokasi.'); return; }
    const id = navigator.geolocation.watchPosition(p => {
      const first = !pos.current;
      pos.current = { lat: p.coords.latitude, lng: p.coords.longitude };
      if (first || Date.now() - checkedAt.current > 20000) check();
    }, () => denied('Izinkan lokasi dulu, biar bisa cekrek.'), { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [info?.ready, needPlace, check]);

  const limit = info?.limit ?? 0;
  const used = Math.max(info?.used ?? 0, queue.server?.used ?? 0);
  const pending = queue.shots.filter(s => s.auto && !s.sent).length;
  const left = info?.ready ? Math.max(0, limit - used - pending) : null;
  const closed = !!info && (!info.ready || !info.uploads_open);
  const name = info?.name || '';
  const askName = !!info?.ready && !closed && left !== 0 && (!name || editName);
  const camOn = !!name && !closed && !askName && left !== 0;
  const canRename = used === 0 && pending === 0;

  // Kamera dibuka bersamaan dengan memuat pengaturan, supaya tidak menunggu
  useEffect(() => {
    if (!camOn) return;
    let stream, cancelled = false;
    setReady(false);
    openCamera(facing).then(s => {
      if (cancelled) return s.getTracks().forEach(t => t.stop());
      stream = s; if (video.current) video.current.srcObject = s;
    }).catch(() => !cancelled && setError('Kameranya belum bisa dibuka. Izinkan kamera, dan buka lewat Chrome atau Safari.'));
    return () => { cancelled = true; clearInterval(timer.current); lock.current = false; setN(0); stream?.getTracks().forEach(t => t.stop()); };
  }, [camOn, facing]);

  const canShoot = camOn && ready && !!info?.ready && place.state === 'ok' && !working && n === 0;

  function press() {
    if (lock.current || !canShoot) return;
    setError('');
    if (!timerOn) return capture();
    lock.current = true;
    let c = 3; setN(c);
    timer.current = setInterval(() => { c -= 1; setN(c); if (c === 0) { clearInterval(timer.current); lock.current = false; capture(); } }, 1000);
  }

  // Jepret lalu serahkan ke antrean. Tidak menunggu server sama sekali.
  async function capture() {
    if (lock.current) return;
    lock.current = true; setWorking(true);
    try {
      const v = video.current;
      if (!v?.videoWidth) throw new Error('Kamera belum siap. Coba lagi.');
      const cw = Math.min(v.videoWidth, v.videoHeight * 9 / 16), ch = cw * 16 / 9;
      const out = makeCanvas(Math.min(1080, cw), Math.min(1080, cw) * 16 / 9);
      const g = out.getContext('2d');
      if (facing === 'user') { g.translate(out.width, 0); g.scale(-1, 1); }
      g.drawImage(v, (v.videoWidth - cw) / 2, (v.videoHeight - ch) / 2, cw, ch, 0, 0, out.width, out.height);
      setFlash(x => x + 1);
      if (filterRef.current !== 'asli') { await new Promise(r => requestAnimationFrame(() => setTimeout(r))); applyFilter(out, filterRef.current); }
      const blob = await toBlob(out, 'image/jpeg', 0.9);
      addShot(blob, needPlace ? { ...pos.current, code: usedCode.current } : {}, name);
      const rest = left - 1;
      if (rest === 5) toast('Tinggal 5 cekrek! Simpan buat momen paling seru.');
      if (rest === 1) toast('Satu cekrek terakhir. Bikin yang paling berkesan!');
      if (rest === 0) toast(`Jatahmu habis. Makasih sudah abadikan momennya, ${name}!`, 'good');
    } catch (e) { setError(e.message); }
    finally { lock.current = false; setWorking(false); }
  }

  const { shots, notice } = queue;
  const sending = shots.filter(s => s.auto && !s.sent && !s.error).length;
  const resend = () => retryAll(needPlace ? { ...pos.current, code: usedCode.current } : {});
  const message = error || notice;
  const closeViewer = useCallback(() => setPickedId(null), []);
  const stateOf = s => (s.sent ? 'Terkirim \u2713' : !s.auto ? 'Tidak dikirim' : s.error ? 'Gagal' : 'Mengirim...');
  const status = failures ? `${failures} foto nyangkut. Ketuk tumpukannya, ya.` : sending ? `Lagi nerbangin ${sending} foto...` : info?.sealed ? 'Cekrek! Disimpan dulu sampai album dibuka.' : 'Tiap cekrek langsung nongol di beranda \u2728';

  if (askName) return (
    <div className="page welcome">
      <form onSubmit={saveName}>
        <div className="wtop">
          <Link href="/" className="iconbtn" aria-label="Kembali ke beranda"><Icon name="back" /></Link>
          <span />
        </div>
        <div className="whero">
          <span className="logopill"><img src="/logo-uk3.png" alt="Logo UKM Kristen Universitas Trunojoyo Madura" /></span>
          <p className="kicker">UK3 Christmas Celebration</p>
          <h1>Capture momen terbaikmu!</h1>
          <p className="quota2"><b>{limit}x</b> kesempatan cekrek. Pilih yang paling bikin senyum!</p>
        </div>
        <div className="paper">
          <label htmlFor="nick">Biasa dipanggil siapa?</label>
          <input id="nick" type="text" value={draft} maxLength={NAME_MAX} placeholder="contoh: Yohanes" autoComplete="nickname" onChange={e => setDraft(e.target.value)} />
          <p className="small">Namamu nempel di pojok foto dan terkunci setelah cekrek pertama.</p>
        </div>
        <ol className="steps">
          <li><i>1</i><p><b>Izinkan kamera</b><span>{info.free_location ? 'Browser bakal minta izin, pilih Izinkan ya.' : 'Browser bakal minta izin kamera dan lokasi, pilih Izinkan ya.'}</span></p></li>
          <li><i>2</i><p><b>Cekrek sepuasnya</b><span>Pilih filter dan timer kalau mau.</span></p></li>
          <li><i>3</i><p><b>Foto langsung terbang</b><span>{info.sealed ? 'Masuk ke album, tampil saat dibuka.' : 'Muncul di beranda, semua orang bisa lihat.'}</span></p></li>
        </ol>
        {error && <div className="notice" role="alert">{error}</div>}
        <div className="wfoot"><button className="btn" disabled={savingName}>{savingName ? 'Sebentar...' : 'Start Capturing'}</button></div>
      </form>
    </div>
  );

  return (
    <div className="screen">
      <header className="topbar">
        <Link href="/" className="iconbtn" aria-label="Kembali ke beranda"><Icon name="back" /></Link>
        <p className="pill">Share Your Moment</p>
        <TimerToggle on={timerOn} onChange={setTimerOn} disabled={n > 0} />
      </header>

      <div className="stagebox">
        <div className="frame916">
          {camOn ? <>
            <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} className={facing === 'user' ? 'mirror' : ''} style={{ filter: cssFilter(filter) }} />
            {flash > 0 && <div className="flash" key={flash} />}
            <Countdown n={n} />
            {needPlace && place.state !== 'ok' && <div className="gate">
              {place.state === 'wait' ? <p>Lagi cari lokasimu...</p> : <>
                <p role="alert">{place.message}</p>
                <button type="button" className="btn paper" onClick={() => check()}>Cek lagi</button>
                <form onSubmit={e => { e.preventDefault(); if (code.trim()) check(code.trim()); }}>
                  <input type="text" aria-label="Kode panitia" placeholder="Kode panitia" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="characters" />
                  <button className="btn">Pakai</button></form></>}
            </div>}
          </> : !info ? <div className="gate solid"><p>Siap-siap pose...</p></div> : <div className="gate solid">
            <p>{!info?.ready ? 'Fitur ini belum aktif.' : !info.uploads_open ? 'Sesi cekrek lagi ditutup panitia.' : `Jatah ${limit}x cekrekmu sudah habis. Makasih sudah abadikan momennya!`}</p>
            <Link href="/" className="btn paper">Lihat beranda</Link>
          </div>}
          {message && <div className="toast" role="alert">{message}</div>}
        </div>
      </div>

      <footer className="controls">
        <FilterPicker value={filter} disabled={!camOn || n > 0} onChange={id => { filterRef.current = id; setFilter(id); }} />
        <div className="camrow">
          <button type="button" className="stack" onClick={() => { setSheet(true); setPickedId(null); }} aria-label={`Lihat hasil jepretan, ${shots.length} foto${left === null ? '' : `, sisa ${left} kesempatan`}`}>
            <span className={`behind${shots.length > 1 ? '' : ' ghost'}`} />
            <span className={`top${shots[0] ? '' : ' empty'}`}>{shots[0] ? <img src={shots[0].url} alt="" /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>}</span>
            {left !== null && <Counter value={left} busy={!!sending} />}
            {failures > 0 && <b className="badge bad">!</b>}
          </button>
          <button type="button" className="shutter" disabled={!canShoot} onClick={press} aria-label="Jepret, memakai 1 jatah"><span /></button>
          <button type="button" className="iconbtn round" aria-label="Balik kamera" disabled={!camOn || n > 0 || working} onClick={() => { setReady(false); setFacing(facing === 'user' ? 'environment' : 'user'); }}><Icon name="flip" /></button>
        </div>
        <p className="hint" role="status">{status}</p>
        {name && <p className="who-line">Sebagai <b>{name}</b>{canRename && <button type="button" className="textbtn" onClick={() => { setDraft(name); setEditName(true); }}>Ganti</button>}</p>}
      </footer>

      {sheet && <div className="overlay" role="dialog" aria-modal="true" aria-label="Hasil jepretanmu">
        <div className="page">
          <header className="topbar flush">
            <button type="button" className="iconbtn" aria-label="Tutup" onClick={() => setSheet(false)}><Icon name="back" /></button>
            <h2>Your Moments</h2><span />
          </header>
          {!shots.length && <div className="state"><p>Masih kosong. Cekrek pertamamu ditunggu!</p></div>}
          {failures > 0 && <button type="button" className="btn" onClick={resend}>Kirim ulang yang gagal</button>}
          <div className="rollgrid">{shots.map((s, i) => {
            const tag = s.sent ? '' : !s.auto ? 'Tidak dikirim' : s.error ? 'Gagal' : 'Mengirim';
            return <button type="button" key={s.takeId} onClick={() => setPickedId(s.takeId)} aria-label={`Foto ${shots.length - i}, ${tag || 'terkirim'}`}>
              <img src={s.url} alt="" />{tag && <span className={`tag${s.error ? ' bad' : ''}`}>{tag}</span>}</button>;
          })}</div>
        </div>
      </div>}
      {sheet && pickedId && shots.length > 0 && <PhotoViewer title="Your Moments" startKey={pickedId} onClose={closeViewer}
        items={shots.map((s, i) => ({ key: s.takeId, src: s.url, alt: `Fotomu nomor ${shots.length - i}`, author: s.name, time: new Date(s.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), shot: s }))}
        corner={({ shot }) => <span className={`shotstate${shot.error ? ' bad' : ''}`}>{stateOf(shot)}</span>}
        footer={({ shot }) => <>
          {(shot.error || (shot.sent && info?.sealed)) && <p className="center small" role="status">{shot.error || 'Tampil di beranda saat album dibuka.'}</p>}
          <div className={shot.error ? 'two' : 'one'}>
            {shot.error && <button type="button" className="btn" onClick={resend}>Kirim ulang</button>}
            <button type="button" className="btn paper" onClick={() => download(shot.blob, `UK3-Christmas-${shot.at}.jpg`)}>Download</button>
          </div>
        </>} />}
    </div>
  );
}
