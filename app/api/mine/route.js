import { route, db, ok, isUuid } from '../../../lib/server';
export const dynamic = 'force-dynamic';

// Browser menanyakan: dari foto yang katanya sudah terkirim, mana yang catatannya sudah tidak ada di server
// (misalnya data direset admin)? Foto yang cuma disembunyikan/dihapus satu per satu tetap dianggap ada.
export const POST = route(async req => {
  const ids = ((await req.json()).ids || []).filter(isUuid).slice(0, 100);
  if (!ids.length) return { gone: [] };
  const rows = ok(await db().from('takes').select('id').in('id', ids));
  const have = new Set(rows.map(r => r.id));
  return { gone: ids.filter(id => !have.has(id)) };
});
