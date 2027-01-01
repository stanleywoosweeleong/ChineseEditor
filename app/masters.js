import { MASTERS } from './master-list.js';

// Each master font is about 4 MB. They are kept in a cache of their own, apart from
// the app's release cache, so the app opens and updates without waiting for them and
// a new release never downloads them again.
const CACHE = 'inkstone-master-fonts-v1';
const address = master => `${import.meta.env.BASE_URL}masters/${master.file}`;
const running = new Map(), received = new Map();

async function saved(master) {
  try { return !!await (await caches.open(CACHE)).match(address(master)); } catch { return false; }
}
async function read(master) {
  try {
    const hit = await (await caches.open(CACHE)).match(address(master));
    const data = hit && await hit.arrayBuffer();
    return data?.byteLength === master.bytes ? data : null;
  } catch { return null; }
}
async function download(master) {
  const response = await fetch(address(master), { cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('download');
  const data = new Uint8Array(master.bytes), reader = response.body.getReader();
  let length = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    if (length + part.value.length > data.length) throw new Error('size');
    data.set(part.value, length); length += part.value.length;
    received.set(master.id, length / master.bytes);
  }
  if (length !== master.bytes) throw new Error('size');
  try { await (await caches.open(CACHE)).put(address(master), new Response(data, { headers: { 'Content-Type': 'font/woff2' } })); } catch {}
  return data.buffer;
}
// One download per font, shared by the background save and by someone choosing it.
function load(master) {
  if (!running.has(master.id)) running.set(master.id, (async () => {
    try { return await read(master) || await download(master); }
    finally { running.delete(master.id); received.delete(master.id); }
  })());
  return running.get(master.id);
}

// Save all six for offline use, one at a time. Skipped when the device asks to save data.
let saving = false;
async function saveAll(report) {
  if (saving) return;
  saving = true;
  const count = async () => {
    try { const there = new Set((await (await caches.open(CACHE)).keys()).map(r => r.url)); return MASTERS.filter(m => there.has(new URL(address(m), location.href).href)).length; }
    catch { return 0; }
  };
  const connection = navigator.connection, thrifty = !!connection && (connection.saveData || /2g/.test(connection.effectiveType || ''));
  let state = 'saving';
  report(await count(), state);
  try {
    if (await count() === MASTERS.length) state = 'saved';
    else if (thrifty) state = 'thrifty';
    else for (const master of MASTERS) {
      if (await saved(master)) continue;
      await load(master);
      if (!await saved(master)) { state = 'full'; break; }
      report(await count(), state);
    }
    if (state === 'saving' || state === 'saved') {
      const cache = await caches.open(CACHE), current = new Set(MASTERS.map(m => new URL(address(m), location.href).href));
      for (const request of await cache.keys()) if (!current.has(request.url)) await cache.delete(request);
    }
  } catch { state = 'waiting'; }
  saving = false;
  report(await count(), state);
}

export const masters = {
  list: MASTERS,
  get: id => MASTERS.find(m => m.id === id),
  progress: id => Math.floor((received.get(id) || 0) * 100),
  // The master a file is an exact copy of, if any.
  async match(data) {
    const master = MASTERS.find(m => m.copies[data.byteLength]);
    if (!master || !crypto.subtle) return undefined;
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('');
    return hash === master.copies[data.byteLength] ? master : undefined;
  },
  load, saved, saveAll,
};
// The names, each in its own hand.
for (const { id, sample } of MASTERS) document.fonts.add(new FontFace(`sample-${id}`, `url(data:font/woff2;base64,${sample})`));
