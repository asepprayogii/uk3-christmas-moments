const COUNTS = [1, 2, 3, 4, 6];
const designOf = f => f.name.trim();
const keyOf = name => name.toLowerCase();

// Nomor di balik lubang frame, supaya susunan fotonya langsung terbaca
function Card({ frame, onChoose, showDesign }) {
  const n = frame.slots.length;
  return <button type="button" className="framecard" onClick={() => onChoose(frame)} aria-label={`${designOf(frame)}, ${n} foto`}>
    <span className="thumb">
      {frame.slots.map((s, i) => <b key={i} style={{ left: `${s.x / 10.8}%`, top: `${s.y / 19.2}%`, width: `${s.w / 10.8}%`, height: `${s.h / 19.2}%` }}>{i + 1}</b>)}
      <img src={frame.thumb || frame.url} alt="" loading="lazy" decoding="async"
        onError={e => { if (!e.currentTarget.dataset.full) { e.currentTarget.dataset.full = '1'; e.currentTarget.src = frame.url; } }} />
    </span>
    <span className="framename">{showDesign && <strong>{designOf(frame)}</strong>}{n} foto</span>
  </button>;
}

export default function FramePicker({ frames, count, design, onCount, onDesign, onChoose }) {
  const designs = [...new Map(frames.map(f => [keyOf(designOf(f)), designOf(f)])).entries()];
  const picked = designs.some(([k]) => k === design) ? design : '';
  const inDesign = f => !picked || keyOf(designOf(f)) === picked;
  const inCount = f => !count || f.slots.length === count;
  const shown = frames.filter(f => inDesign(f) && inCount(f)).sort((a, b) => a.slots.length - b.slots.length);
  const chip = (key, on, label, click, disabled, aria) =>
    <button type="button" key={key} aria-pressed={on} aria-label={aria} disabled={disabled} onClick={click}>{label}</button>;

  return <>
    <div className="picks">
      <div className="pickrow" role="group" aria-label="Filter jumlah foto">
        <em>Foto</em>
        <div className="chips">
          {chip(0, !count, 'Semua', () => onCount(0), false, 'Semua jumlah foto')}
          {COUNTS.map(n => chip(n, count === n, n, () => onCount(count === n ? 0 : n), !frames.some(f => inDesign(f) && f.slots.length === n), `${n} foto`))}
        </div>
      </div>
      {designs.length > 1 && <div className="pickrow" role="group" aria-label="Filter desain">
        <em>Gaya</em>
        <div className="chips">
          {chip('all', !picked, 'Semua', () => onDesign(''), false, 'Semua desain')}
          {designs.map(([k, name]) => chip(k, picked === k, name, () => { onDesign(picked === k ? '' : k); if (count && !frames.some(f => keyOf(designOf(f)) === k && f.slots.length === count)) onCount(0); }))}
        </div>
      </div>}
    </div>
    {!shown.length && <div className="state"><p>Belum ada frame yang cocok.</p><button type="button" className="btn line" onClick={() => { onCount(0); onDesign(''); }}>Lihat semua frame</button></div>}
    {!picked && !count ? designs.map(([k, name]) => <section className="shelf" key={k}>
      <div className="shelfhead"><h2>{name}</h2>{designs.length > 1 && <button type="button" className="textbtn" onClick={() => onDesign(k)}>Lihat semua</button>}</div>
      <div className="shelfrow">{shown.filter(f => keyOf(designOf(f)) === k).map(f => <Card key={f.id} frame={f} onChoose={onChoose} />)}</div>
    </section>) : <div className={`framegrid${picked ? ' three' : ''}`}>{shown.map(f => <Card key={f.id} frame={f} onChoose={onChoose} showDesign={!picked} />)}</div>}
  </>;
}
