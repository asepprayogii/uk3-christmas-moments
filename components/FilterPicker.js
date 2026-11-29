import { FILTERS } from '../lib/filters';
export default function FilterPicker({ value, onChange, disabled, className = '' }) {
  return <div className={`filters ${className}`} role="group" aria-label="Pilih filter">
    {FILTERS.map(f => <button type="button" key={f.id} aria-pressed={value === f.id} aria-label={`Filter ${f.name}`} disabled={disabled} onClick={() => onChange(f.id)}>{f.label}</button>)}
  </div>;
}
