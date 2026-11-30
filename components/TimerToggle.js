import Icon from './Icon';
export default function TimerToggle({ on, onChange, disabled }) {
  return <button type="button" className="timer" aria-pressed={on} aria-label={`Timer ${on ? '3 detik' : 'mati'}`} disabled={disabled} onClick={() => onChange(!on)}><Icon name="timer" /><span>{on ? '3s' : 'Off'}</span></button>;
}
