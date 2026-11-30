import crypto from 'node:crypto';
import { cleanName } from '../../../lib/names';
import { route, db, ok, settings, ensureSession, checkPlace, publicUrl, isUuid, isSealed, HttpError } from '../../../lib/server';
export const dynamic = 'force-dynamic';
const PAGE = 20;

export const GET = route(async req => {
  const st = await settings();
  if (!st.gallery_open) return { open: false, photos: [] };
  const before = new URL(req.url).searchParams.get('before');
  const countQuery = db().from('photos').select('id', { count: 'exact', head: true }).eq('hidden', false);
  // Selama tersegel, tidak ada alamat foto yang dikirim ke pengunjung
  if (isSealed(st)) {
    const c = await countQuery;
    if (c.error) throw c.error;
    return { open: true, limit: st.take_limit, sealed: true, reveal_at: st.reveal_at, total: c.count ?? 0, photos: [] };
  }
  let q = db().from('photos').select('id,path,thumb_path,author,created_at').eq('hidden', false).order('created_at', { ascending: false }).limit(PAGE);
  if (before) q = q.lt('created_at', before);
  const [counted, listed] = await Promise.all([countQuery, q]);
  if (counted.error) throw counted.error;
  const rows = ok(listed);
  return {
    open: true, limit: st.take_limit, total: counted.count ?? 0, more: rows.length === PAGE,
    photos: rows.map(p => ({ id: p.id, author: p.author, created_at: p.created_at, url: publicUrl('photos', p.path), thumb: publicUrl('photos', p.thumb_path) })),
  };
});

async function jpeg(file, max) {
  if (!file || typeof file === 'string' || file.size > max) throw new HttpError(400, 'File foto tidak valid atau terlalu besar.');
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new HttpError(400, 'Foto harus berformat JPEG.');
  return buf;
}

// Satu permintaan: pakai 1 jatah lalu simpan foto. Aman diulang karena memakai id jepretan yang sama.
export const POST = route(async req => {
  const [form, st] = await Promise.all([req.formData(), settings()]);
  if (!st.uploads_open) throw new HttpError(403, 'Unggahan sedang ditutup panitia.');
  const num = k => (form.get(k) ? Number(form.get(k)) : undefined);
  checkPlace(st, { lat: num('lat'), lng: num('lng'), code: form.get('code') });
  const shotId = form.get('shotId');
  if (!isUuid(shotId)) throw new HttpError(400, 'Data jepretan tidak valid.');
  const image = await jpeg(form.get('image'), 1_500_000);
  const thumb = await jpeg(form.get('thumb'), 200_000);
  const [session, stored] = await Promise.all([ensureSession(), db().rpc('storage_bytes')]);
  if (Number(ok(stored)) + image.length + thumb.length > st.max_storage_mb * 1024 * 1024) throw new HttpError(507, 'Penyimpanan acara sudah penuh. Hubungi panitia.');

  const author = session.name || cleanName(form.get('name'));
  if (!author) throw new HttpError(400, 'Isi namamu dulu.');
  if (!session.name) ok(await db().from('sessions').update({ name: author }).eq('id', session.id));

  if (!ok(await db().rpc('take_shot_id', { p_session: session.id, p_id: shotId }))) throw new HttpError(410, 'Yah, jatah cekrekmu sudah habis.');
  const done = async () => ({ used: ok(await db().from('sessions').select('used').eq('id', session.id).single()).used, limit: st.take_limit });

  // Satu jepretan hanya bisa disimpan sekali
  const claimed = ok(await db().from('takes').update({ claimed: true }).eq('id', shotId).eq('session_id', session.id).eq('claimed', false).select('id'));
  if (!claimed.length) {
    if (ok(await db().from('photos').select('id').eq('take_id', shotId)).length) return done();
    throw new HttpError(409, 'Foto sedang diproses.');
  }
  const name = crypto.randomUUID();
  const path = `${name}.jpg`, thumbPath = `${name}-kecil.jpg`;
  const bucket = db().storage.from('photos');
  try {
    const sent = await Promise.all([bucket.upload(path, image, { contentType: 'image/jpeg' }), bucket.upload(thumbPath, thumb, { contentType: 'image/jpeg' })]);
    sent.forEach(ok);
    ok(await db().from('photos').insert({ take_id: shotId, author, path, thumb_path: thumbPath, bytes: image.length + thumb.length }));
  } catch (e) {
    await bucket.remove([path, thumbPath]);
    await db().from('takes').update({ claimed: false }).eq('id', shotId);
    throw e;
  }
  return done();
});
