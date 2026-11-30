'use client';
import { useEffect, useRef, useState } from 'react';
import { subscribeUi, answer, dismissToast } from '../lib/ui';

const MARKS = { info: '\u2726', good: '\u2713', bad: '!' };

export default function UiHost() {
  const [{ dialog, toasts }, set] = useState({ dialog: null, toasts: [] });
  const box = useRef(null);
  useEffect(() => subscribeUi(set), []);

  const id = dialog?.id;
  useEffect(() => {
    if (!id) return;
    const before = document.activeElement;
    box.current?.querySelector('button')?.focus();
    const keys = e => {
      if (e.key === 'Escape') { e.stopPropagation(); answer(false); }
      if (e.key !== 'Tab') return;
      const list = [...box.current.querySelectorAll('button')];
      const at = list.indexOf(document.activeElement);
      e.preventDefault(); list[(at + (e.shiftKey ? -1 : 1) + list.length) % list.length]?.focus();
    };
    window.addEventListener('keydown', keys, true);
    return () => { window.removeEventListener('keydown', keys, true); before?.focus?.(); };
  }, [id]);

  return <>
    <div className="toasts" aria-live="polite">{toasts.map(t =>
      <button type="button" key={t.id} className={`pop ${t.kind}`} role={t.kind === 'bad' ? 'alert' : 'status'} onClick={() => dismissToast(t.id)}>
        <i aria-hidden="true">{MARKS[t.kind]}</i><span>{t.text}</span></button>)}</div>
    {dialog && <div className="dialogscrim" onClick={e => { if (e.target === e.currentTarget) answer(false); }}>
      <div className="dialog" ref={box} role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-text">
        <h2 id="dlg-title">{dialog.title}</h2>
        <p id="dlg-text">{dialog.text}</p>
        <div className="two">
          <button type="button" className="btn line" onClick={() => answer(false)}>{dialog.cancel || 'Batal'}</button>
          <button type="button" className={`btn${dialog.danger ? ' danger' : ''}`} onClick={() => answer(true)}>{dialog.confirm || 'Oke'}</button>
        </div>
      </div>
    </div>}
  </>;
}
