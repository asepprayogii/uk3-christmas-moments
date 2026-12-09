'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, download } from '../lib/client';
import { startQueue, subscribe } from '../lib/queue';
import Loading from '../components/Loading';
import { toast } from '../lib/ui';
import ReportSheet from '../components/ReportSheet';
import PhotoViewer from '../components/PhotoViewer';

const jam = iso => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

export default function Home() {
  const [state, setState] = useState({ loading: true, photos: [], more: false, open: true, sealed: false, revealAt: null, total: 0, limit: 15, error: '' });
  const [view, setView] = useState(null);
  // Tinggi layar pertama dikunci saat dibuka. Toolbar browser HP yang naik-turun waktu scroll
  // jangan sampai mengubah ukuran hero (pohon Natal); hanya diperbarui kalau lebar berubah (diputar).
  useEffect(() => {
    let w = window.innerWidth;
    const el = document.documentElement;
    const set = () => { const h = window.innerHeight; el.style.setProperty('--vh1', h + 'px'); el.classList.toggle('short', h < 740); el.classList.toggle('tiny', h < 600); };
    const onResize = () => { if (window.innerWidth !== w) { w = window.innerWidth; set(); } };
    set(); window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); el.style.removeProperty('--vh1'); el.classList.remove('short', 'tiny'); };
  }, []);
  const [reporting, setReporting] = useState(null);
  const [reported, setReported] = useState([]);
  const [queue, setQueue] = useState({ shots: [] });
  const load = useCallback(async before => {
    try {
      const d = await api('/api/photos' + (before ? `?before=${encodeURIComponent(before)}` : ''));
      setState(s => {
        let photos = d.photos, more = !!d.more;
        if (before) photos = [...s.photos, ...d.photos.filter(p => !s.photos.some(x => x.id === p.id))];
        else if (more && photos.length) {
          // Saat disegarkan, halaman lama yang sudah dibuka jangan hilang
          const older = s.photos.filter(p => p.created_at < d.photos.at(-1).created_at);
          if (older.length) { photos = [...d.photos, ...older]; more = s.more; }
        }
        return { limit: d.limit || s.limit, loading: false, error: '', open: d.open, sealed: !!d.sealed, revealAt: d.reveal_at || null, total: d.total || 0, more, photos };
      });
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
  const flag = p => {
    const done = reported.includes(p.id);
    return <button type="button" className="flag" disabled={done} onClick={() => setReporting(p)} aria-label={done ? 'Sudah kamu laporkan' : 'Laporkan foto'} title={done ? 'Sudah kamu laporkan' : 'Laporkan foto'}><span aria-hidden="true">{done ? '✓' : '!'}</span></button>;
  };

  const { loading, photos, more, open, sealed, revealAt, total, limit, error } = state;
  const fetching = useRef(false);
  const lastAt = photos.at(-1)?.created_at;
  const loadMore = useCallback(() => {
    if (!more || !lastAt || fetching.current) return;
    fetching.current = true;
    load(lastAt).finally(() => { fetching.current = false; });
  }, [more, lastAt, load]);
  const closeView = useCallback(() => { setView(null); setReporting(null); }, []);
  const viewing = view && open && photos.length > 0;
  useEffect(() => { if (view && !viewing) closeView(); }, [view, viewing, closeView]);
  return (
    <div className="home">
      <header className="hero">
        <span className="logopill"><img src="/logo-uk3.png" alt="Logo UKM Kristen Universitas Trunodjoyo Madura" /></span>
        <p className="kicker">UK3 Christmas Celebration</p>
        <h1>Christmas Moments</h1>
        <p className="immanuel"><b>IMMANUEL</b><i /><span>Matthew<br />1:23</span></p>
        <p className="tagline">Offline, But Never Disconnected</p>
        <p className="meta"><span>Sabtu, 12 Desember 2026</span><span>Gedung Pertemuan R.P. Mohammad Noer UTM</span></p>
        <p className="quota">Capture momen terbaikmu! Cuma ada <b>{limit}x</b> cekrek, jadi jangan asal jepret &#128248;</p>
        <div className="scene" aria-hidden="true"><img src="/art/pohon.webp" alt="" /></div>
        <a className="cue" href="#momen" onClick={e => { e.preventDefault(); document.getElementById('momen')?.scrollIntoView({ behavior: 'smooth' }); }}>Lihat momen yang sudah dibagikan <i aria-hidden="true">&#8964;</i></a>
      </header>
      <main className="feed" id="momen">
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
            <button className="openphoto" onClick={() => setView(p.id)} aria-label="Perbesar foto"><img src={p.thumb} alt={p.author ? `Momen dari ${p.author}` : 'Momen Natal UK3'} loading="lazy" />{p.author && <span className="nametag">{p.author}</span>}</button>
            <figcaption>
              <span className="hand">{jam(p.created_at)}</span>
              {flag(p)}
            </figcaption>
          </figure>))}</div>}
        {open && more && <button className="btn line" onClick={loadMore}>Kepoin momen lainnya</button>}
      </main>
      {viewing && <PhotoViewer title="Cerita Natal" startKey={view} onClose={closeView} onNearEnd={loadMore} locked={!!reporting}
        items={photos.map(p => ({ key: p.id, src: p.url, low: p.thumb, alt: p.author ? `Momen dari ${p.author}` : 'Momen Natal UK3', author: p.author, time: jam(p.created_at), photo: p }))}
        corner={item => <span className="corners"><button type="button" className="savebtn" onClick={() => save(item.photo)} aria-label="Simpan foto" title="Simpan foto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></svg></button>{flag(item.photo)}</span>} />}
      {reporting && <ReportSheet photo={reporting} onClose={closeReport} onSent={id => setReported(r => [...r, id])} />}
      <nav className="homedock">
        <p className="hook">Fotomu langsung nempel di sini. Yuk cekrek!</p>
        <div className="two">
          <Link className="btn go" href="/share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>Share Your Moment</Link>
          <Link className="btn line" href="/photobooth">Capture with Our Frame</Link>
        </div>
      </nav>
    </div>
  );
}
