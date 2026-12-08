'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';

// Penampil foto geser, dipakai di beranda dan di "Your Moments".
// items: [{ key, src, low, alt, author, time }]
export default function PhotoViewer({ items, startKey, title, onClose, onNearEnd, corner, footer, locked = false }) {
  const startAt = Math.max(0, items.findIndex(i => i.key === startKey));
  const [index, setIndex] = useState(startAt);
  const track = useRef(null), closeBtn = useRef(null), current = useRef(startKey);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const at = Math.min(index, items.length - 1);
  const item = items[at];

  const jump = useCallback((i, smooth) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  }, []);

  // Daftar bisa berubah (foto baru masuk): tetap di foto yang sedang dilihat
  const order = items.map(i => i.key).join();
  useLayoutEffect(() => {
    const found = items.findIndex(i => i.key === current.current);
    const next = found >= 0 ? found : Math.max(0, Math.min(index, items.length - 1));
    current.current = items[next]?.key;
    setIndex(next); jump(next);
  }, [order, jump]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = track.current;
    const sizes = new ResizeObserver(() => jump(Math.max(0, [...el.children].findIndex(c => c.dataset.key === String(current.current)))));
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [jump]);

  function onScroll() {
    const el = track.current;
    const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
    if (items[i] && items[i].key !== current.current) { current.current = items[i].key; setIndex(i); }
  }

  useEffect(() => { if (at >= items.length - 3) onNearEnd?.(); }, [at, items.length, onNearEnd]);

  // Tombol kembali di HP menutup penampil, bukan keluar dari halaman
  useEffect(() => {
    if (!window.history.state?.uk3viewer) window.history.pushState({ ...window.history.state, uk3viewer: true }, '');
    const back = () => closeRef.current();
    window.addEventListener('popstate', back);
    const before = document.activeElement, scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus({ preventScroll: true });
    return () => { window.removeEventListener('popstate', back); document.body.style.overflow = scroll; before?.focus?.({ preventScroll: true }); };
  }, []);
  const close = useCallback(() => { if (window.history.state?.uk3viewer) window.history.back(); else closeRef.current(); }, []);

  const step = useCallback(d => {
    const i = Math.max(0, Math.min(items.length - 1, at + d));
    if (i !== at) jump(i, true);
  }, [at, items.length, jump]);

  useEffect(() => {
    if (locked) return;
    const key = e => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [locked, close, step]);

  if (!item) return null;
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={title}>
      <header className="viewhead">
        <button type="button" ref={closeBtn} className="iconbtn" onClick={close} aria-label="Tutup"><Icon name="back" /></button>
        <h2>{title}</h2>
        <p className="viewcount" aria-live="polite">{at + 1} / {items.length}</p>
      </header>
      <div className="viewbody">
        <div className="viewtrack" ref={track} onScroll={onScroll}>
          {items.map((p, i) => <div className="viewslide" key={p.key} data-key={p.key} aria-hidden={i !== at} inert={i !== at}>
            {Math.abs(i - at) <= 2 && <figure className="bigcard">
              <div className="bigphoto" style={p.low ? { backgroundImage: `url("${p.low}")` } : undefined}>
                <img src={p.src} alt={p.alt} draggable="false" />
                {p.author && <span className="nametag">{p.author}</span>}
              </div>
              <figcaption><span className="hand">{p.time}</span>{corner?.(p)}</figcaption>
            </figure>}
          </div>)}
        </div>
        {at > 0 && <button type="button" className="arrow prev" onClick={() => step(-1)} aria-label="Foto sebelumnya">&#8249;</button>}
        {at < items.length - 1 && <button type="button" className="arrow next" onClick={() => step(1)} aria-label="Foto berikutnya">&#8250;</button>}
      </div>
      <footer className="viewfoot">
        {items.length > 1 && <p className="hint">Geser buat lihat momen lainnya &#10024;</p>}
        {footer?.(item)}
      </footer>
    </div>
  );
}
