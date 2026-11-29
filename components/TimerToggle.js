export default function TimerToggle({ on, onChange, disabled }) {
  return <button type="button" className="timer" aria-pressed={on} disabled={disabled} onClick={() => onChange(!on)}>Timer: {on ? '3 detik' : 'Mati'}</button>;
}
