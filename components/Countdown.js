export default function Countdown({ n }) {
  return n > 0 ? <div className="count" aria-live="assertive"><span key={n}>{n}</span></div> : null;
}
