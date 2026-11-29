'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, openCamera, toBlob, makeCanvas, loadImage, download } from '../../lib/client';
import Countdown from '../../components/Countdown';
import Loading from '../../components/Loading';

const KEY = 'uk3-pending';
const store = { get() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
  set(v) { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch {} } };

function locate() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  });
}

export default function Share() {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [facing, setFacing] = useState('environment');
  const [ready, setReady] = useState(false);
  const [n, setN] = useState(0);
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState(null); // { takeId, data }
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const video = useRef(null);
  const pos = useRef(null);
  const timer = useRef(null);

  const load = useCallback(() => api('/api/status').then(setInfo).catch(e => setError(e.message)), []);
  useEffect(() => { setShot(store.get()); load(); locate().then(p => (pos.current = p)); }, [load]);

  const left = info?.ready ? Math.max(0, info.limit - info.used) : 0;
  const live = !!info?.ready && info.uploads_open && left > 0 && !shot && !sent;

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

  function start() {
    setError('');
    let c = 3; setN(c);
    timer.current = setInterval(() => { c -= 1; setN(c); if (c === 0) { clearInterval(timer.current); capture(); } }, 1000);
  }

  // Gambar diambil dulu (kamera gagal = jatah aman), baru ditampilkan setelah server memberi tiket
  async function capture() {
    setBusy(true);
    try {
      const v = video.current;
      if (!v?.videoWidth) throw new Error('Kamera belum siap. Coba lagi.');
      const cw = Math.min(v.videoWidth, v.videoHeight * 9 / 16), ch = cw * 16 / 9;
      const out = makeCanvas(Math.min(1080, cw), Math.min(1080, cw) * 16 / 9);
      const g = out.getContext('2d');
      if (facing === 'user') { g.translate(out.width, 0); g.scale(-1, 1); }
      g.drawImage(v, (v.videoWidth - cw) / 2, (v.videoHeight - ch) / 2, cw, ch, 0, 0, out.width, out.height);
      const data = out.toDataURL('image/jpeg', 0.85);
      pos.current = (await locate()) || pos.current;
      const t = await api('/api/takes', { method: 'POST', json: { ...pos.current, code } });
      const next = { takeId: t.takeId, data };
      store.set(next); setShot(next); setConsent(false);
      setInfo(i => ({ ...i, used: t.used, limit: t.limit }));
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function send() {
    setBusy(true); setError('');
    try {
      const img = await loadImage(shot.data);
      const full = makeCanvas(img.width, img.height); full.getContext('2d').drawImage(img, 0, 0);
      let q = 0.82, image = await toBlob(full, 'image/jpeg', q);
      while (image.size > 350000 && q > 0.45) { q -= 0.09; image = await toBlob(full, 'image/jpeg', q); }
      const small = makeCanvas(360, 640); small.getContext('2d').drawImage(img, 0, 0, 360, 640);
      pos.current = (await locate()) || pos.current;
      const form = new FormData();
      form.append('takeId', shot.takeId); form.append('consent', 'yes'); form.append('code', code);
      if (pos.current) { form.append('lat', pos.current.lat); form.append('lng', pos.current.lng); }
      form.append('image', image, 'foto.jpg'); form.append('thumb', await toBlob(small, 'image/jpeg', 0.7), 'kecil.jpg');
      await api('/api/photos', { method: 'POST', body: form });
      store.set(null); setShot(null); setSent(true);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function save() { download(await (await fetch(shot.data)).blob(), `UK3-Christmas-${Date.now()}.jpg`); }
  function discard() {
    if (!window.confirm('Buang foto ini? Jatahnya tidak kembali.')) return;
    store.set(null); setShot(null); setError('');
  }

  const codeBox = info && !info.free_location && (
    <details><summary style={{ minHeight: 44, paddingTop: 10 }}>Lokasi bermasalah? Masukkan kode panitia</summary>
      <input type="text" aria-label="Kode panitia" value={code} onChange={e => setCode(e.target.value)} autoCapitalize="characters" /></details>);

  return (
    <div className="page">
      <Link href="/" className="back">&#8592; Beranda</Link>
      <h1>Share Your Moment</h1>
      {!info && !error && <Loading />}
      {info && !info.ready && <div className="notice">Fitur ini belum aktif karena database belum disambungkan.</div>}
      {error && <div className="notice" role="alert">{error}</div>}
      {info?.ready && <>
        <p><b>Sisa {left} jepretan</b></p>
        <div className="slots10" role="img" aria-label={`${info.used} dari ${info.limit} jepretan terpakai`}>
          {Array.from({ length: Math.min(info.limit, 10) }, (_, i) => <span key={i} className={i < info.used ? 'on' : ''}>{i + 1}</span>)}
        </div>
      </>}

      {shot ? <>
        <div className="viewfinder"><img src={shot.data} alt="Hasil jepretan" /></div>
        <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
          <span>Boleh tampil publik dan masuk arsip panitia. Orang di foto sudah setuju.</span></label>
        {codeBox}
        <div className="dock">
          <button className="btn" disabled={!consent || busy} onClick={send}>{busy ? 'Mengirim momenmu...' : 'Bagikan ke Beranda'}</button>
          <div className="two"><button className="btn line" onClick={save}>Download</button><button className="btn line" disabled={busy} onClick={discard}>Buang</button></div>
        </div>
      </> : sent ? <>
        <div className="state"><span className="stamp">TERKIRIM</span><p className="hand">Momenmu sudah tersambung ke beranda.</p></div>
        <div className="dock"><Link href="/" className="btn paper">Lihat beranda</Link>{left > 0 && <button className="btn" onClick={() => setSent(false)}>Jepret lagi</button>}</div>
      </> : live ? <>
        <div className="viewfinder">
          <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} className={facing === 'user' ? 'mirror' : ''} />
          <Countdown n={n} />
        </div>
        {codeBox}
        <div className="dock">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
            <button className="btn line" disabled={n > 0 || busy} onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>Balik</button>
            <button className="btn" disabled={!ready || n > 0 || busy} onClick={start}>{busy ? 'Sebentar...' : 'Jepret (1 jatah)'}</button>
          </div>
        </div>
      </> : info?.ready && <div className="state"><p className="hand">{!info.uploads_open ? 'Unggahan sedang ditutup panitia.' : `${info.limit} momen sudah terkumpul. Sekarang, nikmati kebersamaannya.`}</p><Link href="/" className="btn paper">Lihat beranda</Link></div>}
    </div>
  );
}
