import { route, db, ok, requireAdmin, publicUrl, isUuid, HttpError } from '../../../../lib/server';
export const dynamic = 'force-dynamic';

export const GET = route(async req => {
  await requireAdmin();
  const q = new URL(req.url).searchParams;
  const page = Math.max(0, Number(q.get('page')) || 0);
  const flagged = q.get('filter') === 'reported';
  const query = db().from('photos').select(`id,path,thumb_path,hidden,author,created_at,reports${flagged ? '!inner' : ''}(reason,note)`).order('created_at', { ascending: false }).range(page * 24, page * 24 + 23);
  const [listed, reported] = await Promise.all([query, db().from('reports').select('photo_id')]);
  const rows = ok(listed);
  return {
    more: rows.length === 24, reportedCount: new Set(ok(reported).map(r => r.photo_id)).size,
    photos: rows.map(p => ({ id: p.id, hidden: p.hidden, author: p.author, created_at: p.created_at, reports: p.reports, url: publicUrl('photos', p.path), thumb: publicUrl('photos', p.thumb_path) })),
  };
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
