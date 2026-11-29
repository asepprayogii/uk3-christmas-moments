import { route, db, ok, same, setAdmin, clearAdmin, HttpError } from '../../../../lib/server';
export const POST = route(async req => {
  const { password } = await req.json();
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 10) throw new HttpError(503, 'ADMIN_PASSWORD belum disetel (minimal 10 karakter).');
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'lokal';
  const since = new Date(Date.now() - 15 * 60000).toISOString();
  const { count, error } = await db().from('login_fails').select('*', { count: 'exact', head: true }).eq('ip', ip).gte('at', since);
  if (error) throw error;
  if (count >= 8) throw new HttpError(429, 'Terlalu banyak percobaan. Tunggu 15 menit.');
  if (!same(String(password), expected)) {
    ok(await db().from('login_fails').insert({ ip }));
    throw new HttpError(401, 'Kata sandi salah.');
  }
  await setAdmin();
});
export const DELETE = route(async () => { await clearAdmin(); });
