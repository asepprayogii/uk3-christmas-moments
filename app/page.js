'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, download } from '../lib/client';
import { startQueue, subscribe } from '../lib/queue';
import Loading from '../components/Loading';

export default function Home() {
  const [state, setState] = useState({ loading: true, photos: [], more: false, open: true, sealed: false, revealAt: null, total: 0, error: '' });
  const [view, setView] = useState(null);
  const [queue, setQueue] = useState({ shots: [] });
  const load = useCallback(async before => {
    try {
      const d = await api('/api/photos' + (before ? `?before=${encodeURIComponent(before)}` : ''));
      setState(s => ({ loading: false, error: '', open: d.open, sealed: !!d.sealed, revealAt: d.reveal_at || null, total: d.total || 0, more: !!d.more, photos: before ? [...s.photos, ...d.photos] : d.photos }));
    } catch (e) { setState(s => ({ ...s, loading: false, error: e.status === 503 ? 'Galeri belum disambungkan.' : e.message })); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Foto yang masih dikirim tetap diproses, dan beranda diperbarui begitu terkirim
  useEffect(() => { startQueue(); return subscribe(setQueue); }, []);
  const sentCount = queue.shots.filter(s => s.sent).length;
  const sending = queue.shots.filter(s => s.auto && !s.sent && !s.error).length;
  useEffect(() => { if (sentCount) load(); }, [sentCount, load]);
  // Selama tersegel, cek berkala supaya album terbuka sendiri di semua HP
  useEffect(() => {
    if (!state.sealed) return;
    const id = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => clearInterval(id);
  }, [state.sealed, load]);

  async function save(p) {
    try {
      const res = await fetch(p.url);
      if (!res.ok) throw new Error();
      download(await res.blob(), `UK3-Christmas-${p.id.slice(0, 8)}.jpg`);
    } catch { alert('Foto belum bisa diunduh. Cek internet, lalu coba lagi.'); }
  }

  async function report(id) {
    if (!window.confirm('Laporkan foto ini sebagai tidak pantas?')) return;
    try { await api(`/api/photos/${id}/report`, { method: 'POST' }); alert('Terima kasih, laporanmu sudah diterima.'); setView(null); load(); }
    catch (e) { alert(e.message); }
  }

  const { loading, photos, more, open, sealed, revealAt, total, error } = state;
  return (
    <div className="home">
      <header className="hero">
        <p className="date">12 Desember 2026</p>
        <h1>Natal UK3 2026</h1>
        <p>Immanuel: Offline, But Never Disconnected</p>
      </header>
      <main className="feed">
        <div className="feedhead"><h2>Cerita Natal kita</h2></div>
        {sending > 0 && <p className="hint" role="status">Mengirim {sending} fotomu...</p>}
        {!loading && !error && open && total > 0 && <p className="counter"><b>{total.toLocaleString('id-ID')}</b> momen sudah terkumpul</p>}
        {!loading && !error && open && sealed && <div className="state sealed">
          <span className="stamp">MASIH DISEGEL</span>
          <p>Semua momen akan dibuka bersama-sama.</p>
          <p>{revealAt ? `Dibuka ${new Date(revealAt).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.` : 'Tunggu aba-aba dari panitia, ya.'}</p>
          <button className="btn line" onClick={() => load()}>Cek lagi</button>
        </div>}
        {loading && <Loading />}
        {error && <div className="state"><p>{error}</p><button className="btn line" onClick={() => load()}>Coba lagi</button></div>}
        {!loading && !error && !open && <div className="state"><p>Galeri sedang ditutup sebentar oleh panitia.</p></div>}
        {!loading && !error && open && !sealed && !photos.length && <div className="state"><p>Belum ada cerita. Jadi yang pertama?</p></div>}
        {open && <div className="cards">{photos.map(p => (
          <figure className="polaroid" key={p.id}>
            <button className="openphoto" onClick={() => setView(p)} aria-label="Perbesar foto"><img src={p.thumb} alt="Momen Natal UK3" loading="lazy" /></button>
            <figcaption>
              <span>{new Date(p.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
              <button className="flag" onClick={() => report(p.id)} aria-label="Laporkan foto tidak pantas" title="Laporkan foto"><span aria-hidden="true">!</span></button>
            </figcaption>
          </figure>))}</div>}
        {open && more && <button className="btn line" onClick={() => load(photos.at(-1).created_at)}>Lihat lebih banyak</button>}
      </main>
      {view && <div className="overlay" role="dialog" aria-modal="true" aria-label="Foto diperbesar">
        <div className="page">
          <button className="back btn line" onClick={() => setView(null)}>&#8592; Tutup</button>
          <img className="result" src={view.url} alt="Momen Natal UK3" />
          <div className="dock">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => save(view)}>Download</button>
              <button className="flag onblack" onClick={() => report(view.id)} aria-label="Laporkan foto tidak pantas" title="Laporkan foto"><span aria-hidden="true">!</span></button>
            </div>
          </div>
        </div>
      </div>}
      <nav className="homedock"><div className="two">
        <Link className="btn paper" href="/share">Share Your Moment</Link>
        <Link className="btn" href="/photobooth">Capture with Our Frame</Link>
      </div></nav>
    </div>
  );
}
