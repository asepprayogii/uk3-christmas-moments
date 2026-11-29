import crypto from 'node:crypto';
import { route, db, ok, settings, getSession, checkPlace, publicUrl, isUuid, isSealed, HttpError } from '../../../lib/server';
export const dynamic = 'force-dynamic';
const PAGE = 20;

export const GET = route(async req => {
  const st = await settings();
  if (!st.gallery_open) return { open: false, photos: [] };
  const counted = await db().from('photos').select('id', { count: 'exact', head: true }).eq('hidden', false);
  if (counted.error) throw counted.error;
  const total = counted.count ?? 0;
  // Selama tersegel, tidak ada alamat foto yang dikirim ke pengunjung
  if (isSealed(st)) return { open: true, sealed: true, reveal_at: st.reveal_at, total, photos: [] };
  let q = db().from('photos').select('id,path,thumb_path,created_at').eq('hidden', false).order('created_at', { ascending: false }).limit(PAGE);
  const before = new URL(req.url).searchParams.get('before');
  if (before) q = q.lt('created_at', before);
  const rows = ok(await q);
  return {
    open: true, total, more: rows.length === PAGE,
    photos: rows.map(p => ({ id: p.id, created_at: p.created_at, url: publicUrl('photos', p.path), thumb: publicUrl('photos', p.thumb_path) })),
  };
});

async function jpeg(file, max) {
  if (!file || typeof file === 'string' || file.size > max) throw new HttpError(400, 'File foto tidak valid atau terlalu besar.');
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new HttpError(400, 'Foto harus berformat JPEG.');
  return buf;
}

export const POST = route(async req => {
  const form = await req.formData();
  const st = await settings();
  if (!st.uploads_open) throw new HttpError(403, 'Unggahan sedang ditutup panitia.');
  const num = k => (form.get(k) ? Number(form.get(k)) : undefined);
  checkPlace(st, { lat: num('lat'), lng: num('lng'), code: form.get('code') });
  if (form.get('consent') !== 'yes') throw new HttpError(400, 'Centang persetujuan dulu.');
  const session = await getSession();
  const takeId = form.get('takeId');
  if (!session || !isUuid(takeId)) throw new HttpError(403, 'Tiket jepretan tidak valid.');
  const image = await jpeg(form.get('image'), 1_500_000);
  const thumb = await jpeg(form.get('thumb'), 200_000);
  const used = Number(ok(await db().rpc('storage_bytes')));
  if (used + image.length + thumb.length > st.max_storage_mb * 1024 * 1024) throw new HttpError(507, 'Penyimpanan acara sudah penuh. Hubungi panitia.');

  // Satu tiket hanya bisa diklaim sekali
  const claimed = ok(await db().from('takes').update({ claimed: true }).eq('id', takeId).eq('session_id', session.id).eq('claimed', false).select('id'));
  if (!claimed.length) throw new HttpError(409, 'Jepretan ini sudah pernah dikirim.');
  const name = crypto.randomUUID();
  const path = `${name}.jpg`, thumbPath = `${name}-kecil.jpg`;
  const bucket = db().storage.from('photos');
  try {
    ok(await bucket.upload(path, image, { contentType: 'image/jpeg' }));
    ok(await bucket.upload(thumbPath, thumb, { contentType: 'image/jpeg' }));
    ok(await db().from('photos').insert({ take_id: takeId, path, thumb_path: thumbPath, bytes: image.length + thumb.length }));
  } catch (e) {
    await bucket.remove([path, thumbPath]);
    await db().from('takes').update({ claimed: false }).eq('id', takeId);
    throw e;
  }
});
