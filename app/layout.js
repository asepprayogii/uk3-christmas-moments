import '@fontsource/playfair-display/700.css';
import '@fontsource/playfair-display/900.css';
import '@fontsource/playfair-display/600-italic.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './globals.css';
import UiHost from '../components/UiHost';
export const metadata = { title: 'UK3 Christmas Moments 2026', description: 'Immanuel: Offline, But Never Disconnected' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#4A0603' };
export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}<UiHost /></body>
    </html>
  );
}
