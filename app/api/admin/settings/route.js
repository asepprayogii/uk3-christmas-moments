import { route, db, ok, settings, requireAdmin, HttpError } from '../../../../lib/server';
export const dynamic = 'force-dynamic';
const BOOL = ['free_location', 'uploads_open', 'booth_open', 'gallery_open', 'sealed'];
const NUM = { radius_m: [20, 5000], take_limit: [1, 100], report_threshold: [1, 50], max_storage_mb: [50, 90000], lat: [-90, 90], lng: [-180, 180] };

export const GET = route(async () => {
  await requireAdmin();
  return { settings: await settings(), storage_bytes: Number(ok(await db().rpc('storage_bytes'))) };
});
export const PUT = route(async req => {
  await requireAdmin();
  const body = await req.json(), patch = {};
  for (const k of BOOL) if (typeof body[k] === 'boolean') patch[k] = body[k];
  for (const [k, [min, max]] of Object.entries(NUM)) {
    if (body[k] === undefined) continue;
    const n = Number(body[k]);
    if (body[k] === '' || !Number.isFinite(n) || n < min || n > max || (k !== 'lat' && k !== 'lng' && !Number.isInteger(n))) throw new HttpError(400, `Nilai ${k} harus antara ${min} dan ${max}.`);
    patch[k] = n;
  }
  if (body.reveal_at !== undefined) {
    if (body.reveal_at && Number.isNaN(Date.parse(body.reveal_at))) throw new HttpError(400, 'Jadwal buka tidak valid.');
    patch.reveal_at = body.reveal_at ? new Date(body.reveal_at).toISOString() : null;
  }
  ok(await db().from('settings').update(patch).eq('id', 1));
});
