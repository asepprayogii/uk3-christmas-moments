import { route, settings, ensureSession, checkPlace } from '../../../lib/server';

// Dipanggil saat kamera dibuka: lokasi dicek lebih dulu, jadi saat menjepret tidak perlu menunggu
export const POST = route(async req => {
  const [body, st] = await Promise.all([req.json(), settings()]);
  await ensureSession(); // cookie sudah siap sebelum foto pertama dikirim
  checkPlace(st, body);
});
