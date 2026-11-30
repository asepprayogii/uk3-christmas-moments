'use client';
import { useEffect, useState } from 'react';
import { api } from '../lib/client';
import { REASONS } from '../lib/names';

export default function ReportSheet({ photo, onClose, onSent }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState('form');
  const [error, setError] = useState('');
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  async function send(e) {
    e.preventDefault(); setError(''); setState('sending');
    try { await api(`/api/photos/${photo.id}/report`, { method: 'POST', json: { reason, note } }); setState('done'); onSent(photo.id); }
    catch (err) { setError(err.message); setState('form'); }
  }

  return (
    <div className="scrim" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reportsheet" role="dialog" aria-modal="true" aria-label="Laporkan foto">
        {state === 'done' ? <>
          <h2>Laporan terkirim</h2>
          <p>Makasih sudah ikut jaga album kita. Panitia akan cek fotonya dulu.</p>
          <button type="button" className="btn" onClick={onClose}>Oke</button>
        </> : <form onSubmit={send}>
          <div className="reporthead">
            <img src={photo.thumb} alt="" />
            <div><h2>Report Photo</h2><p>{photo.author ? `Foto dari ${photo.author}. ` : ''}Kenapa foto ini perlu dicek panitia?</p></div>
          </div>
          <fieldset><legend className="sronly">Alasan</legend>
            {REASONS.map(r => <label key={r} className="choice"><input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} /><span>{r}</span></label>)}
          </fieldset>
          <textarea value={note} maxLength={200} rows={2} placeholder="Catatan tambahan (boleh kosong)" aria-label="Catatan tambahan" onChange={e => setNote(e.target.value)} />
          {error && <div className="notice" role="alert">{error}</div>}
          <div className="two">
            <button type="button" className="btn line" onClick={onClose}>Batal</button>
            <button className="btn danger" disabled={!reason || state === 'sending'}>{state === 'sending' ? 'Mengirim...' : 'Send Report'}</button>
          </div>
        </form>}
      </div>
    </div>
  );
}
