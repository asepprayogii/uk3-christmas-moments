import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';

export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

function env(name) {
  const v = process.env[name];
  if (!v) throw new HttpError(503, `Server belum disetel: ${name} kosong.`);
  return v;
}

let client;
export function db() {
  return (client ??= createClient(env('SUPABASE_URL'), process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || env('SUPABASE_SECRET_KEY'), { auth: { persistSession: false } }));
}
export function ok({ data, error }) { if (error) throw error; return data; }

export function route(fn) {
  return async (req, ctx) => {
    try { return Response.json((await fn(req, ctx)) ?? { ok: true }, { headers: { 'Cache-Control': 'no-store' } }); }
    catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      return Response.json({ error: e instanceof HttpError ? e.message : 'Ada gangguan di server. Coba lagi.' }, { status: e.status || 500 });
    }
  };
}

function secret() {
  const s = env('SESSION_SECRET');
  if (s.length < 32) throw new HttpError(503, 'SESSION_SECRET minimal 32 karakter.');
  return s;
}
const mac = v => crypto.createHmac('sha256', secret()).update(v).digest('base64url');
export const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const sign = v => `${v}.${mac(v)}`;
function verify(token = '') {
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const v = token.slice(0, i);
  return same(token.slice(i + 1), mac(v)) ? v : null;
}
const cookieOpts = maxAge => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge });

export async function getSession() {
  const id = verify((await cookies()).get('uk3_sid')?.value);
  if (!id) return null;
  return ok(await db().from('sessions').select('*').eq('id', id).maybeSingle());
}
export async function ensureSession() {
  const found = await getSession();
  if (found) return found;
  const s = ok(await db().from('sessions').insert({}).select().single());
  (await cookies()).set('uk3_sid', sign(s.id), cookieOpts(60 * 60 * 24 * 60));
  return s;
}

export async function setAdmin() {
  const exp = Date.now() + 12 * 3600 * 1000;
  (await cookies()).set('uk3_admin', sign(`admin:${exp}:${mac(env('ADMIN_PASSWORD'))}`), cookieOpts(12 * 3600));
}
export async function clearAdmin() { (await cookies()).delete('uk3_admin'); }
export async function requireAdmin() {
  const v = verify((await cookies()).get('uk3_admin')?.value);
  const [role, exp, pw] = v?.split(':') ?? [];
  if (role !== 'admin' || Number(exp) < Date.now() || pw !== mac(env('ADMIN_PASSWORD'))) throw new HttpError(401, 'Silakan login sebagai admin.');
}

export const settings = async () => ok(await db().from('settings').select('*').eq('id', 1).single());
export const isSealed = st => !!st.sealed && !(st.reveal_at && Date.parse(st.reveal_at) <= Date.now());
export const publicUrl = (bucket, path) => db().storage.from(bucket).getPublicUrl(path).data.publicUrl;

function meters(a, b, c, d) {
  const r = Math.PI / 180;
  const h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
// Koordinat hanya dipakai untuk memeriksa, tidak disimpan
export function checkPlace(st, { lat, lng, code }) {
  if (st.free_location) return;
  const eventCode = process.env.EVENT_CODE;
  if (code && eventCode && same(String(code).trim().toUpperCase(), eventCode.trim().toUpperCase())) return;
  if (typeof lat === 'number' && typeof lng === 'number' && meters(lat, lng, st.lat, st.lng) <= st.radius_m) return;
  throw new HttpError(403, code ? 'Kode panitia tidak cocok.' : 'Kamu kebaca di luar area acara. Aktifkan lokasi, atau masukkan kode panitia.');
}
export const isUuid = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v));
