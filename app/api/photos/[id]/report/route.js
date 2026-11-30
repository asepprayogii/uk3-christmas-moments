import { route, db, ensureSession, isUuid, HttpError } from '../../../../../lib/server';
import { REASONS } from '../../../../../lib/names';

// Laporan hanya dicatat. Panitia yang memutuskan, tidak ada sembunyi otomatis.
export const POST = route(async (req, { params }) => {
  const { id } = await params;
  const { reason, note } = await req.json().catch(() => ({}));
  if (!isUuid(id)) throw new HttpError(400, 'Foto tidak valid.');
  if (!REASONS.includes(reason)) throw new HttpError(400, 'Pilih alasan laporan.');
  const session = await ensureSession();
  const { error } = await db().from('reports').upsert(
    { photo_id: id, session_id: session.id, reason, note: String(note || '').trim().slice(0, 200) || null },
    { onConflict: 'photo_id,session_id' });
  if (error?.code === '23503') throw new HttpError(404, 'Foto sudah tidak ada.');
  if (error) throw error;
});
