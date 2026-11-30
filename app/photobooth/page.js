'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, openCamera, toBlob, makeCanvas, loadImage, download, placement } from '../../lib/client';
import { BUILTIN_FRAMES } from '../../lib/builtin';
import Loading from '../../components/Loading';
import TimerToggle from '../../components/TimerToggle';
import FilterPicker from '../../components/FilterPicker';
import Icon from '../../components/Icon';
import FramePicker from '../../components/FramePicker';
import { confirmUI } from '../../lib/ui';
import { useRouter } from 'next/navigation';
import { cssFilter, applyFilter } from '../../lib/filters';

const W = 1080, H = 1920;
const fresh = src => ({ src, zoom: 1, ox: 0, oy: 0 });
const cache = new WeakMap(); // hasil filter per foto, foto asli tidak diubah
function filtered(src, id) {
  if (id === 'asli') return src;
  let byId = cache.get(src);
  if (!byId) cache.set(src, (byId = {}));
  if (!byId[id]) { const c = makeCanvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); byId[id] = applyFilter(c, id); }
  return byId[id];
}

export default function Photobooth() {
  const [info, setInfo] = useState(null);
  const [count, setCount] = useState(0);
  const [design, setDesign] = useState('');
  const [pool, setPool] = useState([]); // foto yang dibawa saat ganti frame
  const spare = useRef([]);
  const router = useRouter();
  const [frame, setFrame] = useState(null);
  const [overlay, setOverlay] = useState(null);
  const [items, setItems] = useState([]);
  const [active, setActive] = useState(0);
  const [cam, setCam] = useState(false);
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState('user');
  const [n, setN] = useState(0);
  const [timerOn, setTimerOn] = useState(false);
  const [filter, setFilter] = useState('asli');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const canvas = useRef(null), video = useRef(null), timer = useRef(null);
  const pointers = useRef(new Map());

  useEffect(() => { api('/api/status').then(setInfo).catch(() => setInfo({ booth_open: true, frames: BUILTIN_FRAMES, offline: true })); }, []);

  const draw = useCallback((guides = true) => {
    const c = canvas.current;
    if (!c || !frame) return;
    const g = c.getContext('2d');
    g.fillStyle = '#101111'; g.fillRect(0, 0, W, H);
    frame.slots.forEach((s, i) => {
      g.save(); g.beginPath(); g.rect(s.x, s.y, s.w, s.h); g.clip();
      const v = video.current;
      if (cam && i === active && v?.videoWidth) {
        const p = placement({ zoom: 1, ox: 0, oy: 0 }, v.videoWidth, v.videoHeight, s);
        if (facing === 'user') { g.translate(2 * s.x + s.w, 0); g.scale(-1, 1); }
        if ('filter' in g) g.filter = cssFilter(filter);
        g.drawImage(v, p.x, p.y, p.w, p.h);
      } else if (items[i]) {
        const { src } = items[i];
        const p = placement(items[i], src.width, src.height, s);
        g.drawImage(filtered(src, filter), p.x, p.y, p.w, p.h);
      } else {
        g.fillStyle = '#154230'; g.fillRect(s.x, s.y, s.w, s.h);
        g.fillStyle = '#E6E2DA'; g.font = '700 110px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(i + 1), s.x + s.w / 2, s.y + s.h / 2);
      }
      g.restore();
    });
    if (overlay) g.drawImage(overlay, 0, 0, W, H);
    if (guides) { const s = frame.slots[active]; g.strokeStyle = '#E6E2DA'; g.lineWidth = 7; g.setLineDash([22, 18]); g.strokeRect(s.x + 14, s.y + 14, s.w - 28, s.h - 28); g.setLineDash([]); }
    if (n > 0) { const s = frame.slots[active]; g.fillStyle = '#E6E2DA'; g.strokeStyle = '#101111'; g.lineWidth = 14; g.font = '900 300px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText(String(n), s.x + s.w / 2, s.y + s.h / 2); g.fillText(String(n), s.x + s.w / 2, s.y + s.h / 2); }
  }, [frame, overlay, items, active, cam, facing, n, filter]);

  useEffect(() => {
    if (result) return;
    if (!cam) return draw();
    let id; const loop = () => { draw(); id = requestAnimationFrame(loop); };
    loop(); return () => cancelAnimationFrame(id);
  }, [draw, cam, result]);

  useEffect(() => {
    if (!cam) return;
    let stream, cancelled = false;
    setReady(false); setError('');
    openCamera(facing).then(s => {
      if (cancelled) return s.getTracks().forEach(t => t.stop());
      stream = s; video.current.srcObject = s; video.current.play().catch(() => {});
    }).catch(() => { if (!cancelled) { setCam(false); setError('Kameranya belum bisa dibuka. Izinkan kamera, atau ambil dari galeri.'); } });
    return () => { cancelled = true; clearInterval(timer.current); setN(0); stream?.getTracks().forEach(t => t.stop()); };
  }, [cam, facing]);

  async function choose(f) {
    const next = Array.from({ length: f.slots.length }, (_, i) => (pool[i] ? fresh(pool[i]) : null));
    spare.current = pool.slice(f.slots.length); setPool([]);
    const empty = next.findIndex(x => !x);
    setError(''); setFrame(f); setOverlay(null); setItems(next); setActive(Math.max(0, empty));
    setReady(false); setCam(empty >= 0); // kamera langsung terbuka kalau masih ada kotak kosong
    try { setOverlay(await loadImage(f.url, true)); } catch { setError('Frame gagal dimuat. Kembali lalu pilih lagi.'); }
  }

  function put(src) {
    const next = [...items]; next[active] = fresh(src); setItems(next);
    const empty = next.findIndex(x => !x);
    if (empty >= 0) setActive(empty);
    else setCam(false); // semua kotak terisi
  }

  function snap() {
    const v = video.current;
    if (!v?.videoWidth) return setError('Kamera belum siap. Coba lagi.');
    const shot = makeCanvas(v.videoWidth, v.videoHeight), g = shot.getContext('2d');
    if (facing === 'user') { g.translate(shot.width, 0); g.scale(-1, 1); }
    g.drawImage(v, 0, 0);
    put(shot);
  }

  function shoot() {
    if (!timerOn) return snap();
    let c = 3; setN(c);
    timer.current = setInterval(() => {
      c -= 1; setN(c);
      if (c > 0) return;
      clearInterval(timer.current);
      snap();
    }, 1000);
  }

  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = makeCanvas(img.width * k, img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      put(c); setError('');
    } catch (err) { setError(err.message); }
    finally { URL.revokeObjectURL(url); }
  }

  function toPicker() {
    setPool([...items.filter(Boolean).map(it => it.src), ...spare.current]);
    spare.current = []; clearInterval(timer.current); setN(0); setCam(false); setError(''); setOverlay(null); setFrame(null); setItems([]);
    window.scrollTo(0, 0);
  }
  async function clearPool() {
    if (await confirmUI({ title: 'Mulai dari kosong?', text: `${pool.length} foto di photobooth ini akan dibuang.`, confirm: 'Buang foto', cancel: 'Simpan dulu', danger: true })) setPool([]);
  }
  async function leaveBooth(e) {
    if (!pool.length) return;
    e.preventDefault();
    if (await confirmUI({ title: 'Keluar dari photobooth?', text: 'Foto yang belum di-download akan hilang.', confirm: 'Keluar', cancel: 'Lanjut pose', danger: true })) router.push('/');
  }

  const adjust = (i, fn) => setItems(list => list.map((it, j) => {
    if (j !== i || !it) return it;
    const next = fn(it), p = placement(next, it.src.width, it.src.height, frame.slots[i]);
    return { ...next, ox: p.ox, oy: p.oy };
  }));

  const point = e => { const r = canvas.current.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  // Ketuk kotak terisi = atur posisinya, ketuk kotak kosong = potret
  function select(i) {
    if (n > 0) return;
    setActive(i);
    if (items[i]) setCam(false);
    else if (!cam) { setReady(false); setCam(true); }
  }
  function down(e) {
    const p = point(e);
    const hit = frame.slots.findIndex(s => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h);
    if (!pointers.current.size && hit >= 0 && (cam || !items[hit])) return select(hit);
    if (cam) return;
    if (!pointers.current.size) {
      const i = frame.slots.findIndex(s => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h);
      if (i < 0) return;
      setActive(i);
    }
    canvas.current.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, p);
  }
  function move(e) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const p = point(e), other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const ratio = Math.hypot(p.x - other.x, p.y - other.y) / (Math.hypot(prev.x - other.x, prev.y - other.y) || 1);
      adjust(active, it => ({ ...it, zoom: Math.max(1, Math.min(3, it.zoom * ratio)) }));
    } else adjust(active, it => ({ ...it, ox: it.ox + p.x - prev.x, oy: it.oy + p.y - prev.y }));
    pointers.current.set(e.pointerId, p);
  }
  const up = e => pointers.current.delete(e.pointerId);

  async function finish() {
    try {
      draw(false);
      const blob = await toBlob(canvas.current, 'image/jpeg', 0.92);
      setResult({ blob, url: URL.createObjectURL(blob) });
    } catch { setError('Gagal membuat hasil. Coba lagi.'); }
  }
  const fileName = () => `UK3-Christmas-2026-${Date.now()}.jpg`;
  async function share() {
    const file = new File([result.blob], fileName(), { type: 'image/jpeg' });
    if (!navigator.canShare?.({ files: [file] })) return download(result.blob, file.name);
    try { await navigator.share({ files: [file] }); } catch {}
  }
  function changeFrame() { URL.revokeObjectURL(result.url); setResult(null); toPicker(); }
  function again() { URL.revokeObjectURL(result.url); setResult(null); spare.current = []; setPool([]); setFrame(null); setItems([]); setOverlay(null); }

  if (!info) return <div className="page"><Loading /></div>;
  if (!info.booth_open) return <div className="page"><Link href="/" className="back">&#8592; Beranda</Link><div className="state"><h1>Photobooth lagi rehat</h1><p>Panitia menutupnya sebentar. Nikmati acaranya dulu, yuk!</p></div></div>;

  if (result) return <div className="page">
    <h1>Jadi, nih! &#127881;</h1>
    <img className="result" src={result.url} alt="Hasil foto dengan frame" />
    <p className="center">Cakep! Download sekarang, ya. Foto ini nggak disimpan di server.</p>
    <div className="dock"><button className="btn" onClick={() => download(result.blob, fileName())}>Download Photo</button>
      <div className="two"><button className="btn paper" onClick={share}>Bagikan file</button><button className="btn line" onClick={changeFrame}>Coba frame lain</button></div>
      <button className="textbtn" onClick={again}>Mulai foto baru</button></div>
  </div>;

  if (!frame) return <div className="page pickpage">
    <Link href="/" className="back" onClick={leaveBooth}>&#8592; Beranda</Link>
    <header>
      <h1>Pick Your Frame</h1>
      <p>Pilih gaya favoritmu, lalu pose paling kece! &#10024;</p>
    </header>
    {pool.length > 0 && <div className="carry"><p><b>{pool.length} fotomu aman.</b> Pilih frame, fotonya langsung ikut pindah.</p><button type="button" className="textbtn" onClick={clearPool}>Kosongkan</button></div>}
    <FramePicker frames={info.frames} count={count} design={design} onCount={setCount} onDesign={setDesign} onChoose={choose} />
  </div>;

  const filled = items.every(Boolean), current = items[active];
  const done = items.filter(Boolean).length;
  const gallery = (cls, label, children) => <label className={cls} aria-label={label}>{children}<input type="file" accept="image/*" onChange={pick} /></label>;
  return <div className="screen">
    <header className="topbar">
      <button type="button" className="iconbtn" aria-label="Ganti frame" onClick={toPicker}><Icon name="back" /></button>
      <p className="pill"><b>{done}</b> / {frame.slots.length} foto</p>
      <TimerToggle on={timerOn} onChange={setTimerOn} disabled={n > 0} />
    </header>

    <div className="stagebox">
      <canvas ref={canvas} className="stage" width={W} height={H} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Pratinjau frame. Ketuk kotak untuk memilih, geser untuk mengatur posisi." />
      {error ? <div className="toast" role="alert">{error}</div> : !overlay && <div className="toast soft" role="status">Lagi pasang frame...</div>}
    </div>
    <video ref={video} className="offscreen" autoPlay playsInline muted onLoadedData={() => setReady(true)} />

    <footer className="controls">
      {frame.slots.length > 1 && <div className="dots">{items.map((it, i) => <button type="button" key={i} aria-pressed={i === active} disabled={n > 0} aria-label={`Kotak ${i + 1}${it ? ', terisi' : ''}`} className={it ? 'on' : ''} onClick={() => select(i)}>{i + 1}</button>)}</div>}
      <FilterPicker value={filter} disabled={n > 0} onChange={setFilter} />
      {cam ? <div className="camrow">
        {gallery('iconbtn round', 'Pilih dari galeri', <Icon name="image" />)}
        <button type="button" className="shutter" disabled={!ready || n > 0} onClick={shoot} aria-label="Ambil foto"><span /></button>
        <button type="button" className="iconbtn round" aria-label="Balik kamera" disabled={n > 0} onClick={() => { setReady(false); setFacing(facing === 'user' ? 'environment' : 'user'); }}><Icon name="flip" /></button>
      </div> : <>
        {current && <input type="range" aria-label="Zoom foto terpilih" min="1" max="3" step="0.02" value={current.zoom} onChange={e => adjust(active, it => ({ ...it, zoom: Number(e.target.value) }))} />}
        <div className="two">
          <button type="button" className="btn line" onClick={() => { setReady(false); setCam(true); }}>{current ? 'Foto ulang' : 'Kamera'}</button>
          {gallery('btn line', undefined, 'Galeri')}
        </div>
        <button type="button" className="btn" disabled={!filled || !overlay} onClick={finish}>{filled ? 'Create My Photo' : `Tinggal ${frame.slots.length - done} pose lagi`}</button>
      </>}
      {!cam && current && <p className="hint">Geser buat atur posisi, cubit buat zoom.</p>}
      {cam && done > 0 && <p className="hint">Mau atur foto? Tinggal ketuk fotonya.</p>}
    </footer>
  </div>;
}
