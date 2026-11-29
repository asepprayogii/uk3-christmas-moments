// Hasil jepretan disimpan di browser peserta (IndexedDB), bukan di server
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('uk3-roll', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 'takeId' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function run(mode, fn) {
  const dbi = await open();
  return new Promise((res, rej) => {
    const t = dbi.transaction('shots', mode), req = fn(t.objectStore('shots'));
    t.oncomplete = () => { dbi.close(); res(req.result); };
    t.onerror = t.onabort = () => { dbi.close(); rej(t.error); };
  });
}
export const listShots = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.at - a.at);
export const saveShot = shot => run('readwrite', s => s.put(shot));
export const removeShot = id => run('readwrite', s => s.delete(id));
