'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/client';
import Loading from '../components/Loading';

export default function Home() {
  const [state, setState] = useState({ loading: true, photos: [], more: false, open: true, error: '' });
  const load = useCallback(async before => {
    try {
      const d = await api('/api/photos' + (before ? `?before=${encodeURIComponent(before)}` : ''));
      setState(s => ({ loading: false, error: '', open: d.open, more: !!d.more, photos: before ? [...s.photos, ...d.photos] : d.photos }));
    } catch (e) { setState(s => ({ ...s, loading: false, error: e.status === 503 ? 'Galeri belum disambungkan.' : e.message })); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function report(id) {
    if (!window.confirm('Laporkan foto ini sebagai tidak pantas?')) return;
    try { await api(`/api/photos/${id}/report`, { method: 'POST' }); alert('Terima kasih, laporanmu sudah diterima.'); load(); }
    catch (e) { alert(e.message); }
  }

  const { loading, photos, more, open, error } = state;
  return (
    <div className="home">
      <header className="hero">
        <span className="stamp">12 DES 2026</span>
        <h1>Natal UK3 2026</h1>
        <p className="hand">Immanuel: Offline, But Never Disconnected</p>
      </header>
      <main className="feed">
        <h2>Cerita Natal kita</h2>
        {loading && <Loading />}
        {error && <div className="state"><p>{error}</p><button className="btn line" onClick={() => load()}>Coba lagi</button></div>}
        {!loading && !error && !open && <div className="state"><p>Galeri sedang ditutup sebentar oleh panitia.</p></div>}
        {!loading && !error && open && !photos.length && <div className="state"><p className="hand">Belum ada cerita. Jadi yang pertama?</p></div>}
        {open && <div className="cards">{photos.map(p => (
          <figure className="polaroid" key={p.id}>
            <a href={p.url} target="_blank" rel="noreferrer"><img src={p.thumb} alt="Momen Natal UK3" loading="lazy" /></a>
            <figcaption>
              <span className="hand">{new Date(p.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
              <button onClick={() => report(p.id)}>Lapor</button>
            </figcaption>
          </figure>))}</div>}
        {open && more && <button className="btn line" onClick={() => load(photos.at(-1).created_at)}>Lihat lebih banyak</button>}
      </main>
      <nav className="homedock"><div className="two">
        <Link className="btn paper" href="/share">Share Your Moment</Link>
        <Link className="btn" href="/photobooth">Capture with Our Frame</Link>
      </div></nav>
    </div>
  );
}
