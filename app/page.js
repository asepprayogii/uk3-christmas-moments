'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, download } from '../lib/client';
import { startQueue, subscribe } from '../lib/queue';
import Loading from '../components/Loading';
import { toast } from '../lib/ui';
import ReportSheet from '../components/ReportSheet';

export default function Home() {
  const [state, setState] = useState({ loading: true, photos: [], more: false, open: true, sealed: false, revealAt: null, total: 0, limit: 15, error: '' });
  const [view, setView] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [reported, setReported] = useState([]);
  const [queue, setQueue] = useState({ shots: [] });
  const load = useCallback(async before => {
    try {
      const d = await api('/api/photos' + (before ? `?before=${encodeURIComponent(before)}` : ''));
      setState(s => ({ limit: d.limit || s.limit, loading: false, error: '', open: d.open, sealed: !!d.sealed, revealAt: d.reveal_at || null, total: d.total || 0, more: !!d.more, photos: before ? [...s.photos, ...d.photos] : d.photos }));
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
      toast('Momennya lagi diunduh!', 'good');
    } catch { toast('Yah, fotonya belum bisa diunduh. Cek internet, lalu coba lagi.', 'bad'); }
  }

  const closeReport = useCallback(() => setReporting(null), []);
  const flag = (p, extra = '') => {
    const done = reported.includes(p.id);
    return <button className={`flag ${extra}`} disabled={done} onClick={() => setReporting(p)} aria-label={done ? 'Sudah kamu laporkan' : 'Laporkan foto'} title={done ? 'Sudah kamu laporkan' : 'Laporkan foto'}><span aria-hidden="true">{done ? '✓' : '!'}</span></button>;
  };

  const { loading, photos, more, open, sealed, revealAt, total, limit, error } = state;
  return (
    <div className="home">
      <header className="hero">
        <div className="herotop">
          <img className="logo" src="/logo-uk3.png" alt="Logo UKM Kristen Universitas Trunojoyo Madura" width="78" />
          <span className="stamp">12 DES 2026</span>
        </div>
        <h1>Natal UK3 2026</h1>
        <p className="hand">Immanuel: Offline, But Never Disconnected</p>
        <p className="quota">Capture momen terbaikmu! Cuma ada <b>{limit}x</b> cekrek, jadi jangan asal jepret &#128248;</p>
        <svg className="star" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3c1 8 4 11 12 13-8 1-11 5-12 13-2-8-5-12-12-13 8-2 11-5 12-13z" /></svg>
      </header>
      <main className="feed">
        <div className="feedhead"><h2>Cerita Natal Kita &#10024;</h2></div>
        {sending > 0 && <p className="hint" role="status">Mengirim {sending} fotomu...</p>}
        {!loading && !error && open && total > 0 && <p className="counter"><b>{total.toLocaleString('id-ID')}</b> momen seru sudah nempel di sini</p>}
        {!loading && !error && open && sealed && <div className="state sealed">
          <span className="stamp">SSTT... MASIH RAHASIA</span>
          <p className="hand">Semua momen bakal dibongkar bareng-bareng!</p>
          <p>{revealAt ? `Dibuka ${new Date(revealAt).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.` : 'Tunggu aba-aba panitia, ya. Jangan ngintip!'}</p>
          <button className="btn line" onClick={() => load()}>Cek lagi</button>
        </div>}
        {loading && <Loading />}
        {error && <div className="state"><p>{error}</p><button className="btn line" onClick={() => load()}>Coba lagi</button></div>}
        {!loading && !error && !open && <div className="state"><p>Albumnya lagi dirapikan panitia. Sebentar, ya!</p></div>}
        {!loading && !error && open && !sealed && !photos.length && <div className="state"><p className="hand">Masih kosong, nih. Jadi yang pertama nempel di sini, yuk!</p></div>}
        {open && <div className="cards">{photos.map(p => (
          <figure className="polaroid" key={p.id}>
            <button className="openphoto" onClick={() => setView(p)} aria-label="Perbesar foto"><img src={p.thumb} alt={p.author ? `Momen dari ${p.author}` : 'Momen Natal UK3'} loading="lazy" />{p.author && <span className="nametag">{p.author}</span>}</button>
            <figcaption>
              <span className="hand">{new Date(p.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
              {flag(p)}
            </figcaption>
          </figure>))}</div>}
        {open && more && <button className="btn line" onClick={() => load(photos.at(-1).created_at)}>Kepoin momen lainnya</button>}
      </main>
      {view && <div className="overlay" role="dialog" aria-modal="true" aria-label="Foto diperbesar">
        <div className="page">
          <button className="back btn line" onClick={() => setView(null)}>&#8592; Tutup</button>
          <div className="bigshot"><img src={view.url} alt={view.author ? `Momen dari ${view.author}` : 'Momen Natal UK3'} />{view.author && <span className="nametag">{view.author}</span>}</div>
          <div className="dock">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => save(view)}>Download</button>
              {flag(view, 'onblack')}
            </div>
          </div>
        </div>
      </div>}
      {reporting && <ReportSheet photo={reporting} onClose={closeReport} onSent={id => setReported(r => [...r, id])} />}
      <nav className="homedock"><div className="two">
        <Link className="btn paper" href="/share">Share Your Moment</Link>
        <Link className="btn" href="/photobooth">Capture with Our Frame</Link>
      </div></nav>
    </div>
  );
}
