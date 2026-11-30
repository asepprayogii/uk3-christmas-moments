import { BUILTIN_FRAMES } from '../../../lib/builtin';
import { thumbPath } from '../../../lib/frames';
import { route, db, ok, settings, getSession, publicUrl, isSealed } from '../../../lib/server';
export const dynamic = 'force-dynamic';

// Photobooth tetap jalan walau Supabase belum disetel
export const GET = route(async () => {
  if (!process.env.SUPABASE_URL) return { ready: false, booth_open: true, frames: BUILTIN_FRAMES };
  const [st, session, framed] = await Promise.all([settings(), getSession(), db().from('frames').select('id,name,path,slots').eq('active', true).order('created_at')]);
  const rows = ok(framed);
  return {
    ready: true, uploads_open: st.uploads_open, booth_open: st.booth_open, gallery_open: st.gallery_open, sealed: isSealed(st),
    free_location: st.free_location, limit: st.take_limit, used: session?.used ?? 0, name: session?.name ?? null,
    frames: [...BUILTIN_FRAMES, ...rows.map(f => ({ id: f.id, name: f.name, slots: f.slots, url: publicUrl('frames', f.path), thumb: publicUrl('frames', thumbPath(f.path)) }))],
  };
});
