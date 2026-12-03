'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const COUNTS = [1, 2, 3, 4, 6];
const keyOf = f => f.name.trim().toLowerCase();

// Satu kartu besar per desain. Geser ke samping untuk lihat gaya lain, jumlah foto dipilih di atas.
export default function FramePicker({ frames, count, design, onCount, onDesign, onChoose }) {
  const have = COUNTS.filter(n => frames.some(f => f.slots.length === n));
  const n = have.includes(count) ? count : have.includes(4) ? 4 : have[0];
  const list = useMemo(() => frames.filter(f => f.slots.length === n).map(f => ({ key: keyOf(f), name: f.name.trim(), frame: f })), [frames, n]);
  const [idx, setIdx] = useState(0);
  const track = useRef(null), settle = useRef(null), want = useRef(design);
  const at = Math.min(idx, Math.max(0, list.length - 1));

  const step = () => { const c = track.current?.children; return c && c[1] ? c[1].offsetLeft - c[0].offsetLeft : c?.[0]?.offsetWidth || 1; };
  const go = useCallback((i, smooth) => { const el = track.current; if (el) el.scrollTo({ left: i * step(), behavior: smooth ? 'smooth' : 'instant' }); }, []);

  useEffect(() => {
    const i = Math.max(0, list.findIndex(x => x.key === want.current));
    setIdx(i); go(i);
  }, [n, list.length, go]); // eslint-disable-line react-hooks/exhaustive-deps

  function onScroll() {
    const i = Math.max(0, Math.min(list.length - 1, Math.round(track.current.scrollLeft / step())));
    if (i !== idx) setIdx(i);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => { if (list[i]) { want.current = list[i].key; onDesign(list[i].key); } }, 120);
  }
  const jump = i => { want.current = list[i].key; setIdx(i); go(i, true); onDesign(list[i].key); };
  const cur = list[at];

  return <div className="picker">
    <div className="countrow" role="group" aria-label="Jumlah foto">
      {have.map(c => <button type="button" key={c} aria-pressed={c === n} onClick={() => onCount(c)}><b>{c}</b><span>foto</span></button>)}
    </div>
    <div className="deck" ref={track} onScroll={onScroll} aria-label="Pilihan gaya frame, geser ke samping">
      {list.map((x, i) => <button type="button" key={x.frame.id} className={`deckcard${i === at ? ' on' : ''}`} onClick={() => (i === at ? onChoose(x.frame) : jump(i))} aria-label={`${x.name}, ${n} foto`}>
        <span className="thumb">
          {x.frame.slots.map((s, k) => <b key={k} style={{ left: `${s.x / 10.8}%`, top: `${s.y / 19.2}%`, width: `${s.w / 10.8}%`, height: `${s.h / 19.2}%` }}>{k + 1}</b>)}
          <img src={x.frame.url} alt="" decoding="async" loading={Math.abs(i - at) < 3 ? 'eager' : 'lazy'}
            onError={e => { if (!e.currentTarget.dataset.t) { e.currentTarget.dataset.t = '1'; e.currentTarget.src = x.frame.thumb || x.frame.url; } }} />
        </span>
      </button>)}
    </div>
    {list.length > 1 && <div className="namestrip" role="group" aria-label="Pilih gaya">
      {list.map((x, i) => <button type="button" key={x.key} aria-pressed={i === at} onClick={() => jump(i)}>{x.name}</button>)}
    </div>}
    {list.length > 1 && <p className="hint">Geser buat lihat gaya lain &#10024;</p>}
    {cur && <div className="pickfoot"><button type="button" className="btn" onClick={() => onChoose(cur.frame)}>Pakai {cur.name} &middot; {n} foto</button></div>}
  </div>;
}
