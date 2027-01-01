import { fontName } from './font-name.js';
import { masters } from './masters.js';
import { took } from './timing.js';

const LIMIT = 40 * 1024 * 1024;
export const FALLBACK = 'Noto Serif SC';
const ALIASES = 'inkstone-font-aliases';
const builtIn = new Map([[FALLBACK, '思源宋體'], ['Noto Sans SC', '思源黑體']]);

// Imported fonts live in the same IndexedDB store as earlier releases. Only the
// font in use is read at start; the rest are read when the font panel opens.
export function createFonts() {
  let db, stored = new Set();
  // Pages keep the font id they were written with. When a hand-added copy gives way
  // to the built-in master font, its id is pointed there instead of editing pages.
  let aliases = {};
  try { aliases = JSON.parse(localStorage.getItem(ALIASES)) || {}; } catch {}
  const point = (from, to) => { const next = { ...aliases, [from]: to }; localStorage.setItem(ALIASES, JSON.stringify(next)); aliases = next; };
  const resolve = id => stored.has(id) ? id : aliases[id] || id;
  const copies = new Map();
  const loading = new Map(), names = new Map(), sizes = new Map(), faces = new Map();

  const transaction = (mode, action) => new Promise((resolve, reject) => {
    const tx = db.transaction('fonts', mode), request = action(tx.objectStore('fonts'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
  const refresh = async () => { if (db) stored = new Set(await transaction('readonly', s => s.getAllKeys())); };
  const ready = (async () => {
    try {
      db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('inkstone', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('fonts', { keyPath: 'id' });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await refresh();
    } catch { db = undefined; }
  })();

  async function activate(record) {
    const face = new FontFace(record.id, record.data);
    await took('font unpacked', () => face.load());
    document.fonts.add(face);
    faces.set(record.id, face);
  }
  // Resolves to true when the font can be drawn. A damaged font never blocks the others.
  function ensure(id) {
    if (builtIn.has(id)) return Promise.resolve(true);
    const master = masters.get(id);
    if (!master && !stored.has(id)) return Promise.resolve(false);
    if (!loading.has(id)) loading.set(id, (async () => {
      try {
        if (master) { await activate({ id, data: await took('font read', () => masters.load(master)) }); return true; }
        const record = await transaction('readonly', s => s.get(id));
        // Fonts from earlier releases were stored under their file name.
        names.set(id, await fontName(record.data, record.name)); sizes.set(id, record.data.byteLength);
        await activate(record);
        copies.set(id, (await masters.match(record.data))?.id);
        return true;
      } catch { loading.delete(id); return false; }
    })());
    return loading.get(id);
  }

  async function remove(id) {
    const named = masters.list.find(m => m.name === names.get(id));
    if (named) point(id, named.id);
    await transaction('readwrite', s => s.delete(id));
    if (faces.has(id)) document.fonts.delete(faces.get(id));
    for (const map of [loading, names, sizes, faces, copies]) map.delete(id);
    stored.delete(id);
  }

  return {
    ready, ensure, refresh, resolve, remove,
    available: () => !!db,
    provided: () => [...builtIn.keys(), ...masters.list.map(m => m.id)],
    added: () => [...stored],
    has: id => builtIn.has(id) || !!masters.get(id) || stored.has(id),
    isProvided: id => builtIn.has(id) || !!masters.get(id),
    isMaster: id => !!masters.get(id),
    name: id => builtIn.get(id) || masters.get(id)?.name || names.get(id) || '自訂字型',
    sameNameAsMaster: id => masters.list.some(m => m.name === names.get(id)),
    // An exact copy of a master font, added by hand earlier, makes way for the built-in
    // one, but only once that one is saved on this device.
    async mergeCopy(id) {
      const master = masters.get(copies.get(id));
      if (!master || !await ensure(master.id) || !await masters.saved(master)) return false;
      try { point(id, master.id); await remove(id); return true; } catch { return false; }
    },
    usable: id => builtIn.has(id) || faces.has(id),
    async add(file) {
      if (!db) throw new Error('此瀏覽器目前無法儲存字型。');
      if (/\.zip$/i.test(file.name)) throw new Error('請先解壓縮，再選擇裡面的字型檔。');
      if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) throw new Error('請選擇 TTF、OTF、WOFF 或 WOFF2 字型檔。');
      if (file.size > LIMIT) throw new Error('字型檔須小於 40 MB。');
      const data = await file.arrayBuffer();
      const master = await masters.match(data);
      if (master) return master.id;
      const name = await fontName(data, file.name.replace(/\.[^.]+$/, ''));
      for (const id of stored) await ensure(id);
      const same = [...stored].find(id => names.get(id) === name && sizes.get(id) === data.byteLength && faces.has(id));
      if (same) return same;
      const record = { id: 'custom-' + crypto.randomUUID(), name, data };
      try { await new FontFace(record.id, data).load(); } catch { throw new Error('無法讀取此字型檔。'); }
      try { await transaction('readwrite', s => s.put(record)); } catch { throw new Error('裝置空間不足，無法儲存字型。'); }
      stored.add(record.id); names.set(record.id, name); sizes.set(record.id, data.byteLength);
      await activate(record);
      loading.set(record.id, Promise.resolve(true));
      navigator.storage?.persist?.().catch(() => {});
      return record.id;
    },
  };
}
