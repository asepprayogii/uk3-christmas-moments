'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, openCamera, toBlob, makeCanvas, loadImage, download } from '../../lib/client';
import { listShots, saveShot, removeShot } from '../../lib/roll';
import Countdown from '../../components/Countdown';
import Loading from '../../components/Loading';
import TimerToggle from '../../components/TimerToggle';
import FilterPicker from '../../components/FilterPicker';
import { cssFilter, applyFilter } from '../../lib/filters';

const FRESH_MS = 3 * 60 * 1000;
const UPLOAD_MAX = 200_000; // dijaga kecil: 250 orang x 15 foto harus muat di penyimpanan

function locate() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, at: Date.now() }), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  });
}
const withUrl = s => ({ ...s, url: URL.createObjectURL(s.blob) });

export default function Share() {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [facing, setFacing] = useState('environment');
  const [ready, setReady] = useState(false);
  const [timerOn, setTimerOn] = useState(false);
  const [filter, setFilter] = useState('asli');
  const filterRef = useRef('asli'); // dibaca saat hitung mundur selesai
  const [n, setN] = useState(0);
  const [saving, setSaving] = useState(null); // pratinjau kecil selagi menunggu tiket
  const [flash, setFlash] = useState(0);
  const [shots, setShots] = useState([]);
  const [sheet, setSheet] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [code, setCode] = useState('');
  const video = useRef(null), pos = useRef(null), timer = useRef(null), lock = useRef(false);

  const load = useCallback(() => api('/api/status').then(setInfo).catch(e => setError(e.message)), []);
  useEffect(() => {
    load();
    listShots().then(list => setShots(list.map(withUrl))).catch(() => setError('Browser ini tidak bisa menyimpan hasil jepretan. Jangan pakai mode privat, dan segera Download fotomu.'));
  }, [load]);

  // Lokasi dicari sejak halaman dibuka, jadi saat menjepret tidak perlu menunggu GPS
  const needPlace = !!info?.ready && !info.free_location;
  useEffect(() => {
    if (!needPlace || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(p => (pos.current = { lat: p.coords.latitude, lng: p.coords.longitude, at: Date.now() }), () => {}, { enableHighAccuracy: true, maximumAge: 30000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [needPlace]);

  async function place(force) {
    if (!force && (!needPlace || code)) return {};
    if (!pos.current || Date.now() - pos.current.at > FRESH_MS) pos.current = (await locate()) || pos.current;
    return pos.current ? { lat: pos.current.lat, lng: pos.current.lng } : {};
  }

  const left = info?.ready ? Math.max(0, info.limit - info.used) : 0;
  const live = !!info?.ready && info.uploads_open && left > 0;

  useEffect(() => {
    if (!live) return;
    let stream, cancelled = false;
    setReady(false);
    openCamera(facing).then(s => {
      if (cancelled) return s.getTracks().forEach(t => t.stop());
      stream = s; video.current.srcObject = s;
    }).catch(() => !cancelled && setError('Kamera tidak bisa dibuka. Izinkan kamera dan buka lewat Chrome atau Safari.'));
    return () => { cancelled = true; clearInterval(timer.current); setN(0); stream?.getTracks().forEach(t => t.stop()); };
  }, [live, facing]);

  function press() {
    if (lock.current) return;
    setError('');
    if (!timerOn) return capture();
    lock.current = true;
    let c = 3; setN(c);
    timer.current = setInterval(() => { c -= 1; setN(c); if (c === 0) { clearInterval(timer.current); lock.current = false; capture(); } }, 1000);
  }
  useEffect(() => () => { lock.current = false; }, [live, facing]);

  // Frame diambil seketika. Foto baru disimpan setelah server memberi tiket (jatah tetap dihitung server).
  async function capture() {
    if (lock.current) return;
    lock.current = true;
    let preview;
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
      preview = URL.createObjectURL(blob); setSaving(preview);
      const take = async force => api('/api/takes', { method: 'POST', json: { ...(await place(force)), code } });
      let t;
      try { t = await take(false); }
      catch (e) { if (e.status !== 403 || needPlace && !code) throw e; t = await take(true); }
      const shot = { takeId: t.takeId, blob, at: Date.now(), sent: false };
      setShots(list => [withUrl(shot), ...list]);
      setInfo(i => ({ ...i, used: t.used, limit: t.limit }));
      saveShot(shot).catch(() => setError('Foto ini tidak bisa disimpan di browser. Segera Download sebelum halaman ditutup.'));
    } catch (e) {
      setError(`${e.message} Foto tidak disimpan.`);
      if (e.status === 409 || e.status === 403) load();
    } finally {
      lock.current = false; setSaving(null);
      if (preview) URL.revokeObjectURL(preview);
    }
  }

  const picked = shots.find(s => s.takeId === pickedId);
  const show = id => { setPickedId(id); setConsent(false); setError(''); };

  function markSent(shot) {
    setShots(list => list.map(s => (s.takeId === shot.takeId ? { ...s, sent: true } : s)));
    saveShot({ takeId: shot.takeId, blob: shot.blob, at: shot.at, sent: true }).catch(() => {});
  }

  async function send() {
    const shot = picked;
    setSending(true); setError('');
    try {
      const img = await loadImage(shot.url);
      const k = Math.min(1, 900 / img.width);
      const full = makeCanvas(img.width * k, img.height * k); full.getContext('2d').drawImage(img, 0, 0, full.width, full.height);
      let q = 0.82, image = await toBlob(full, 'image/jpeg', q);
      while (image.size > UPLOAD_MAX && q > 0.45) { q -= 0.07; image = await toBlob(full, 'image/jpeg', q); }
      const small = makeCanvas(360, 640); small.getContext('2d').drawImage(img, 0, 0, 360, 640);
      const where = await place(needPlace);
      const form = new FormData();
      form.append('takeId', shot.takeId); form.append('consent', 'yes'); form.append('code', code);
      if (where.lat !== undefined) { form.append('lat', where.lat); form.append('lng', where.lng); }
      form.append('image', image, 'foto.jpg'); form.append('thumb', await toBlob(small, 'image/jpeg', 0.65), 'kecil.jpg');
      await api('/api/photos', { method: 'POST', body: form });
      markSent(shot);
    } catch (e) {
      if (e.status === 409) markSent(shot);
      setError(e.message);
      if (e.status === 403) load();
    } finally { setSending(false); }
  }

  function drop() {
    if (!window.confirm('Hapus foto ini dari HP-mu? Jatahnya tidak kembali.')) return;
    const id = picked.takeId;
    URL.revokeObjectURL(picked.url);
    setShots(list => list.filter(s => s.takeId !== id)); setPickedId(null);
    removeShot(id).catch(() => {});
  }

  const codeBox = needPlace && (
    <details><summary style={{ minHeight: 44, paddingTop: 10 }}>Lokasi bermasalah? Masukkan kode panitia</summary>
      <input type="text" aria-label="Kode panitia" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="characters" /></details>);

  const latest = saving || shots[0]?.url;
  const stack = (
    <button type="button" className="stack" onClick={() => { setSheet(true); show(null); }} aria-label={`Lihat hasil jepretan, ${shots.length} foto`}>
      <span className="sheetpaper" /><span className="sheetpaper" />
      <span className="sheetpaper top">{latest && <img src={latest} alt="" />}</span>
      {saving ? <b className="badge">...</b> : <b className="badge">{shots.length}</b>}
    </button>);

  return (
    <div className="page">
      <Link href="/" className="back">&#8592; Beranda</Link>
      <h1>Share Your Moment</h1>
      {!info && !error && <Loading />}
      {info && !info.ready && <div className="notice">Fitur ini belum aktif karena database belum disambungkan.</div>}
      {error && !sheet && <div className="notice" role="alert">{error}</div>}
      {info?.ready && <>
        <p><b>Sisa {left} dari {info.limit} jepretan</b></p>
        <div className="meter" role="img" aria-label={`${info.used} dari ${info.limit} jepretan terpakai`}>
          {Array.from({ length: Math.min(info.limit, 30) }, (_, i) => <span key={i} className={i < info.used ? 'on' : ''} />)}
        </div>
      </>}

      {live ? <>
        <div className="viewfinder cam">
          <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} className={facing === 'user' ? 'mirror' : ''} style={{ filter: cssFilter(filter) }} />
          {flash > 0 && <div className="flash" key={flash} />}
          <Countdown n={n} />
          <TimerToggle on={timerOn} onChange={setTimerOn} disabled={n > 0} />
          <FilterPicker className="onview" value={filter} disabled={n > 0 || !!saving} onChange={id => { filterRef.current = id; setFilter(id); }} />
        </div>
        {codeBox}
        <div className="dock">
          <div className="camrow">
            {stack}
            <button type="button" className="shutter" disabled={!ready || n > 0 || !!saving} onClick={press} aria-label="Jepret, memakai 1 jatah"><span /></button>
            <button type="button" className="btn line" disabled={n > 0 || !!saving} onClick={() => { setReady(false); setFacing(facing === 'user' ? 'environment' : 'user'); }}>Balik</button>
          </div>
        </div>
      </> : info?.ready && <>
        <div className="state"><p className="hand">{!info.uploads_open ? 'Unggahan sedang ditutup panitia.' : `${info.limit} momen sudah terkumpul. Pilih yang terbaik untuk dibagikan.`}</p><Link href="/" className="btn paper">Lihat beranda</Link></div>
        <div className="dock"><div className="camrow">{stack}<button type="button" className="btn" onClick={() => { setSheet(true); show(null); }}>Lihat hasil jepretan</button></div></div>
      </>}

      {sheet && <div className="overlay" role="dialog" aria-modal="true" aria-label="Hasil jepretanmu">
        <div className="page">
          <button type="button" className="back btn line" disabled={sending} onClick={() => (picked ? show(null) : (setSheet(false), setError('')))}>&#8592; {picked ? 'Semua foto' : 'Tutup'}</button>
          {error && <div className="notice" role="alert">{error}</div>}
          {!picked ? <>
            <h2>Hasil jepretanmu</h2>
            <p>Tersimpan di browser ini. Yang belum dibagikan hanya kamu yang bisa lihat.</p>
            {!shots.length && <div className="state"><p className="hand">Belum ada jepretan.</p></div>}
            <div className="rollgrid">{shots.map((s, i) => <button type="button" key={s.takeId} onClick={() => show(s.takeId)} aria-label={`Foto ${shots.length - i}${s.sent ? ', sudah dibagikan' : ''}`}>
              <img src={s.url} alt="" />{s.sent && <span className="stamp">TERKIRIM</span>}</button>)}</div>
          </> : <>
            <img className="result" src={picked.url} alt="Foto pilihan" />
            {picked.sent ? <p className="hand">{info?.sealed ? 'Foto ini sudah terkirim. Akan tampil saat album dibuka.' : 'Foto ini sudah dibagikan ke beranda.'}</p> : <>
              <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
                <span>Boleh tampil publik dan masuk arsip panitia. Orang di foto sudah setuju.</span></label>
              {codeBox}</>}
            <div className="dock">
              {!picked.sent && <button type="button" className="btn" disabled={!consent || sending || !info?.uploads_open} onClick={send}>{sending ? 'Mengirim momenmu...' : 'Bagikan ke Beranda'}</button>}
              <div className="two"><button type="button" className="btn line" onClick={() => download(picked.blob, `UK3-Christmas-${picked.at}.jpg`)}>Download</button>
                {!picked.sent && <button type="button" className="btn line" disabled={sending} onClick={drop}>Hapus</button>}</div>
            </div>
          </>}
        </div>
      </div>}
    </div>
  );
}
