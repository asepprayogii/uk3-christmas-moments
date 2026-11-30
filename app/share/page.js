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

const CACHE = 'uk3-status';
const readCache = () => { try { return JSON.parse(sessionStorage.getItem(CACHE)); } catch { return null; } };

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
  const [sheet, setSheet] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const video = useRef(null), timer = useRef(null), lock = useRef(false);
  const pos = useRef(null), usedCode = useRef(''), checking = useRef(false), checkedAt = useRef(0), filterRef = useRef('asli');

  const load = useCallback(() => api('/api/status').then(d => {
    setInfo(d); try { sessionStorage.setItem(CACHE, JSON.stringify(d)); } catch {}
  }).catch(e => setError(e.message)), []);
  useEffect(() => { setInfo(readCache()); load(); startQueue(); return subscribe(setQueue); }, [load]);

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
    }, () => denied('Izinkan lokasi untuk memotret.'), { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [info?.ready, needPlace, check]);

  const limit = info?.limit ?? 0;
  const used = Math.max(info?.used ?? 0, queue.server?.used ?? 0);
  const pending = queue.shots.filter(s => s.auto && !s.sent).length;
  const left = info?.ready ? Math.max(0, limit - used - pending) : null;
  const closed = !!info && (!info.ready || !info.uploads_open);
  const camOn = !closed && left !== 0;

  // Kamera dibuka bersamaan dengan memuat pengaturan, supaya tidak menunggu
  useEffect(() => {
    if (!camOn) return;
    let stream, cancelled = false;
    setReady(false);
    openCamera(facing).then(s => {
      if (cancelled) return s.getTracks().forEach(t => t.stop());
      stream = s; if (video.current) video.current.srcObject = s;
    }).catch(() => !cancelled && setError('Kamera tidak bisa dibuka. Izinkan kamera dan buka lewat Chrome atau Safari.'));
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
      addShot(blob, needPlace ? { ...pos.current, code: usedCode.current } : {});
    } catch (e) { setError(e.message); }
    finally { lock.current = false; setWorking(false); }
  }

  const { shots, notice } = queue;
  const picked = shots.find(s => s.takeId === pickedId);
  const sending = shots.filter(s => s.auto && !s.sent && !s.error).length;
  const resend = () => retryAll(needPlace ? { ...pos.current, code: usedCode.current } : {});
  const message = error || notice;
  const status = failures ? `${failures} foto gagal terkirim. Ketuk tumpukan.` : sending ? `Mengirim ${sending} foto...` : info?.sealed ? 'Jepretan masuk album, tampil saat dibuka.' : 'Setiap jepretan langsung tampil di beranda.';

  return (
    <div className="screen">
      <header className="topbar">
        <Link href="/" className="iconbtn" aria-label="Kembali ke beranda"><Icon name="back" /></Link>
        <p className="pill" aria-live="polite">{left === null ? 'Share Your Moment' : <><b>{left}</b> / {limit} tersisa</>}</p>
        <TimerToggle on={timerOn} onChange={setTimerOn} disabled={n > 0} />
      </header>

      <div className="stagebox">
        <div className="frame916">
          {camOn ? <>
            <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} className={facing === 'user' ? 'mirror' : ''} style={{ filter: cssFilter(filter) }} />
            {flash > 0 && <div className="flash" key={flash} />}
            <Countdown n={n} />
            {needPlace && place.state !== 'ok' && <div className="gate">
              {place.state === 'wait' ? <p>Mencari lokasi...</p> : <>
                <p role="alert">{place.message}</p>
                <button type="button" className="btn paper" onClick={() => check()}>Cek lagi</button>
                <form onSubmit={e => { e.preventDefault(); if (code.trim()) check(code.trim()); }}>
                  <input type="text" aria-label="Kode panitia" placeholder="Kode panitia" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="characters" />
                  <button className="btn">Pakai</button></form></>}
            </div>}
          </> : <div className="gate solid">
            <p>{!info?.ready ? 'Fitur ini belum aktif.' : !info.uploads_open ? 'Unggahan sedang ditutup panitia.' : `Jatah ${limit} jepretanmu sudah dipakai.`}</p>
            <Link href="/" className="btn paper">Lihat beranda</Link>
          </div>}
          {message && <div className="toast" role="alert">{message}</div>}
        </div>
      </div>

      <footer className="controls">
        <FilterPicker value={filter} disabled={!camOn || n > 0} onChange={id => { filterRef.current = id; setFilter(id); }} />
        <div className="camrow">
          <button type="button" className="stack" onClick={() => { setSheet(true); setPickedId(null); }} aria-label={`Lihat hasil jepretan, ${shots.length} foto`}>
            {shots.length > 1 && <span className="behind" />}
            <span className="top">{shots[0] && <img src={shots[0].url} alt="" />}</span>
            {shots.length > 0 && <b className={`badge${failures ? ' bad' : ''}${sending ? ' busy' : ''}`}>{failures ? '!' : shots.length}</b>}
          </button>
          <button type="button" className="shutter" disabled={!canShoot} onClick={press} aria-label="Jepret, memakai 1 jatah"><span /></button>
          <button type="button" className="iconbtn round" aria-label="Balik kamera" disabled={!camOn || n > 0 || working} onClick={() => { setReady(false); setFacing(facing === 'user' ? 'environment' : 'user'); }}><Icon name="flip" /></button>
        </div>
        <p className="hint" role="status">{status}</p>
      </footer>

      {sheet && <div className="overlay" role="dialog" aria-modal="true" aria-label="Hasil jepretanmu">
        <div className="page">
          <header className="topbar flush">
            <button type="button" className="iconbtn" aria-label={picked ? 'Semua foto' : 'Tutup'} onClick={() => (picked ? setPickedId(null) : setSheet(false))}><Icon name="back" /></button>
            <h2>{picked ? 'Foto' : 'Jepretanmu'}</h2><span />
          </header>
          {!picked ? <>
            {!shots.length && <div className="state"><p>Belum ada jepretan.</p></div>}
            {failures > 0 && <button type="button" className="btn" onClick={resend}>Kirim ulang yang gagal</button>}
            <div className="rollgrid">{shots.map((s, i) => {
              const tag = s.sent ? '' : !s.auto ? 'Tidak dikirim' : s.error ? 'Gagal' : 'Mengirim';
              return <button type="button" key={s.takeId} onClick={() => setPickedId(s.takeId)} aria-label={`Foto ${shots.length - i}, ${tag || 'terkirim'}`}>
                <img src={s.url} alt="" />{tag && <span className={`tag${s.error ? ' bad' : ''}`}>{tag}</span>}</button>;
            })}</div>
          </> : <>
            <img className="result" src={picked.url} alt="Foto pilihan" />
            <p className="center">{picked.sent ? (info?.sealed ? 'Terkirim. Tampil saat album dibuka.' : 'Terkirim.') : !picked.auto ? 'Foto ini tidak dikirim.' : picked.error || 'Sedang dikirim...'}</p>
            <div className="dock">
              {picked.error && <button type="button" className="btn" onClick={resend}>Kirim ulang</button>}
              <button type="button" className="btn paper" onClick={() => download(picked.blob, `UK3-Christmas-${picked.at}.jpg`)}>Download</button>
            </div>
          </>}
        </div>
      </div>}
    </div>
  );
}
