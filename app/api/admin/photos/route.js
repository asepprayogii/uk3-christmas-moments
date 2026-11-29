import { route, db, ok, requireAdmin, publicUrl, isUuid, HttpError } from '../../../../lib/server';
export const dynamic = 'force-dynamic';

export const GET = route(async req => {
  await requireAdmin();
  const q = new URL(req.url).searchParams;
  const page = Math.max(0, Number(q.get('page')) || 0);
  const flagged = q.get('filter') === 'reported';
  let query = db().from('photos').select(`id,path,thumb_path,hidden,created_at,reports${flagged ? '!inner' : ''}(session_id)`).order('created_at', { ascending: false }).range(page * 24, page * 24 + 23);
  const rows = ok(await query);
  return { more: rows.length === 24, photos: rows.map(p => ({ id: p.id, hidden: p.hidden, reports: p.reports.length, url: publicUrl('photos', p.path), thumb: publicUrl('photos', p.thumb_path) })) };
});

export const POST = route(async req => {
  await requireAdmin();
  const { id, action } = await req.json();
  if (!isUuid(id)) throw new HttpError(400, 'Foto tidak valid.');
  if (action === 'hide') ok(await db().from('photos').update({ hidden: true }).eq('id', id));
  else if (action === 'restore') {
    ok(await db().from('reports').delete().eq('photo_id', id));
    ok(await db().from('photos').update({ hidden: false }).eq('id', id));
  } else if (action === 'delete') {
    const p = ok(await db().from('photos').select('path,thumb_path').eq('id', id).single());
    ok(await db().storage.from('photos').remove([p.path, p.thumb_path]));
    // Tiket tetap terpakai, jadi jatah tidak kembali
    ok(await db().from('photos').delete().eq('id', id));
  } else throw new HttpError(400, 'Aksi tidak dikenal.');
});
