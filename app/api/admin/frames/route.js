import crypto from 'node:crypto';
import { route, db, ok, requireAdmin, publicUrl, isUuid, HttpError } from '../../../../lib/server';
export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  await requireAdmin();
  const rows = ok(await db().from('frames').select('*').order('created_at'));
  return { frames: rows.map(f => ({ ...f, url: publicUrl('frames', f.path) })) };
});

function validSlots(s) {
  return Array.isArray(s) && [1, 2, 3, 4, 6].includes(s.length) && s.every(r =>
    ['x', 'y', 'w', 'h'].every(k => Number.isFinite(r?.[k])) && r.w > 50 && r.h > 50 && r.x >= -10 && r.y >= -10 && r.x + r.w <= 1090 && r.y + r.h <= 1930);
}

export const POST = route(async req => {
  await requireAdmin();
  const body = await req.json();
  // Langkah 1: minta alamat unggah langsung ke Storage (melewati batas ukuran Vercel)
  if (body.step === 'url') {
    const path = `${crypto.randomUUID()}.png`;
    const data = ok(await db().storage.from('frames').createSignedUploadUrl(path));
    return { path, signedUrl: data.signedUrl };
  }
  // Langkah 2: simpan data frame
  const name = String(body.name || '').trim().slice(0, 40);
  if (!name || !/^[0-9a-f-]{36}\.png$/.test(body.path) || !validSlots(body.slots)) throw new HttpError(400, 'Data frame tidak lengkap atau tidak valid.');
  if (!ok(await db().storage.from('frames').list('', { search: body.path })).length) throw new HttpError(400, 'File frame belum terunggah.');
  ok(await db().from('frames').insert({ name, path: body.path, slots: body.slots.map(({ x, y, w, h }) => ({ x, y, w, h })) }));
});

export const PATCH = route(async req => {
  await requireAdmin();
  const { id, active } = await req.json();
  if (!isUuid(id) || typeof active !== 'boolean') throw new HttpError(400, 'Data tidak valid.');
  ok(await db().from('frames').update({ active }).eq('id', id));
});

export const DELETE = route(async req => {
  await requireAdmin();
  const { id } = await req.json();
  if (!isUuid(id)) throw new HttpError(400, 'Data tidak valid.');
  const f = ok(await db().from('frames').select('path').eq('id', id).single());
  ok(await db().from('frames').delete().eq('id', id));
  ok(await db().storage.from('frames').remove([f.path]));
});
