'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, openCamera, toBlob, makeCanvas, loadImage, download, placement } from '../../lib/client';
import { BUILTIN_FRAMES } from '../../lib/builtin';
import Loading from '../../components/Loading';
import TimerToggle from '../../components/TimerToggle';
import FilterPicker from '../../components/FilterPicker';
import Icon from '../../components/Icon';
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
  const [count, setCount] = useState(4);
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
    }).catch(() => { if (!cancelled) { setCam(false); setError('Kamera tidak bisa dibuka. Izinkan kamera, atau pilih foto dari galeri.'); } });
    return () => { cancelled = true; clearInterval(timer.current); setN(0); stream?.getTracks().forEach(t => t.stop()); };
  }, [cam, facing]);

  async function choose(f) {
    setError(''); setFrame(f); setOverlay(null); setItems(Array(f.slots.length).fill(null)); setActive(0);
    setReady(false); setCam(true); // kamera langsung terbuka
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

  const adjust = (i, fn) => setItems(list => list.map((it, j) => {
    if (j !== i || !it) return it;
    const next = fn(it), p = placement(next, it.src.width, it.src.height, frame.slots[i]);
    return { ...next, ox: p.ox, oy: p.oy };
  }));

  const point = e => { const r = canvas.current.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  function down(e) {
    const p = point(e);
    if (cam) {
      const i = frame.slots.findIndex(s => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h);
      if (i >= 0 && n === 0) setActive(i);
      return;
    }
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
  function again() { URL.revokeObjectURL(result.url); setResult(null); setFrame(null); setItems([]); }

  if (!info) return <div className="page"><Loading /></div>;
  if (!info.booth_open) return <div className="page"><Link href="/" className="back">&#8592; Beranda</Link><div className="state"><h1>Photobooth istirahat dulu</h1><p>Panitia sedang menutupnya. Yuk, nikmati acaranya.</p></div></div>;

  if (result) return <div className="page">
    <h1>Jadi, nih!</h1>
    <img className="result" src={result.url} alt="Hasil foto dengan frame" />
    <p className="center">Download dulu. Foto ini tidak disimpan di server.</p>
    <div className="dock"><button className="btn" onClick={() => download(result.blob, fileName())}>Download Photo</button>
      <div className="two"><button className="btn paper" onClick={share}>Bagikan file</button><button className="btn line" onClick={again}>Buat lagi</button></div></div>
  </div>;

  if (!frame) {
    const have = new Set(info.frames.map(f => f.slots.length));
    const chosen = have.has(count) ? count : [...have][0];
    return <div className="page">
      <Link href="/" className="back">&#8592; Beranda</Link>
      <h1>Mau berapa foto?</h1>
      <div className="layouts">{[1, 2, 3, 4, 6].map(k => <button key={k} disabled={!have.has(k)} aria-pressed={k === chosen} aria-label={`${k} foto`} onClick={() => setCount(k)}>{k}</button>)}</div>
      <h2>Pilih bingkainya</h2>
      <div className="framegrid">{info.frames.filter(f => f.slots.length === chosen).map(f =>
        <button key={f.id} onClick={() => choose(f)}><img src={f.url} alt="" />{f.name}</button>)}</div>
    </div>;
  }

  const filled = items.every(Boolean), current = items[active];
  const done = items.filter(Boolean).length;
  const gallery = (cls, label, children) => <label className={cls} aria-label={label}>{children}<input type="file" accept="image/*" onChange={pick} /></label>;
  return <div className="screen">
    <header className="topbar">
      <button type="button" className="iconbtn" aria-label="Ganti frame" onClick={() => { if (!done || window.confirm('Ganti frame? Foto yang sudah diisi akan hilang.')) { setCam(false); setFrame(null); } }}><Icon name="back" /></button>
      <p className="pill"><b>{done}</b> / {frame.slots.length} foto</p>
      <TimerToggle on={timerOn} onChange={setTimerOn} disabled={n > 0} />
    </header>

    <div className="stagebox">
      <canvas ref={canvas} className="stage" width={W} height={H} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Pratinjau frame. Ketuk kotak untuk memilih, geser untuk mengatur posisi." />
      {error && <div className="toast" role="alert">{error}</div>}
    </div>
    <video ref={video} className="offscreen" autoPlay playsInline muted onLoadedData={() => setReady(true)} />

    <footer className="controls">
      {frame.slots.length > 1 && <div className="dots">{items.map((it, i) => <button type="button" key={i} aria-pressed={i === active} disabled={n > 0} aria-label={`Kotak ${i + 1}${it ? ', terisi' : ''}`} className={it ? 'on' : ''} onClick={() => setActive(i)}>{i + 1}</button>)}</div>}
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
        <button type="button" className="btn" disabled={!filled || !overlay} onClick={finish}>{filled ? 'Buat hasil' : `Isi ${frame.slots.length - done} kotak lagi`}</button>
      </>}
      {!cam && current && <p className="hint">Geser foto untuk mengatur posisi.</p>}
      {cam && done > 0 && <button type="button" className="textbtn" disabled={n > 0} onClick={() => setCam(false)}>Atur foto yang sudah ada</button>}
      {cam && done === 0 && <button type="button" className="textbtn" onClick={() => setCam(false)}>Tutup kamera</button>}
    </footer>
  </div>;
}
