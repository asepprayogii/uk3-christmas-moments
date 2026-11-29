import { route, db, ok, ensureSession, isUuid, HttpError } from '../../../../../lib/server';
export const POST = route(async (_req, { params }) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(400, 'Foto tidak valid.');
  const session = await ensureSession();
  ok(await db().rpc('report_photo', { p_photo: id, p_session: session.id }));
});
