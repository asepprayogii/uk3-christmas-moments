export default function Loading({ text = 'Lagi nyambungin momen kamu...' }) {
  return <div className="state" role="status"><svg width="220" height="20" viewBox="0 0 220 20" aria-hidden="true"><path className="thread" d="M2 10Q55 -6 110 10T218 10" /></svg><p>{text}</p></div>;
}
