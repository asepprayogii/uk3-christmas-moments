import { route, db, ok, isUuid, getSession } from '../../../lib/server';
export const dynamic = 'force-dynamic';

// Browser menyocokkan simpanan lokalnya dengan server:
// - gone: foto yang katanya terkirim tapi catatannya sudah tidak ada (data direset)
// - wipe: sesi lama browser ini sudah tidak ada di server (data direset), jadi semua simpanan lokal dibuang
// Foto yang cuma disembunyikan/dihapus satu per satu lewat admin tetap dianggap ada.
export const POST = route(async req => {
  const body = await req.json();
  const ids = (body.ids || []).filter(isUuid).slice(0, 100);
  const current = await getSession();
  let wipe = false;
  if (isUuid(body.sid) && body.sid !== current?.id) wipe = !ok(await db().from('sessions').select('id').eq('id', body.sid).maybeSingle());
  let gone = [];
  if (ids.length && !wipe) {
    const have = new Set(ok(await db().from('takes').select('id').in('id', ids)).map(r => r.id));
    gone = ids.filter(id => !have.has(id));
  }
  return { gone, wipe, sid: current?.id ?? null };
});
