import './globals.css';
import UiHost from '../components/UiHost';
export const metadata = { title: 'UK3 Christmas Moments 2026', description: 'Immanuel: Offline, But Never Disconnected' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#101111' };
export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Caveat:wght@600&family=Fraunces:wght@700;900&display=swap" />
      </head>
      <body>{children}<UiHost /></body>
    </html>
  );
}
