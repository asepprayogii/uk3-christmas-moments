import { route, db, ok, ensureSession, HttpError } from '../../../lib/server';
import { cleanName } from '../../../lib/names';

// Nama disimpan di sesi browser. Setelah foto pertama, nama tidak bisa diganti.
export const POST = route(async req => {
  const name = cleanName((await req.json()).name);
  if (!name) throw new HttpError(400, 'Isi nama 2 sampai 20 karakter.');
  const session = await ensureSession();
  if (session.name && session.used > 0) return { name: session.name };
  ok(await db().from('sessions').update({ name }).eq('id', session.id));
  return { name };
});
