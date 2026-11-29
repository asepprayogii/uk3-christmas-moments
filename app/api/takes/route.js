import { route, db, ok, settings, getSession, ensureSession, checkPlace, HttpError } from '../../../lib/server';

// Memakai 1 jatah. Lokasi diperiksa dulu supaya jatah tidak terbuang.
export const POST = route(async req => {
  const body = await req.json();
  const [st, found] = await Promise.all([settings(), getSession()]);
  if (!st.uploads_open) throw new HttpError(403, 'Unggahan sedang ditutup panitia.');
  checkPlace(st, body);
  const session = found || await ensureSession();
  const takeId = ok(await db().rpc('take_shot', { p_session: session.id }));
  if (!takeId) throw new HttpError(409, 'Jatah jepretanmu sudah habis.');
  const now = ok(await db().from('sessions').select('used').eq('id', session.id).single());
  return { takeId, used: now.used, limit: st.take_limit };
});
