'use client';
import { useEffect, useRef, useState } from 'react';
import { LAYOUTS, THEMES, MAX_TAKES, getSlots, cropToCanvas, compose } from '../lib/frame';

const KEY = 'uk3-takes';
const readTakes = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };

export default function Photobooth() {
  const [step, setStep] = useState('home');
  const [count, setCount] = useState(1);
  const [theme, setTheme] = useState('Emerald');
  const [photos, setPhotos] = useState([]);
  const [active, setActive] = useState(0);
  const [facing, setFacing] = useState('user');
  const [timer, setTimer] = useState(0);
  const [ready, setReady] = useState(false);
  const [camError, setCamError] = useState('');
  const [result, setResult] = useState(null);
  const [takes, setTakes] = useState(0);
  const video = useRef(null);
  const tick = useRef(null);

  useEffect(() => setTakes(readTakes()), []);

  useEffect(() => {
    if (step !== 'camera') return;
    let stream, cancelled = false;
    setReady(false); setCamError('');
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach(t => t.stop());
        video.current.srcObject = stream;
      } catch {
        if (!cancelled) setCamError('Kamera tidak bisa dibuka. Izinkan akses kamera, buka di Chrome atau Safari, atau pilih foto dari galeri.');
      }
    })();
    return () => {
      cancelled = true; stream?.getTracks().forEach(t => t.stop());
      clearInterval(tick.current); setTimer(0);
    };
  }, [step, facing]);

  const slot = getSlots(count)[active];
  const filled = Array.from({ length: count }, (_, i) => photos[i]).every(Boolean);

  function start(n) { setCount(n); setPhotos([]); setActive(0); setStep('theme'); }

  function put(canvas) {
    const next = [...photos]; next[active] = canvas; setPhotos(next);
    const empty = Array.from({ length: count }, (_, i) => i).find(i => !next[i]);
    if (empty !== undefined) setActive(empty);
  }

  function shoot() {
    let n = 3; setTimer(n);
    tick.current = setInterval(() => {
      n -= 1; setTimer(n);
      if (n === 0) {
        clearInterval(tick.current);
        const v = video.current;
        put(cropToCanvas(v, v.videoWidth, v.videoHeight, slot, facing === 'user'));
      }
    }, 1000);
  }

  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      put(cropToCanvas(img, img.naturalWidth, img.naturalHeight, slot, false));
    } catch { alert('Foto ini tidak bisa dibuka. Coba format JPG atau PNG.'); }
    finally { URL.revokeObjectURL(url); }
  }

  // 1 take = 1 hasil jadi
  function finish() {
    const used = readTakes();
    if (used >= MAX_TAKES) return setTakes(used);
    compose(count, THEMES[theme], photos).toBlob(blob => {
      if (!blob) return alert('Gagal membuat foto. Coba lagi.');
      try { localStorage.setItem(KEY, String(used + 1)); } catch {}
      setTakes(used + 1);
      setResult({ blob, url: URL.createObjectURL(blob) });
      setStep('result');
    }, 'image/jpeg', 0.9);
  }

  function download() {
    const a = document.createElement('a');
    a.href = result.url; a.download = `UK3-Christmas-2026-${Date.now()}.jpg`; a.click();
  }

  async function share() {
    const file = new File([result.blob], 'UK3-Christmas-2026.jpg', { type: 'image/jpeg' });
    if (!navigator.canShare?.({ files: [file] })) return download();
    try { await navigator.share({ files: [file] }); } catch {}
  }

  function home() {
    if (result) URL.revokeObjectURL(result.url);
    setResult(null); setStep('home');
  }

  const left = Math.max(0, MAX_TAKES - takes);

  if (step === 'home') return <main>
    <h1>UK3 Christmas Moments</h1>
    <h2>✦ IMMANUEL ✦</h2>
    <p><em>Offline, But Never Disconnected</em></p>
    <p>Sisa jatah: <strong>{left} dari {MAX_TAKES}</strong>. Pilih momen terbaikmu, lalu nikmati acaranya.</p>
    <h2>Capture with Our Frame</h2>
    <div className="grid">{Object.keys(LAYOUTS).map(n =>
      <button key={n} disabled={left === 0} onClick={() => start(Number(n))}>{n} foto</button>)}</div>
  </main>;

  if (step === 'theme') return <main>
    <h2>Pilih frame</h2>
    <div className="grid">{Object.entries(THEMES).map(([name, color]) =>
      <button key={name} style={{ background: color, color: '#E6E2DA', height: 160 }} onClick={() => { setTheme(name); setStep('camera'); }}>{name}</button>)}</div>
    <button className="line" onClick={home}>Kembali</button>
  </main>;

  if (step === 'camera') return <main>
    <h2>Kotak {active + 1} dari {count}</h2>
    <div className="cam" style={{ aspectRatio: `${slot.w} / ${slot.h}`, maxWidth: `calc(52vh * ${slot.w / slot.h})` }}>
      <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} style={{ transform: facing === 'user' ? 'scaleX(-1)' : 'none' }} />
      {timer > 0 && <div className="count">{timer}</div>}
    </div>
    {camError && <p role="alert">{camError}</p>}
    <div className="slots">{Array.from({ length: count }, (_, i) =>
      <button key={i} aria-current={i === active} aria-label={`Kotak ${i + 1}`} disabled={timer > 0} onClick={() => setActive(i)}
        style={photos[i] ? { backgroundImage: `url(${photos[i].toDataURL('image/jpeg', 0.5)})` } : undefined}>{i + 1}</button>)}</div>
    <button disabled={!ready || !!camError || timer > 0} onClick={shoot}>{photos[active] ? 'Foto ulang kotak ini' : 'Ambil foto'}</button>
    <div className="grid">
      <button className="line" disabled={timer > 0} onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>Balik kamera</button>
      <label className="btn line">Pilih dari galeri<input type="file" accept="image/*" onChange={pick} disabled={timer > 0} /></label>
    </div>
    <button disabled={!filled || timer > 0} onClick={finish}>Buat hasil (pakai 1 jatah)</button>
    <button className="line" onClick={() => setStep('theme')}>Kembali</button>
  </main>;

  return <main>
    <h2>Your Moment</h2>
    <img className="result" src={result.url} alt="Hasil foto dengan frame" />
    <button onClick={download}>Download Photo</button>
    <button className="line" onClick={share}>Bagikan file</button>
    <p>Simpan fotomu dulu. Foto ini tidak disimpan di server.</p>
    <button className="line" onClick={home}>Selesai (sisa {left})</button>
  </main>;
}
