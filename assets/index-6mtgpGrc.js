const {shown,took,tookNow}=(()=>{
// Opening times, shown over the page when the address ends in ?timing. Nothing is sent anywhere.
const on = new URLSearchParams(location.search).has('timing');
const rows = [], seen = new Set();
const ms = value => `${Math.round(value)} ms`;
function show(name, value) {
  rows.push(`${name} ${value}`);
  let box = document.querySelector('#timing');
  if (!box) { box = document.createElement('pre'); box.id = 'timing'; document.body.append(box); }
  const navigation = performance.getEntriesByType('navigation')[0];
  box.textContent = [`page ${ms(navigation?.responseEnd || 0)}`, ...rows].join('\n');
}
// The moment something is on the screen: after the next frame.
function shown(name) {
  if (!on || seen.has(name)) return;
  seen.add(name);
  const asked = performance.now();
  requestAnimationFrame(() => { const channel = new MessageChannel(); channel.port1.onmessage = () => show(name, `${ms(performance.now())} (drawn ${ms(asked)})`); channel.port2.postMessage(0); });
}
async function took(name, work) {
  if (!on) return work();
  const start = performance.now(), result = await work();
  show(name, `took ${ms(performance.now() - start)}, until ${ms(performance.now())}`);
  return result;
}
function tookNow(name, work) {
  if (!on) return work();
  const start = performance.now(), result = work();
  show(name, `took ${ms(performance.now() - start)}, until ${ms(performance.now())}`);
  return result;
}

return {shown,took,tookNow};})();
const {pinch,keyboardSpace,pointer,apple,keyboardOpen,fitWindow,followKeyboard}=(()=>{
// The app is exactly as tall as the screen, in CSS alone (100dvh). Only the on-screen keyboard
// needs a measurement: it covers the page without making it shorter.
//
// visualViewport.scale is not used: with a page zoom chosen in the iPhone's Safari settings it
// reads 1.25 at rest, and a height multiplied by it pushes the app off the screen. How much
// narrower the view is than the page gives the pinch alone, whatever the page zoom.
const pinch = (view, pageWidth) => { const by = pageWidth / view.width; return by > 1.02 ? by : 1; };

function keyboardSpace(view, pageWidth, typing) {
  if (!view || !typing) return null;
  const by = pinch(view, pageWidth);
  // iPhone slides the page up when the keyboard opens; follow it, so the header stays in view.
  return { height: view.height * by, top: by === 1 ? Math.max(0, view.offsetTop) : 0 };
}

// To look at the keyboard layout on a computer: ?keyboard=320 leaves that much of the window
// uncovered while writing, as on a phone.
const uncovered = Number(new URLSearchParams(location.search).get('keyboard'));
const pointer = uncovered ? { matches: true } : matchMedia('(pointer:coarse)');
// An iPad says it is a Mac, but a Mac has no touch screen.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
// On the screen, that is: with a separate keyboard only a low bar of the phone's own is there.
function keyboardOpen() {
  const seen = window.visualViewport, page = document.documentElement;
  return !!uncovered || !!seen && page.clientHeight - seen.height * pinch(seen, page.clientWidth) > 120;
}
const view = () => uncovered && writing ? { width: document.documentElement.clientWidth, height: uncovered, offsetTop: 0 } : window.visualViewport;

// Writing counts as going on for a moment after the field is left, so that what follows from the
// keyboard closing happens in one step.
let writing = false, leaving;
const inField = () => !!document.activeElement?.matches('textarea,input:not([type=range],[type=file])');

function fitWindow() {
  const root = document.documentElement, space = keyboardSpace(view(), root.clientWidth, writing);
  for (const [name, value] of [['--typing-height', space?.height], ['--typing-top', space?.top]]) {
    if (value === undefined) root.style.removeProperty(name); else root.style.setProperty(name, `${value}px`);
  }
}

function followKeyboard() {
  window.visualViewport?.addEventListener('resize', fitWindow); window.visualViewport?.addEventListener('scroll', fitWindow);
  addEventListener('resize', fitWindow);
  document.addEventListener('focusin', () => { if (inField()) { clearTimeout(leaving); writing = true; } fitWindow(); });
  document.addEventListener('focusout', () => {
    clearTimeout(leaving);
    leaving = setTimeout(() => {
      if (inField()) return;
      writing = false;
      fitWindow();
      // iPhone can leave the page slid up after the keyboard has gone.
      if (scrollX || scrollY) scrollTo(0, 0);
    }, 150);
  });
  document.addEventListener('visibilitychange', fitWindow); addEventListener('pageshow', fitWindow);
  writing = inField();
  fitWindow();
}

return {pinch,keyboardSpace,pointer,apple,keyboardOpen,fitWindow,followKeyboard};})();
const {createChoices}=(()=>{
// With a separate keyboard, an iPhone or iPad floats the choices for the word being typed under
// that word, on glass. In the phone's dark mode they are white, and a page has no say in it:
// color-scheme and theme-color change neither this nor the keyboard. White on glass over paper can't
// be read, so while a word is being typed there is a dark strip across the paper behind them.
//
// To take it back: remove this file, #choices in style.css, and "choices" in editor.js.

// In the phone's points, measured on an iPhone: how tall the choices are, the clear space asked for
// above them, what the phone's own bar takes at the bottom of the screen, and what shows around them.
const TALL = 45, CLEAR = 6, FOOT = 60, AROUND = 4;
// Between two words the strip stays, so that it does not come and go with every word.
const REST = 1200;

function createChoices(node, text) {
  const dark = matchMedia('(prefers-color-scheme:dark)'), measure = document.createElement('canvas').getContext('2d');
  let shown = false, timer = 0, top = 0;
  const wanted = () => apple && dark.matches && !keyboardOpen();
  // A page zoom makes a point of the phone smaller than a px of the page.
  const point = () => 1 / (window.visualViewport?.scale || 1);

  function hide() { clearTimeout(timer); timer = 0; shown = false; node.classList.remove('shown'); text.style.transform = ''; }

  // box is the word on the screen, with its underline; middle is the middle of its line, or of
  // nothing in 直書. Where the phone puts the choices depends on the invisible text in the field.
  function follow(box, middle, typing) {
    if (typing ? !wanted() : !shown) { if (shown) hide(); return; }
    const pt = point(), size = parseFloat(text.style.fontSize);
    measure.font = `400 100px ${text.style.fontFamily}`;
    const ink = measure.measureText('s'), line = ((ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent) / 100 || 1) * size / 2;
    const low = middle === undefined ? box.bottom : middle + line, high = middle === undefined ? box.top : middle - line;
    // Moving the invisible field down moves the choices away from the word.
    const shift = Math.max(0, box.bottom + CLEAR * pt - low), end = low + shift + TALL * pt;
    const above = end > document.documentElement.clientHeight - FOOT * pt && high - TALL * pt > 0;
    let from = above ? high - (TALL + AROUND) * pt : box.bottom + 1;
    const to = above ? box.top - 1 : end + AROUND * pt;
    if (!typing) from = Math.max(from, top);
    top = from;
    node.style.top = `${from}px`; node.style.height = `${to - (above ? from : box.bottom + 1)}px`;
    text.style.transform = typing && !above ? `translateY(${shift}px)` : '';
    shown = true;
    node.classList.add('shown');
    if (typing) { clearTimeout(timer); timer = 0; } else if (!timer) timer = setTimeout(hide, REST);
  }
  // The room to keep under the line being written.
  const room = () => shown ? (CLEAR + TALL + FOOT + 2 * AROUND) * point() : 0;
  return { follow, hide, room };
}

return {createChoices};})();
const {PICTURE_SCALE,fingerprint,readLastPage,keepLastPage}=(()=>{
// A picture of the writing as it was last drawn, without the paper, kept on this device only, so
// that the next opening shows it at once, before its font has been read and unpacked. It carries a
// fingerprint of everything it was drawn from; when the page differs in any way, it is not shown.
const CACHE = 'inkstone-last-page-v1', ADDRESS = `${'/ChineseEditor/'}last-page`;
// Raise this when the same page would be drawn differently.
const DRAWING = 3;
const PICTURE_SCALE = 1.5;

function fingerprint(page) {
  const text = JSON.stringify([DRAWING, page]);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const n = text.charCodeAt(i);
    a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

async function readLastPage(key) {
  try {
    const hit = await (await caches.open(CACHE)).match(ADDRESS);
    return hit?.headers.get('X-Page') === key ? await createImageBitmap(await hit.blob()) : null;
  } catch { return null; }
}

// True when it was kept. Failing is harmless: the next opening draws the page from its font.
async function keepLastPage(key, draw, width, height) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = Math.round(width * PICTURE_SCALE); canvas.height = Math.round(height * PICTURE_SCALE);
  c.scale(PICTURE_SCALE, PICTURE_SCALE);
  draw(c);
  try {
    const picture = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!picture) return false;
    await (await caches.open(CACHE)).put(ADDRESS, new Response(picture, { headers: { 'Content-Type': 'image/png', 'X-Page': key } }));
    return true;
  } catch { return false; }
  finally { canvas.width = canvas.height = 0; }
}

return {PICTURE_SCALE,fingerprint,readLastPage,keepLastPage};})();
const {readTable,loadTable,tableReady,toTraditional,carryKept}=(()=>{
// The six master fonts hold Traditional characters, so with them Simplified writing is shown and
// exported in Traditional. Only what is drawn changes: the text itself stays as it was typed, and
// every character becomes exactly one, so caret, selection and lines stay true.
// The table comes from OpenCC (licenses/opencc.txt); scripts/build-traditional-table.py makes it
// and picks, for each character, the form that the fonts have.
const tableAddress = () => `${'/ChineseEditor/'}traditional/s2t-dcc7dae2.txt`;
let table = null, loading = null;

function readTable(text) {
  const [pairs, both, shared, list] = text.split('\n'), chars = new Map(), phrases = new Map(), longest = new Map();
  const each = [...pairs];
  for (let i = 0; i < each.length; i += 2) chars.set(each[i], each[i + 1]);
  for (const entry of list.split('.')) {
    const [from, to] = entry.split(',');
    if (!from) continue;
    phrases.set(from, to || [...from].map(c => chars.get(c) || c).join(''));
    longest.set(from[0], Math.max(longest.get(from[0]) || 0, from.length));
  }
  // Characters that are written in one way of writing only tell which one a paragraph is in.
  const everyday = new Set(both), simplified = new Set([...chars.keys()].filter(c => !everyday.has(c)));
  const traditional = new Set([...chars.values()].filter(c => !chars.has(c))); for (const c of shared) traditional.delete(c);
  return { chars, phrases, longest, simplified, traditional };
}
// Resolves to false when it can't be had; asking again soon after gives the same answer.
function loadTable() {
  if (!loading) loading = fetch(tableAddress()).then(r => { if (!r.ok) throw new Error('table'); return r.text(); })
    .then(text => { table = readTable(text); return true; })
    .catch(() => { setTimeout(() => { loading = null; }, 5000); return false; });
  return loading;
}
const tableReady = () => !!table;

const count = (text, set) => { let n = 0; for (const c of text) if (set.has(c)) n++; return n; };
// kept: places whose character stays as typed; busy: a word still being composed, [from, to].
function toTraditional(text, { kept = [], busy = null, using = table } = {}) {
  if (!using) return text;
  const { chars, phrases, longest, simplified, traditional } = using, stay = new Set(kept);
  const lean = part => Math.sign(count(part, simplified) - count(part, traditional)), whole = lean(text);
  let start = 0;
  return text.split('\n').map(part => {
    const from = start, way = lean(part) || whole;
    start += part.length + 1;
    let out = '';
    for (let i = 0; i < part.length;) {
      if (busy && from + i >= busy[0] && from + i < busy[1]) { out += part[i++]; continue; }
      const room = busy && from + i < busy[0] ? Math.min(part.length, busy[0] - from) - i : part.length - i;
      let size = Math.min(longest.get(part[i]) || 0, room), found;
      for (; size > 1; size--) if (found = phrases.get(part.slice(i, i + size))) break;
      if (!found) { const c = String.fromCodePoint(part.codePointAt(i)); size = c.length; found = chars.get(c) || c; if (found.length !== size) found = c; }
      for (let n = 0; n < size; n++) {
        // In Traditional writing 后, 里 or 干 are words of their own; only what can't be Traditional changes.
        const same = stay.has(from + i + n) || way < 0 && size > 1 && !simplified.has(part[i + n]) || way < 0 && size === 1 && !simplified.has(part[i]);
        out += same ? part[i + n] : found[n];
      }
      i += size;
    }
    return out;
  }).join('\n');
}

// A character typed again in the place of one that was changed is meant as typed: it is kept.
// Returns the places to keep after an edit, and what was just taken away, for the next edit.
function carryKept(kept, before, after, caret, removed, shownBefore) {
  const grown = after.length - before.length;
  let first = 0;
  const limit = Math.min(before.length, after.length, caret, caret - grown);
  while (first < limit && before[first] === after[first]) first++;
  let last = 0;
  while (last < Math.min(before.length, after.length) - first && before[before.length - 1 - last] === after[after.length - 1 - last]) last++;
  const gone = before.slice(first, before.length - last), came = after.slice(first, after.length - last);
  const next = kept.filter(at => at < first).concat(kept.filter(at => at >= before.length - last).map(at => at + grown));
  if (!came && gone.length === 1) return { kept: next, removed: shownBefore[first] !== gone ? { at: first, char: gone } : null };
  const again = removed && (gone.length ? null : removed) || (gone.length === 1 && shownBefore[first] !== gone ? { at: first, char: gone } : null);
  if (again && again.at === first && came === again.char) return { kept: [...next, first].sort((a, b) => a - b), removed: null };
  return { kept: next, removed: null };
}

return {readTable,loadTable,tableReady,toTraditional,carryKept};})();
const {fontName}=(()=>{
// Read a font's own display name (Chinese first) from its OpenType name table.
// WOFF2 is Brotli-compressed, which browsers do not expose, so it keeps its file name.
async function nameTable(buffer) {
  const view = new DataView(buffer), signature = view.getUint32(0);
  const woff = signature === 0x774f4646;
  if (!woff && ![0x00010000, 0x4f54544f, 0x74727565].includes(signature)) return null;
  const count = view.getUint16(woff ? 12 : 4);
  for (let i = 0; i < count; i++) {
    const entry = woff ? 44 + i * 20 : 12 + i * 16;
    if (view.getUint32(entry) !== 0x6e616d65) continue;
    const offset = view.getUint32(entry + (woff ? 4 : 8));
    const stored = view.getUint32(entry + (woff ? 8 : 12));
    const bytes = buffer.slice(offset, offset + stored);
    if (!woff || stored === view.getUint32(entry + 12)) return bytes;
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  }
  return null;
}

async function fontName(buffer, fallback) {
  try {
    const table = await nameTable(buffer);
    if (!table) return fallback;
    const view = new DataView(table), count = view.getUint16(2), strings = view.getUint16(4);
    const languages = [0x0404, 0x0c04, 0x1404, 0x0804, 0x1004, 0x0409];
    let best = fallback, bestRank = Infinity;
    for (let i = 0; i < count; i++) {
      const record = 6 + i * 12;
      if (view.getUint16(record) !== 3) continue;
      const language = languages.indexOf(view.getUint16(record + 4));
      const kind = [4, 1].indexOf(view.getUint16(record + 6));
      if (language < 0 || kind < 0) continue;
      const start = strings + view.getUint16(record + 10), length = view.getUint16(record + 8);
      const text = new TextDecoder('utf-16be').decode(new Uint8Array(table, start, length)).replace(/[\u0000-\u001f]/g, '').trim();
      const rank = language * 2 + kind;
      if (text && rank < bestRank) { best = text; bestRank = rank; }
    }
    return best;
  } catch { return fallback; }
}

return {fontName};})();
const {MASTERS}=(()=>{
// The six calligraphy master fonts, version 2.9, from github.com/stanleywoosweeleong/Chinesemasterfonts.
// file: full WOFF2 in public/masters, named by content. copies: size and SHA-256 of the published TTF and WOFF2,
// to recognise a copy someone added by hand. sample: the name alone, so the font panel needs no download.
const MASTERS = [
  {"id": "master-yan", "name": "顏真卿書體", "short": "顏真卿", "file": "YanZhenqing-Master-e6330724.woff2", "bytes": 4197224, "copies": {"9331344": "f33f3b300b5024eb1cc1914d3a2f0d09f0301f78c37e8d1af841362e9e144bf1", "4197224": "e63307247b19bf6e1b2d5c73b2a902f1ad9e03443b2f180d3674a485f9f5c7a9"}, "sample": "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"},
  {"id": "master-ou", "name": "歐陽詢書體", "short": "歐陽詢", "file": "OuyangXun-Master-d46c90d7.woff2", "bytes": 4131884, "copies": {"9347920": "1d5402c0ff0667bdf94c8d6cac0ce3520c513b4ecb3deb7b36438802dc81393a", "4131884": "d46c90d7f999871d431c8e0c650820c4327eafeffe985923aea586782541f004"}, "sample": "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"},
  {"id": "master-liu", "name": "柳公權書體", "short": "柳公權", "file": "LiuGongquan-Master-62148a83.woff2", "bytes": 4152304, "copies": {"9308480": "d8906259c5340da32b779b171591089ba636ef49b1c66b645ecfa09d0bd782f2", "4152304": "62148a835f1998e9cac3fa93c7709b749146dd05bc4711b3ac8eabafe7fdca34"}, "sample": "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"},
  {"id": "master-zhao", "name": "趙孟頫書體", "short": "趙孟頫", "file": "ZhaoMengfu-Master-cf3ce756.woff2", "bytes": 3976040, "copies": {"8843312": "14e6e1ebda7a5246bb880ebac204be977ac7555cafeb4774db8e56cb6558c64f", "3976040": "cf3ce7562f28428226247291a20a2d4011bbb5a16cd7a7dc663f5756bcd5d7f3"}, "sample": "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"},
  {"id": "master-wang", "name": "王羲之書體", "short": "王羲之", "file": "WangXizhi-Master-dc30e6e4.woff2", "bytes": 4122440, "copies": {"9224936": "237224774e5ed5ebab28af4269ad28bc6432af20b35e6f74351d9bbb039f7aa7", "4122440": "dc30e6e4fd5ce64953af569b65ada39529ad250d920ba9bb5865e0bd7c1fb150"}, "sample": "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"},
  {"id": "master-su", "name": "蘇軾書體", "short": "蘇軾", "file": "SuShi-Master-5ba3d519.woff2", "bytes": 4041648, "copies": {"8752460": "622c12dd20b60571fe3e9f4f57cd44232426c1a82ca70d62dd064cd12bca0378", "4041648": "5ba3d519c1dd2c457f2dde56e05736e8acae3514717791285210730adbcb6f4c"}, "sample": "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"},
];

return {MASTERS};})();
const {masters}=(()=>{

// Each master font is about 4 MB. They are kept in a cache of their own, apart from
// the app's release cache, so the app opens and updates without waiting for them and
// a new release never downloads them again.
const CACHE = 'inkstone-master-fonts-v1';
const address = master => `${'/ChineseEditor/'}masters/${master.file}`;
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

const masters = {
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

return {masters};})();
const {FALLBACK,createFonts}=(()=>{

const LIMIT = 40 * 1024 * 1024;
const FALLBACK = 'Noto Serif SC';
const ALIASES = 'inkstone-font-aliases';
const builtIn = new Map([[FALLBACK, '思源宋體'], ['Noto Sans SC', '思源黑體']]);

// Imported fonts live in the same IndexedDB store as earlier releases. Only the
// font in use is read at start; the rest are read when the font panel opens.
function createFonts() {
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

return {FALLBACK,createFonts};})();
const {openPages}=(()=>{
const KEY = 'inkstone-pages-v1';
function openPages(initial) {
 let library;
 try {
  const stored=JSON.parse(localStorage.getItem(KEY)||'null');
  if(stored?.pages?.length && stored.pages.every(p=>typeof p.id==='string' && p.data && typeof p.data.text==='string'))library=stored;
 } catch {}
 if(!library){const id=crypto.randomUUID();library={active:id,pages:[{id,data:{...initial},updated:Date.now()}]};}
 if(!library.pages.some(p=>p.id===library.active))library.active=library.pages[0].id;
 function fresh(){try{const stored=JSON.parse(localStorage.getItem(KEY)||'null');if(stored?.pages?.length)return stored;}catch{}return library;}
 function commit(next){localStorage.setItem(KEY,JSON.stringify(next));library=next;}
 return {
  current:()=>({...library.pages.find(p=>p.id===library.active).data}),
  list:()=>library.pages.map(p=>({...p,active:p.id===library.active})),
  save(data){commit({...library,pages:fresh().pages.map(p=>p.id===library.active?{...p,data:{...data},updated:Date.now()}:p)});},
  create(data){const id=crypto.randomUUID();commit({...library,active:id,pages:[...fresh().pages,{id,data:{...data},updated:Date.now()}]});},
  select(id){if(library.pages.some(p=>p.id===id))commit({...library,active:id});},
  remove(id){const pages=fresh().pages.filter(p=>p.id!==id);if(!pages.length)throw new Error('請至少保留一頁。');commit({...library,pages,active:library.active===id?pages[0].id:library.active});}
 };
}

return {openPages};})();
const {initializeOffline}=(()=>{
// Returns a function that takes the state of the built-in fonts: offline use is announced only
// once they are saved too.
function initializeOffline(settings, beforeReload=()=>true,settled=Promise.resolve()) {
 const section=document.createElement('section');
 section.innerHTML='<h3>離線使用</h3><p class="hint" id="offline-status" role="status">正在準備離線使用…</p><p class="hint" id="install-hint">安裝到手機：按瀏覽器的「分享」或選單，再選「加入主畫面」。</p>';
 if(matchMedia('(display-mode:standalone)').matches||navigator.standalone||!matchMedia('(pointer:coarse)').matches)section.querySelector('#install-hint').remove();
 settings.append(section);
 const status=section.querySelector('#offline-status');
 if(!('serviceWorker' in navigator)||!true){status.textContent='正式版本支援離線使用。';return ()=>{};}
 const lines={saved:'可離線使用，已啟用自動更新。',saving:'正在準備離線使用…',waiting:'離線設定尚未完成，連線後會再試一次。',full:'裝置空間不足，部分字型需連線使用。',thrifty:'可離線使用，書法字型在選用時下載。'};
 // A newer release that is downloading, waiting or failing never changes the message: the saved
 // one still works offline.
 let appReady=false,fontState='saving',firstSave=lines.saving;
 const tell=()=>{status.textContent=appReady?lines[fontState]:firstSave;};
 // Not inside register(): the browser keeps that waiting while a newer release downloads.
 navigator.serviceWorker.ready.then(()=>{appReady=true;tell();});
 // A newer release is installed quietly and never reloads the page in front of anyone. Once the app
 // is out of sight it takes over, without a reload, and the next opening uses it: what this page
 // still needs is in the release before it, which is kept. A computer window can stay open for
 // days, so after five minutes out of sight it starts again by itself, if nothing is open or unsaved.
 let composing=false,registration,away;
 const phone=matchMedia('(pointer:coarse)').matches;
 document.addEventListener('compositionstart',()=>{composing=true;});
 document.addEventListener('compositionend',()=>{composing=false;});
 let replaced=false;const started=navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(started)replaced=true;});
 const takeOver=()=>{if(registration?.waiting&&!composing&&beforeReload())registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});};
 const restart=()=>{if(replaced&&document.visibilityState==='hidden'&&!composing&&!document.querySelector('dialog[open]')&&beforeReload())location.reload();};
 document.addEventListener('visibilitychange',()=>{
  clearTimeout(away);
  if(document.visibilityState==='hidden'){takeOver();if(!phone)away=setTimeout(()=>{takeOver();setTimeout(restart,2000);},300000);}
 });
 const watch=worker=>worker?.addEventListener('statechange',()=>{
  if(worker.state==='installed'&&document.visibilityState==='hidden')setTimeout(takeOver,0);
  if(worker.state==='redundant'){firstSave=lines.waiting;tell();}
 });
 const join=()=>navigator.serviceWorker.register(`${'/ChineseEditor/'}sw.js`,{scope:'/ChineseEditor/',updateViaCache:'none'}).then(reg=>{
  if(reg===registration)return;
  registration=reg;
  watch(reg.installing);reg.addEventListener('updatefound',()=>{firstSave=lines.saving;tell();watch(reg.installing);});
 }).catch(()=>{firstSave='目前無法設定離線使用，連線時仍可繼續書寫。';tell();});
 // A first save that failed starts again here; later this looks for a newer release.
 const check=()=>{if(document.visibilityState!=='visible')return;if(appReady)registration?.update().catch(()=>{});else join();};
 window.addEventListener('online',check);document.addEventListener('visibilitychange',check);
 setInterval(check,300000);// Downloading, even looking for, a newer release waits until the page is on the screen.
 settled.then(join).then(check);
 return state=>{fontState=state;tell();};
}

return {initializeOffline};})();
const {graphemes,VERTICAL_FORMS,fontStack,WEIGHTS,layoutText,spill,paintText,lineAt,caretBox,indexAt,rangeBoxes,step}=(()=>{
const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
const graphemes = text => Array.from(segmenter.segment(text), item => item.segment);

const punct = {'，':'︐','。':'︒','、':'︑','：':'︓','；':'︔','！':'︕','？':'︖','（':'︵','）':'︶','「':'﹁','」':'﹂','『':'﹃','』':'﹄','—':'︱','…':'︙'};
const VERTICAL_FORMS = Object.values(punct).join('');
const fontStack = font => `"${font}", "Noto Serif SC", serif`;
// Text past the end of the page is laid out too, so it can be seen and removed.
const SPARE_PAGES = 2;

// The fonts come in one thickness, so 粗細 draws round the edge of each stroke too, in proportion
// to the size. At the end of the slider 愛 and 靈 are still open; much further and they fill in.
const WEIGHTS = 10;
const THICKEST = .03;
function put(c, edge, text, x, y) {
  c.fillText(text, x, y);
  if (edge) c.strokeText(text, x, y);
}

// Imported and calligraphy fonts often have no vertical punctuation, which would bring in marks
// from another typeface. Turn or move the font's own marks instead.
function paintOwnMark(c, edge, char, x, y) {
  if ('（）「」『』—…'.includes(char)) {
    c.save(); c.translate(x, y); c.rotate(Math.PI / 2); put(c, edge, char, 0, 0); c.restore();
    return;
  }
  const ink = c.measureText(char);
  const dx = (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2;
  const dy = (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2;
  // A comma or stop low on the left moves to the upper right; a centred one stays put.
  if ('，。、'.includes(char)) put(c, edge, char, x - 2 * dx, y - 2 * dy);
  // ：；！？ stay upright, centred in the column.
  else put(c, edge, char, x - dx, y);
}

const prepare = (c, layout) => {
  c.font = `400 ${layout.size}px ${fontStack(layout.font)}`;
  c.textBaseline = 'middle';
  c.textAlign = layout.vertical ? 'center' : 'left';
  c.fontKerning = 'normal';
  if ('letterSpacing' in c) c.letterSpacing = layout.vertical ? '0px' : `${layout.gap}px`;
};

// The one layout: the screen, the caret and the exported picture all follow it.
// Canvas does not expose OpenType vertical advances. Use upright em cells for
// vertical Chinese; horizontal runs use the selected font's real shaping metrics.
// c is kept for measuring, so give it a context that nothing else draws on.
function layoutText(c, state, width, height) {
  const size = Number(state.fontSize), pitch = size * Number(state.spacing), margin = state.margin;
  const vertical = state.orientation === 'vertical';
  const gap = size * Number(vertical ? state.verticalSpacing : state.horizontalSpacing);
  const inline = (vertical ? height : width) - 2 * margin, block = (vertical ? width : height) - 2 * margin;
  const layout = { font: state.font, ink: state.ink, weight: Number(state.weight) || 0, size, pitch, margin, vertical, gap, width, height, inline, lines: [], overflow: 0 };
  prepare(c, layout);
  // Width up to the end of the text, its last gap included. Older browsers add the gaps by hand.
  const spaced = 'letterSpacing' in c;
  layout.measure = text => vertical ? graphemes(text).length * (size + gap) : c.measureText(text).width + (spaced ? 0 : graphemes(text).length * gap);
  layout.perLine = Math.max(1, Math.floor((inline - size) / (size + gap) + 1e-6) + 1);
  layout.pageLines = Math.max(0, Math.floor((block - size) / pitch + 1e-6) + 1);
  const limit = layout.pageLines * (1 + SPARE_PAGES);
  let index = 0;
  for (const [paragraph, text] of state.text.split('\n').entries()) {
    const align = state.aligns?.[paragraph] || 'start';
    const add = (start, run) => {
      const row = layout.lines.length, room = inline - (run ? layout.measure(run) - gap : 0);
      layout.lines.push({ start, end: start + run.length, text: run, row, paragraph, align, over: row >= layout.pageLines, offset: align === 'center' ? room / 2 : align === 'end' ? room : 0 });
    };
    let run = '', count = 0, start = index;
    for (const char of graphemes(text)) {
      if (layout.lines.length >= limit) break;
      if (vertical ? count >= layout.perLine : run && layout.measure(run + char) - gap > inline) { add(start, run); start += run.length; run = ''; count = 0; }
      run += char; count++;
    }
    if (layout.lines.length >= limit) break;
    add(start, run);
    index += text.length + 1;
  }
  const over = layout.lines[layout.pageLines];
  // Empty lines alone past the end do not fill the page.
  if (over) layout.overflow = graphemes(state.text.slice(over.start).replace(/\s/g, '')).length;
  return layout;
}
// How far the lines reach past the page's left (vertical) or lower edge.
const spill = layout => layout.lines.length > layout.pageLines ? Math.max(0, layout.lines.length * layout.pitch + 2 * layout.margin - (layout.vertical ? layout.width : layout.height)) : 0;

const across = (layout, line) => layout.margin + layout.size / 2 + line.row * layout.pitch;

function paintText(c, layout) {
  prepare(c, layout);
  const edge = layout.size * THICKEST * Math.min(WEIGHTS, layout.weight) / WEIGHTS;
  if (edge) { c.lineWidth = edge; c.lineJoin = c.lineCap = 'round'; }
  const ownMarks = /^(custom|master)-/.test(layout.font);
  for (const line of layout.lines) {
    c.fillStyle = c.strokeStyle = line.over ? '#a5402a' : layout.ink;
    const begin = layout.margin + line.offset, middle = across(layout, line);
    if (layout.vertical) {
      const x = layout.width - middle;
      let y = begin + layout.size / 2;
      for (const char of graphemes(line.text)) {
        if (ownMarks && punct[char]) paintOwnMark(c, edge, char, x, y);
        else put(c, edge, punct[char] || char, x, y);
        y += layout.size + layout.gap;
      }
    } else if ('letterSpacing' in c || layout.gap === 0) put(c, edge, line.text, begin, middle);
    else {
      let prefix = '';
      for (const char of graphemes(line.text)) { put(c, edge, char, begin + layout.measure(prefix), middle); prefix += char; }
    }
  }
}

// Caret geometry. hint picks the line when an index ends one line and starts the next.
function lineAt(layout, index, hint) {
  const hinted = layout.lines[hint];
  if (hinted && index >= hinted.start && index <= hinted.end) return hinted;
  return layout.lines.findLast(line => line.start <= index) || layout.lines[0];
}
function along(layout, line, index) {
  const before = line.text.slice(0, Math.max(0, index - line.start)), begin = layout.margin + line.offset;
  return before ? begin - layout.gap / 2 + layout.measure(before) : begin;
}
function caretBox(layout, index, hint) {
  const line = lineAt(layout, index, hint), at = along(layout, line, index), middle = across(layout, line), half = layout.size * .55;
  return layout.vertical ? { x: layout.width - middle - half, y: at, width: 2 * half, height: 0 } : { x: at, y: middle - half, width: 0, height: 2 * half };
}
function indexAt(layout, x, y) {
  const block = layout.vertical ? layout.width - x : y, inline = layout.vertical ? y : x;
  const row = Math.round((block - layout.margin - layout.size / 2) / layout.pitch);
  const line = layout.lines[Math.max(0, Math.min(layout.lines.length - 1, row))];
  let index = line.start, best = Infinity, at = line.start;
  for (const char of ['', ...graphemes(line.text)]) {
    at += char.length;
    const distance = Math.abs(along(layout, line, at) - inline);
    if (distance > best) break;
    best = distance; index = at;
  }
  return { index, row: line.row, paragraph: line.paragraph };
}
function rangeBoxes(layout, from, to) {
  return layout.lines.filter(line => line.start < to && (line.end > from || (line.text === '' && line.start >= from))).map(line => {
    const start = along(layout, line, Math.max(from, line.start)), end = along(layout, line, Math.min(to, line.end));
    const length = Math.max(end - start, line.text ? 0 : layout.size * .3), middle = across(layout, line), half = layout.size * .6;
    return layout.vertical ? { x: layout.width - middle - half, y: start, width: 2 * half, height: length } : { x: start, y: middle - half, width: length, height: 2 * half };
  });
}
// Where an arrow key, Home or End leads; undefined when the key is not one of them.
function step(layout, index, hint, key) {
  const line = lineAt(layout, index, hint);
  const move = (layout.vertical ? { ArrowDown: 'next', ArrowUp: 'previous', ArrowLeft: 1, ArrowRight: -1, Home: 'start', End: 'end' } : { ArrowRight: 'next', ArrowLeft: 'previous', ArrowDown: 1, ArrowUp: -1, Home: 'start', End: 'end' })[key];
  if (move === undefined) return undefined;
  if (move === 'start') return { index: line.start, row: line.row };
  if (move === 'end') return { index: line.end, row: line.row };
  if (move === 'next') {
    if (index < line.end) return { index: index + graphemes(line.text.slice(index - line.start))[0].length };
    const next = layout.lines[line.row + 1];
    return { index: !next ? index : next.start === index ? index + (graphemes(next.text)[0] || '').length : next.start };
  }
  if (move === 'previous') {
    if (index > line.start) return { index: index - graphemes(line.text.slice(0, index - line.start)).at(-1).length };
    const previous = layout.lines[line.row - 1];
    return { index: !previous ? index : previous.end === index ? index - (graphemes(previous.text).at(-1) || '').length : previous.end };
  }
  const target = layout.lines[line.row + move];
  if (!target) return { index: move < 0 ? line.start : line.end, row: line.row };
  const at = along(layout, line, index), middle = across(layout, target);
  return layout.vertical ? indexAt(layout, layout.width - middle, at) : indexAt(layout, at, middle);
}

return {graphemes,VERTICAL_FORMS,fontStack,WEIGHTS,layoutText,spill,paintText,lineAt,caretBox,indexAt,rangeBoxes,step};})();
const {carryAligns,setAligns}=(()=>{
// Alignment belongs to a paragraph: state.aligns[n] is 'start', 'center' or 'end'; a missing one is 'start'.
const breaks = text => text.split('\n').length - 1;
const trim = aligns => aligns.slice(0, aligns.findLastIndex(align => align !== 'start') + 1);

// After an edit, paragraphs before and after the change keep their alignment, and new ones
// continue the paragraph they were typed in. The caret tells which of two equal breaks is new.
function carryAligns(aligns, before, after, caret) {
  const shared = Math.min(before.length, after.length), same = n => before[before.length - 1 - n] === after[after.length - 1 - n];
  let head = 0, tail = 0;
  while (tail < Math.min(shared, after.length - caret) && same(tail)) tail++;
  while (head < shared - tail && before[head] === after[head]) head++;
  while (tail < shared - head && same(tail)) tail++;
  const first = breaks(before.slice(0, head)), last = breaks(before.slice(before.length - tail)), was = breaks(before) + 1, now = breaks(after) + 1;
  return trim(Array.from({ length: now }, (_, n) => aligns[n <= first ? n : n >= now - last ? was - now + n : first] || 'start'));
}
function setAligns(aligns, from, to, align) {
  return trim(Array.from({ length: Math.max(aligns.length, to + 1) }, (_, n) => n >= from && n <= to ? align : aligns[n] || 'start'));
}

return {carryAligns,setAligns};})();
const {createEditor}=(()=>{

const words = new Intl.Segmenter('zh', { granularity: 'word' });

// Length of the textarea's lines; half a cell to spare keeps rounding from breaking a column early.
const span = ({ vertical, perLine, size, gap, inline }) => vertical ? (perLine + .5) * (size + gap) : inline + gap + .25;

// Writing straight on the paper. The textarea lies over the paper with invisible text and
// takes the typing, input methods, clipboard and undo; what is seen (writing, caret and
// selection) is drawn from the same layout as the exported picture.
function createEditor({ text, sheet, stage, workspace, caret, marks, choices: strip }, { onZoom, onMove, onCommit }) {
  let layout, scale = 1, zoomed = false, row, known = -1, composing = null, frame = 0;
  const touch = pointer, choices = createChoices(strip, text);
  const focused = () => document.activeElement === text;
  const head = () => text.selectionDirection === 'backward' ? text.selectionStart : text.selectionEnd;
  const place = (node, box) => {
    node.style.left = `${box.x * scale}px`; node.style.top = `${box.y * scale}px`;
    node.style.width = `${box.width * scale}px`; node.style.height = `${box.height * scale}px`;
  };

  function show() {
    if (!layout) return;
    const from = text.selectionStart, to = text.selectionEnd, active = focused();
    if (head() !== known) { known = head(); row = undefined; }
    const range = active && from !== to;
    // Phones tint the selection handles with the caret colour, so it returns for a selection.
    text.style.caretColor = range ? '#394d3b' : 'transparent';
    // An empty page shows its caret before the first tap, so it is clear where writing starts.
    caret.hidden = range || (!active && text.value !== '');
    const box = caretBox(layout, known, row);
    place(caret, layout.vertical ? { ...box, y: box.y - .75 / scale, height: 1.5 / scale } : { ...box, x: box.x - .75 / scale, width: 1.5 / scale });
    const boxes = range ? rangeBoxes(layout, from, to).map(b => [b, 'selected']) : [];
    if (composing) boxes.push(...rangeBoxes(layout, composing.start, composing.start + composing.length).map(b => [b, layout.vertical ? 'composing side' : 'composing']));
    marks.replaceChildren(...boxes.map(([b, name]) => { const mark = document.createElement('i'); mark.className = name; place(mark, b); return mark; }));
    lean(lineAt(layout, known, row).paragraph);
    onMove();
    // The word being typed, or after it the caret.
    if (!active || range && !composing) { choices.hide(); return; }
    const word = composing?.length ? boxes.at(-1)[0] : null, rect = sheet.getBoundingClientRect(), y = n => rect.top + n * scale;
    const at = word || (layout.vertical ? box : { y: box.y + box.height / 2 - layout.size * .6, height: layout.size * 1.2 });
    choices.follow({ top: y(at.y), bottom: y(at.y + at.height) }, layout.vertical ? undefined : y(at.y + at.height / 2), !!word);
  }
  // The textarea can hold one alignment only, so it takes that of the paragraph being written.
  function lean(paragraph) {
    const align = layout.lines.find(line => line.paragraph === paragraph)?.align || 'start', { vertical, margin, inline, gap } = layout;
    const room = inline + gap - span(layout), shift = margin + (align === 'center' ? room / 2 : align === 'end' ? room : 0);
    text.style.textAlign = align;
    text.style[vertical ? 'top' : 'left'] = `${shift * scale}px`;
  }
  function reveal() {
    if (!layout || !focused()) return;
    const c = caretBox(layout, head(), row), s = sheet.getBoundingClientRect(), w = workspace.getBoundingClientRect(), pad = Math.min(48, w.height / 5);
    const left = s.left + c.x * scale, top = s.top + c.y * scale, right = left + c.width * scale, bottom = top + c.height * scale;
    // Beside very large writing the caret can be longer than the room there is; then its middle shows.
    const shift = (from, to, start, end) => to - from > end - start ? (from + to - start - end) / 2 : Math.min(0, from - start) || Math.max(0, to - end);
    workspace.scrollTop += shift(top, bottom, w.top + pad, w.bottom - Math.max(pad, choices.room()));
    workspace.scrollLeft += shift(left, right, w.left + 14, w.right - 14);
  }
  function select(anchor, index, atRow) {
    if (anchor <= index) text.setSelectionRange(anchor, index, 'forward');
    else text.setSelectionRange(index, anchor, 'backward');
    known = index; row = atRow;
    show();
  }
  const hit = e => { const r = sheet.getBoundingClientRect(); return indexAt(layout, (e.clientX - r.left) / scale, (e.clientY - r.top) / scale); };

  // Mouse: place the caret, drag to select, double-click a word, triple-click a paragraph.
  let anchor = null;
  stage.addEventListener('mousedown', e => {
    if (e.button !== 0 || !layout || touch.matches) return;
    const box = workspace.getBoundingClientRect();
    if (e.clientX > box.left + workspace.clientWidth || e.clientY > box.top + workspace.clientHeight) return;
    e.preventDefault();
    text.focus({ preventScroll: true });
    const at = hit(e);
    if (e.detail === 2) {
      const word = [...words.segment(text.value)].find(w => w.index <= at.index && at.index < w.index + w.segment.length);
      if (word && word.segment !== '\n') { select(word.index, word.index + word.segment.length); return; }
    } else if (e.detail > 2) {
      const end = text.value.indexOf('\n', at.index);
      select(text.value.lastIndexOf('\n', at.index - 1) + 1, end < 0 ? text.value.length : end); return;
    }
    anchor = e.shiftKey ? (text.selectionDirection === 'backward' ? text.selectionEnd : text.selectionStart) : at.index;
    select(anchor, at.index, at.row);
  });
  addEventListener('mousemove', e => { if (anchor !== null) { const at = hit(e); select(anchor, at.index, at.row); reveal(); } });
  addEventListener('mouseup', () => { anchor = null; });
  // Before a long press the textarea lines up with the paragraph under the finger.
  stage.addEventListener('touchstart', e => { if (layout && e.touches.length === 1 && text.selectionStart === text.selectionEnd) lean(hit(e.touches[0]).paragraph); }, { passive: true });
  // Touch: a tap places the caret; the phone's own long press, handles and menu stay as they are.
  stage.addEventListener('click', e => {
    if (!touch.matches || !layout || (focused() && text.selectionStart !== text.selectionEnd)) return;
    // A tap beside the paper puts the keyboard away.
    if (!sheet.contains(e.target)) { text.blur(); return; }
    const at = hit(e);
    if (!focused()) text.focus({ preventScroll: true });
    if (at.index !== text.selectionEnd || text.selectionStart !== text.selectionEnd) select(at.index, at.index, at.row);
  });

  text.addEventListener('keydown', e => {
    if (!layout || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    const from = text.selectionStart, to = text.selectionEnd, forward = layout.vertical ? 'ArrowDown' : 'ArrowRight', back = layout.vertical ? 'ArrowUp' : 'ArrowLeft';
    let next;
    if (!e.shiftKey && from !== to && (e.key === forward || e.key === back)) next = { index: e.key === forward ? to : from };
    else next = step(layout, head(), head() === known ? row : undefined, e.key);
    if (!next) return;
    e.preventDefault();
    select(e.shiftKey ? (text.selectionDirection === 'backward' ? to : from) : next.index, next.index, next.row);
    reveal();
  });
  workspace.addEventListener('scroll', () => { if (choices.room()) show(); }, { passive: true });
  text.addEventListener('scroll', () => { text.scrollTop = 0; text.scrollLeft = 0; });
  text.addEventListener('compositionstart', () => { composing = { start: text.selectionStart, length: 0 }; text.classList.toggle('composing', apple); });
  text.addEventListener('compositionupdate', e => { if (composing) composing.length = (e.data || '').length; });
  text.addEventListener('compositionend', () => { composing = null; text.classList.remove('composing'); show(); onCommit(); });
  document.addEventListener('selectionchange', () => { if (focused() && anchor === null) { show(); cancelAnimationFrame(frame); frame = requestAnimationFrame(reveal); } });

  // The paper is enlarged while writing on a phone. It waits until the tap has been handled.
  let zoomTimer = 0;
  const zoom = on => { clearTimeout(zoomTimer); zoomTimer = setTimeout(() => { if (focused() === on) { zoomed = on && touch.matches; onZoom(zoomed); reveal(); } }, on ? 80 : 150); };
  text.addEventListener('focus', () => { show(); zoom(true); });
  text.addEventListener('blur', () => { const unfinished = composing; composing = null; text.classList.remove('composing'); show(); zoom(false); if (unfinished) onCommit(); });

  return {
    reveal, touch: () => touch.matches,
    // The word being composed, as [from, to].
    composing: () => composing && [composing.start, composing.start + composing.length],
    focus: () => text.focus({ preventScroll: true }),
    // First and last paragraph of the selection, or the one with the caret.
    paragraphs: () => [text.selectionStart, text.selectionEnd].map(at => text.value.slice(0, at).split('\n').length - 1),
    // Lay the textarea over the writing, so that input-method windows, selection handles
    // and the phone's menu appear in the right place.
    fit(next, nextScale) {
      layout = next; scale = nextScale;
      const { size, pitch, margin, gap, vertical, width, height, lines } = layout, px = n => `${n * scale}px`, style = text.style;
      style.writingMode = vertical ? 'vertical-rl' : 'horizontal-tb';
      // iPhone enlarges the whole app when a field under 16px is tapped.
      style.fontSize = touch.matches ? `${Math.max(16, size * scale)}px` : px(size);
      style.lineHeight = px(pitch); style.letterSpacing = px(gap);
      const edge = margin + size / 2 - pitch / 2, block = px(Math.max((lines.length + 1) * pitch, (vertical ? width : height) - margin - edge));
      style.width = vertical ? block : px(span(layout)); style.height = vertical ? px(span(layout)) : block;
      style.top = vertical ? '' : px(edge); style.left = vertical ? 'auto' : ''; style.right = vertical ? px(edge) : 'auto';
      text.scrollTop = 0; text.scrollLeft = 0;
      show();
    },
  };
}

return {createEditor};})();
{

const $ = s => document.querySelector(s);
const defaults = {text:'把日子寫成詩\n\n一窗風月，一盞清茶。\n在留白之間，安放日常。\n讓心慢下來，\n聽見文字的聲音。',title:'靜好的午後',orientation:'vertical',paper:'raw',size:'A4',font:FALLBACK,fontSize:48,weight:0,spacing:1.8,horizontalSpacing:0,verticalSpacing:0,margin:80,ink:'#303a32',aligns:[],kept:[]};
// From small print to one character that fills the paper, each step about a twentieth larger.
const SIZES = [];
for (let size = 18; size <= 600; size += size < 40 ? 1 : size < 80 ? 2 : size < 160 ? 5 : size < 300 ? 10 : 20) SIZES.push(size);
const sizeStep = size => SIZES.reduce((best, item, i) => Math.abs(item - size) < Math.abs(SIZES[best] - size) ? i : best, 0);
let state = {...defaults};
try {
  const saved = JSON.parse(localStorage.getItem('inkstone-draft') || '{}');
  Object.assign(state, saved);
  if (saved.text !== undefined && saved.verticalSpacing === undefined) state.verticalSpacing = 0.28;
} catch {}
if (state.title === 'A quiet afternoon') state.title = '靜好的午後';
if (state.title === 'Untitled page') state.title = '未命名作品';
const pages = openPages(state);
const opened = page => ({...defaults, fontSize: 32, ...page, text: page.text.replace(/\r\n?/g, '\n'), aligns: Array.isArray(page.aligns) ? page.aligns : [], kept: Array.isArray(page.kept) ? page.kept : []});
state = opened(pages.current());

const fonts = createFonts();
// Everything the page on the screen is drawn from.
const pageKey = () => fingerprint([state.text, state.kept, state.aligns, fonts.resolve(state.font), state.fontSize, state.weight, state.spacing, state.horizontalSpacing, state.verticalSpacing, state.margin, state.ink, state.orientation, state.paper, state.size]);
const openingKey = pageKey(), lastPage = readLastPage(openingKey);
// Settles once the writing is on the screen: what can wait, waits for it.
let settle; const settled = new Promise(resolve => { settle = resolve; });
setTimeout(settle, 5000);
const chinese = error => /[\u3400-\u9fff]/.test(error?.message || '') ? error.message : '';
const paperName = () => state.size === 'Letter' ? '美式信紙' : 'A4';
const svg = body => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const icons = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  share: svg('<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3"/>'),
  save: svg('<path d="M12 4v11.5M7.5 11l4.5 4.5 4.5-4.5M4.5 16v4h15v-4"/>'),
  // The arrow is the first line of writing; the others follow it.
  vertical: svg('<path d="M18.5 4v16M15.5 17l3 3 3-3M10.5 4v16M4 4v16"/>'),
  horizontal: svg('<path d="M4 5.5h16M17 2.5l3 3-3 3M4 13.5h16M4 20h16"/>'),
  start: svg('<path d="M4 6h16M4 12h10M4 18h13"/>'),
  center: svg('<path d="M4 6h16M7 12h10M5.5 18h13"/>'),
  end: svg('<path d="M4 6h16M10 12h10M7 18h13"/>'),
  whatsapp: svg('<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9.2 9.6c.2 1.9 2.4 4.3 4.6 4.8l1.2-1.2 1.9.9c-.2 1.1-1 1.7-2 1.7-3.4-.3-6.4-3.4-6.7-6.7 0-1 .6-1.8 1.7-2l.9 1.9z" fill="currentColor" stroke="none"/>'),
  settings: svg('<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="9" cy="18" r="2" fill="currentColor"/>'),
};
const panel = (id, title, body) => `<dialog id="${id}-dialog" class="panel" aria-labelledby="${id}-heading"><div class="panel-heading"><h2 id="${id}-heading">${title}</h2><button id="close-${id}" class="close" aria-label="關閉${title}">${icons.close}</button></div><div class="panel-body">${body}</div></dialog>`;
const choice = (attribute, value, label) => `<button data-${attribute}="${value}">${label}</button>`;
const slider = (id, label, min, max, step) => `<div class="range"><label for="${id}" id="${id}-label">${label}</label><output id="${id}-value" for="${id}"></output><input id="${id}" type="range" min="${min}" max="${max}" step="${step}"></div>`;

$('#app').innerHTML = `
<header>
  <button id="pages-button" aria-haspopup="dialog"></button>
  <button id="reset" class="icon" aria-label="新增一頁" title="新增一頁">${icons.plus}</button>
  <span class="gap"></span>
  <button id="settings" class="icon" aria-label="設定" title="設定" aria-haspopup="dialog">${icons.settings}</button>
  <button id="export" class="primary" aria-label="匯出與分享" title="匯出與分享">${icons.save}<span>匯出</span></button>
</header>
<p id="saved" class="notice" role="status"></p>
<p id="overflow" class="notice" role="status"></p>
<p id="font-status" class="notice calm" role="status"></p>
<main>
  <div class="workspace"><div class="stage"><div class="sheet"><canvas id="page" aria-hidden="true"></canvas><div id="marks"></div><textarea id="text" aria-label="書寫內容" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea><div id="caret" hidden></div></div></div></div>
  <div id="choices" aria-hidden="true"></div>
  <div class="bar"><div class="aligning" role="group" aria-label="對齊">${['start', 'center', 'end'].map(align => `<button class="icon" data-align="${align}">${icons[align]}</button>`).join('')}</div><button id="align" class="icon"></button><button id="direction" class="icon"></button></div>
</main>
${panel('pages', '頁面', '<label for="title">作品名稱</label><input id="title" maxlength="80" autocomplete="off"><div id="page-list"></div><p class="hint">清除網站資料會一併移除頁面與字型。</p>')}
${panel('settings', '設定', `
  <section><h3>字型</h3><div id="font-list"></div><button id="import" class="wide">${icons.plus} 加入字型</button><input type="file" id="font-file" accept=".ttf,.otf,.woff,.woff2" multiple hidden></section>
  <section>${slider('fontSize','字級',0,SIZES.length-1,1)}${slider('weight','粗細',0,WEIGHTS,1)}${slider('characterSpacing','字距',-0.1,1,0.01)}<button id="reset-tracking" class="text-button">字距歸零</button>${slider('spacing','行距',1.2,2.8,0.1)}</section>
  <section><h3>墨色</h3><div class="choices">${[['#303a32','松煙綠'],['#202020','濃墨黑'],['#666957','苔蘚綠'],['#80433a','硃砂紅']].map(([c,n]) => `<button class="ink" data-ink="${c}" style="--ink:${c}" aria-label="${n}" title="${n}"><i></i></button>`).join('')}</div></section>
  <section><h3>紙張</h3><div class="choices">${choice('size','A4','A4')}${choice('size','Letter','美式信紙')}</div><div class="choices">${choice('paper','raw','生宣')}${choice('paper','sized','熟宣')}</div></section>`)}
<dialog id="export-dialog" aria-labelledby="export-heading"><div class="panel-heading"><h2 id="export-heading">匯出圖片</h2><button id="close-dialog" class="close" aria-label="關閉匯出">${icons.close}</button></div><div class="panel-body"><div class="export-preview"><div class="export-page"><img id="export-image" alt="將匯出的圖片" hidden></div></div><div class="export-actions"><div class="export-note"><p id="export-details"></p><p id="export-status" role="status"></p></div><div class="choices"><button id="download" class="primary">下載圖片</button><button id="share" class="whatsapp">${icons.whatsapp}用 WhatsApp 或其他軟件分享</button><button id="copy-picture" class="whatsapp">${icons.whatsapp}複製到 WhatsApp</button></div></div></div></dialog>
<div id="drop" aria-hidden="true">放開以加入字型</div>
<div id="toast" role="status"></div>`;

// With a touch screen there is one row, at the top, where neither the keyboard nor anything of the
// phone's own reaches it: the same buttons in the same place, writing or not.
if (pointer.matches) {
  document.documentElement.classList.add('one-row');
  $('#settings').before($('#align'), $('#direction'));
}

// Back to the writing on a computer; on a phone that would bring up the keyboard.
const leave = button => editor.touch() ? button.focus() : editor.focus();

// The ring around a focused button is for the keyboard; iPhone also draws it after a tap.
addEventListener('keydown', () => document.documentElement.classList.add('keys'), true);
addEventListener('pointerdown', () => document.documentElement.classList.remove('keys'), true);

// Panels: one way to open and close; the paper stays in view while styling.
function setupPanel(id, button, { styling = false, open } = {}) {
  const dialog = $(`#${id}-dialog`);
  button.onclick = () => {
    open?.();
    document.body.classList.toggle('styling', styling);
    dialog.showModal();
    button.setAttribute('aria-expanded', 'true');
  };
  button.setAttribute('aria-expanded', 'false');
  $(`#close-${id}`).onclick = () => dialog.close();
  dialog.addEventListener('close', () => { document.body.classList.remove('styling'); button.setAttribute('aria-expanded', 'false'); leave(button); });
  return dialog;
}
document.querySelectorAll('dialog').forEach(dialog => {
  // A drag that starts on a slider and ends outside must not close the panel.
  let pressed = false;
  const outside = e => { const r = dialog.getBoundingClientRect(); return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  dialog.addEventListener('pointerdown', e => { pressed = outside(e); });
  dialog.addEventListener('click', e => { if (pressed && outside(e)) dialog.close(); });
});
const pagesDialog = setupPanel('pages', $('#pages-button'), { open: listPages });
const settingsDialog = setupPanel('settings', $('#settings'), { styling: true, open: openFonts });
$('#share-copy').onclick = async () => {
  const address = $('#share-url').textContent;
  let copied = true;
  try { await navigator.clipboard.writeText(address); }
  catch {
    getSelection().selectAllChildren($('#share-url'));
    try { copied = document.execCommand('copy'); } catch { copied = false; }
  }
  notify(copied ? '已複製連結' : '複製不了，請長按上面的網址。');
};
$('#share-more').onclick = () => {
  const text = new URL($('#share-whatsapp').href).searchParams.get('text').split('\n')[0];
  navigator.share({ title: document.title, text, url: $('#share-url').textContent }).catch(() => {});
};
const fontsSaved = initializeOffline($('#settings-dialog .panel-body'), () => !importing && save(), settled);
// The share box, last in 設定, passes on the app itself; 匯出 passes on the page that was written.
// It takes over the panel; the back chevron returns to the same place in 設定.
const settingsBody = $('#settings-dialog .panel-body'), shareView = $('#share-view');
settingsBody.insertAdjacentHTML('beforeend', `<section><button id="share-app" class="wide">${icons.share}分享軟件</button></section>`);
settingsBody.after(shareView);
$('#settings-heading').insertAdjacentHTML('beforebegin', `<button id="share-back" class="back" aria-label="返回" title="返回" hidden>${icons.back}</button>`);
$('#share-more').hidden = !navigator.share;
let settingsPlace = 0;
function showShare(on) {
  if (on) settingsPlace = settingsBody.scrollTop;
  settingsBody.hidden = on;
  shareView.hidden = $('#share-back').hidden = !on;
  $('#settings-heading').textContent = on ? '分享軟件' : '設定';
  if (on) shareView.scrollTop = 0; else settingsBody.scrollTop = settingsPlace;
}
$('#share-app').onclick = () => { showShare(true); $('#share-back').focus(); };
$('#share-back').onclick = () => { showShare(false); $('#share-app').focus({ preventScroll: true }); };
// Escape, or Back on Android, goes one step at a time.
settingsDialog.addEventListener('cancel', e => { if (!shareView.hidden) { e.preventDefault(); $('#share-back').onclick(); } });
settingsDialog.addEventListener('close', () => { settingsPlace = 0; showShare(false); });

function notify(message) {
  const toast = $('#toast');
  (document.querySelector('dialog[open]') || document.body).append(toast);
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove('show'), 4500);
}

// Saved pages
let prepared = null;
function save() {
  prepared = null;
  let saved = true;
  try {
    pages.save(state);
    try { localStorage.setItem('inkstone-draft', JSON.stringify(state)); } catch {}
  } catch { saved = false; }
  $('#saved').textContent = saved ? '' : '目前無法儲存，請先複製文字備份。';
  update();
  return saved;
}
function pageError() { notify('無法儲存頁面，請先複製文字備份，再檢查裝置儲存空間。'); }
function showState() {
  for (const key of ['title', 'text', 'weight', 'spacing']) $('#' + key).value = state[key];
  $('#fontSize').value = sizeStep(state.fontSize);
}
function loadPage() {
  state = opened(pages.current());
  prepared = null;
  undone.clear();
  startTyped();
  showState();
  update();
  useFont();
}
function listPages() {
  const list = $('#page-list'), all = pages.list();
  list.replaceChildren();
  for (const item of all) {
    const name = item.data.title || '未命名作品';
    const row = document.createElement('div'); row.className = 'row';
    const open = document.createElement('button'); open.className = 'open-page'; open.setAttribute('aria-current', String(item.active));
    const title = document.createElement('strong'); title.textContent = name;
    const excerpt = document.createElement('span'); excerpt.textContent = item.data.text.replace(/\s+/g, ' ').slice(0, 55) || '空白頁';
    open.append(title, excerpt);
    open.onclick = () => { try { if (!save()) { pageError(); return; } pages.select(item.id); loadPage(); pagesDialog.close(); } catch { pageError(); } };
    row.append(open);
    if (all.length > 1) {
      const remove = document.createElement('button'); remove.className = 'remove'; remove.textContent = '刪除'; remove.setAttribute('aria-label', `刪除「${name}」`);
      remove.onclick = () => { if (!confirm('確定刪除此頁？此操作無法復原。')) return; try { if (!save()) { pageError(); return; } pages.remove(item.id); loadPage(); listPages(); } catch { pageError(); } };
      row.append(remove);
    }
    list.append(row);
  }
}
$('#reset').onclick = () => {
  if (!save()) { pageError(); return; }
  try { pages.create({...state, text:'', title:'未命名作品', aligns:[], kept:[]}); loadPage(); editor.focus(); } catch { pageError(); }
};

// Fonts
let importing = false;
const activeFont = () => { const id = fonts.resolve(state.font); return fonts.usable(id) ? id : FALLBACK; };
function showFont() {
  const id = fonts.resolve(state.font), chosen = fonts.has(id) ? id : FALLBACK;
  $('#text').style.fontFamily = fontStack(activeFont());
  document.querySelectorAll('[data-font]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.font === chosen)));
}
// Writing never waits for a master font: the page shows in 思源宋體 until it arrives.
let fontRequest = 0;
async function useFont() {
  const request = ++fontRequest, id = fonts.resolve(state.font), status = $('#font-status');
  if (!fonts.isMaster(id) || fonts.usable(id)) { status.textContent = ''; return; }
  const timer = setInterval(() => { if (request === fontRequest) status.textContent = `${fonts.name(id)}下載中 ${masters.progress(id)}%，先以思源宋體顯示。`; }, 600);
  const ok = await fonts.ensure(id);
  clearInterval(timer);
  if (request !== fontRequest) return;
  status.textContent = ok ? '' : `${fonts.name(id)}尚未下載，連線後會自動套用。`;
  if (ok) { await prepareTable(id); update(); }
}
function pickFont(id) { state.font = id; save(); useFont(); }
function fontButton(id, label, family) {
  const button = document.createElement('button'); button.dataset.font = id;
  button.onclick = () => pickFont(id);
  const sample = document.createElement('span'); sample.className = 'sample'; sample.textContent = label; sample.style.fontFamily = family;
  button.append(sample);
  return button;
}
function listFonts() {
  const provided = document.createElement('div'); provided.className = 'provided-fonts';
  provided.append(...fonts.provided().map(id => {
    const master = masters.get(id), button = fontButton(id, master?.short || fonts.name(id), master ? `"sample-${id}", serif` : fontStack(id));
    button.setAttribute('aria-label', fonts.name(id));
    return button;
  }));
  $('#font-list').replaceChildren(provided, ...fonts.added().map(id => {
    const row = document.createElement('div'); row.className = 'row custom-font';
    const pick = fontButton(id, '永和九年', fontStack(id)); pick.classList.add('pick-font');
    const name = document.createElement('span'); name.className = 'font-name'; name.textContent = '讀取中…';
    pick.append(name);
    fonts.ensure(id).then(ok => { name.textContent = fonts.name(id) + (!ok ? '（無法讀取）' : fonts.sameNameAsMaster(id) ? '（自行加入）' : ''); pick.disabled = !ok; showFont(); });
    const remove = document.createElement('button'); remove.className = 'remove'; remove.textContent = '移除';
    remove.onclick = async () => {
      if (!confirm(`移除「${fonts.name(id)}」？使用此字型的頁面會改用${fonts.sameNameAsMaster(id) ? '內建的同名書體' : '思源宋體'}。`)) return;
      try { await fonts.remove(id); if (state.font === id && fonts.resolve(id) === id) state.font = FALLBACK; save(); useFont(); listFonts(); } catch { notify('無法移除此字型。'); }
    };
    row.append(pick, remove);
    return row;
  }));
  showFont();
}
async function openFonts() {
  listFonts();
  const shown = fonts.added().join();
  await fonts.ready; await fonts.refresh().catch(() => {});
  if (fonts.added().join() !== shown) listFonts();
  for (const id of fonts.added()) if (await fonts.ensure(id) && await fonts.mergeCopy(id)) { listFonts(); update(); }
}
async function importFonts(files) {
  if (importing || !files.length) return;
  importing = true; $('#import').disabled = true;
  notify('正在加入字型…');
  const added = [], failed = [];
  await fonts.ready;
  for (const file of files) {
    try { added.push(await fonts.add(file)); } catch (error) { failed.push(`${file.name}：${chinese(error) || '無法加入此字型。'}`); }
  }
  importing = false; $('#import').disabled = false;
  if (added.length) pickFont(added[0]);
  listFonts();
  notify([added.length === 1 ? `「${fonts.name(added[0])}」${fonts.isMaster(added[0]) ? '已內建，直接選用即可。' : '已加入'}` : added.length ? `已加入 ${added.length} 種字型` : '', ...failed].filter(Boolean).join('\n'));
}
// Phone file pickers often grey out font files when a filter is set; the file is checked after choosing.
if (matchMedia('(pointer:coarse)').matches) $('#font-file').removeAttribute('accept');
$('#import').onclick = () => $('#font-file').click();
$('#font-file').onchange = async e => { const files = [...e.target.files]; e.target.value = ''; await importFonts(files); };
// Computers: drop font files anywhere on the window.
let dragging = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
const dropCover = show => { if (show) (document.querySelector('dialog[open]') || document.body).append($('#drop')); $('#drop').classList.toggle('show', show); };
addEventListener('dragenter', e => { if (hasFiles(e)) { e.preventDefault(); dragging++; dropCover(true); } });
addEventListener('dragleave', e => { if (hasFiles(e) && --dragging <= 0) { dragging = 0; dropCover(false); } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); dragging = 0; dropCover(false); importFonts([...e.dataTransfer.files]); });

// Settings
const spacingKey = () => state.orientation === 'vertical' ? 'verticalSpacing' : 'horizontalSpacing';
const options = [['size', 'size'], ['paper', 'paper'], ['ink', 'ink']];
for (const [attribute, key] of options) document.querySelectorAll(`[data-${attribute}]`).forEach(b => { b.onclick = () => { state[key] = b.dataset[attribute]; save(); }; });
// A slider can move many times before the screen is drawn again; one drawing for all of them keeps it smooth.
let sliding = 0;
const slide = (id, change) => { $('#' + id).oninput = e => { change(Number(e.target.value)); sliding ||= requestAnimationFrame(() => { sliding = 0; save(); }); }; };
slide('fontSize', value => { state.fontSize = SIZES[value]; });
for (const key of ['weight', 'spacing']) slide(key, value => { state[key] = value; });
$('#title').oninput = e => { state.title = e.target.value; save(); listPages(); };
slide('characterSpacing', value => { state[spacingKey()] = value; });
$('#reset-tracking').onclick = () => { state[spacingKey()] = 0; save(); };

// Writing
const editor = createEditor({ text: $('#text'), sheet: $('.sheet'), stage: $('.stage'), workspace: $('.workspace'), caret: $('#caret'), marks: $('#marks'), choices: $('#choices') }, { onZoom: on => { zoomed = on; document.body.classList.toggle('typing', on); paint();
  // Enlarged, 直書 shows from its first column on, unless the caret is further along.
  if (on && state.orientation === 'vertical') $('.workspace').scrollLeft = $('.workspace').scrollWidth; }, onMove: showAlign, onCommit: () => { keepTyped(); save(); } });
// Undo brings paragraphs back; this brings their alignment back with them.
const undone = new Map();
$('#text').addEventListener('input', e => {
  const before = state.text, text = e.target.value, kept = /^history/.test(e.inputType || '') && undone.get(text);
  if (undone.size > 300) undone.clear();
  undone.set(before, state.aligns);
  state.aligns = kept && text.split('\n').length !== before.split('\n').length ? kept : carryAligns(state.aligns, before, text, e.target.selectionEnd);
  state.text = text;
  keepTyped();
  save();
  editor.reveal();
});
// A character typed again where it had been changed stays as typed. Edits are followed from what
// stood there when nothing was being composed.
let typed = null;
const startTyped = () => { typed = { text: state.text, kept: state.kept, removed: null }; };
function keepTyped() {
  const { kept, removed } = carryKept(typed.kept, typed.text, state.text, $('#text').selectionEnd, typed.removed, drawnText(typed.text, typed.kept));
  state.kept = kept;
  if (!editor.composing()) typed = { text: state.text, kept, removed };
}
startTyped();
const NEXT_ALIGN = { start: 'center', center: 'end', end: 'start' };
function showAlign() {
  const [from, to] = editor.paragraphs(), vertical = state.orientation === 'vertical';
  const names = vertical ? { start: '靠上', center: '置中', end: '靠下' } : { start: '靠左', center: '置中', end: '靠右' };
  $('.aligning').classList.toggle('upright', vertical);
  // One button on a touch screen: it shows the alignment in use, and a tap changes to the next.
  const button = $('#align'), now = state.aligns[from] || 'start';
  if (button.dataset.now !== now) { button.dataset.now = now; button.innerHTML = icons[now]; }
  button.classList.toggle('upright', vertical);
  button.title = `${names[now]}，按一下改為${names[NEXT_ALIGN[now]]}`; button.setAttribute('aria-label', button.title);
  document.querySelectorAll('[data-align]').forEach(b => {
    const align = b.dataset.align;
    b.setAttribute('aria-label', names[align]); b.title = names[align];
    b.setAttribute('aria-pressed', String(Array.from({ length: to - from + 1 }, (_, n) => state.aligns[from + n] || 'start').every(a => a === align)));
  });
}
// The bar leaves the caret, and the phone's keyboard, where they are.
for (const part of [$('.bar'), $('#align'), $('#direction')]) part.addEventListener('mousedown', e => e.preventDefault());
$('#direction').onclick = () => {
  state.orientation = state.orientation === 'vertical' ? 'horizontal' : 'vertical';
  save();
  // From the first line or column on; the caret is then brought into view.
  const area = $('.workspace');
  area.scrollTop = 0; area.scrollLeft = state.orientation === 'vertical' ? area.scrollWidth : 0;
  if (!editor.touch()) editor.focus();
  editor.reveal();
};
// One button: it shows the direction in use, and a tap changes to the other.
function showDirection() {
  const button = $('#direction'), now = state.orientation === 'vertical' ? 'vertical' : 'horizontal';
  if (button.dataset.now === now) return;
  button.dataset.now = now;
  button.innerHTML = icons[now];
  button.title = now === 'vertical' ? '直書，按一下改為橫書' : '橫書，按一下改為直書';
  button.setAttribute('aria-label', button.title);
}
function setAlign(align) { state.aligns = setAligns(state.aligns, ...editor.paragraphs(), align); save(); }
document.querySelectorAll('[data-align]').forEach(b => { b.onclick = () => { setAlign(b.dataset.align); editor.focus(); }; });
$('#align').onclick = () => setAlign(NEXT_ALIGN[$('#align').dataset.now]);

function update() {
  for (const [attribute, key] of options) document.querySelectorAll(`[data-${attribute}]`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attribute] === state[key])));
  $('#pages-button').textContent = `頁面 ${pages.list().length}`;
  showDirection();
  showAlign();
  const tracking = Number(state[spacingKey()]);
  $('#characterSpacing').value = tracking;
  $('#characterSpacing-value').textContent = `${tracking > 0 ? '+' : ''}${tracking.toFixed(2)}`;
  $('#reset-tracking').hidden = tracking === 0;
  $('#spacing-label').textContent = state.orientation === 'vertical' ? '欄距' : '行距';
  $('#fontSize-value').textContent = state.fontSize;
  $('#fontSize').setAttribute('aria-valuetext', state.fontSize);
  $('#weight-value').textContent = state.weight;
  $('#spacing-value').textContent = Number(state.spacing).toFixed(1);
  document.documentElement.style.setProperty('--paper', PAPER[state.paper] || PAPER.raw);
  showFont();
  paint();
  clearTimeout(render.timer);
  render.timer = setTimeout(render, 100);
}

// Paper
const TEXTURE_SCALE = 1.5, measuring = document.createElement('canvas').getContext('2d');
let renderToken = 0, zoomed = false, texture = {};
// Until the page is live it shows its last picture, or bare paper when there is none that matches.
let live = false, picture = null, drawnKey, keptKey;
const dimensions = () => state.size === 'A4' ? [210/25.4*96, 297/25.4*96] : [816, 1056];
// With a master font, Simplified writing is drawn in Traditional; a word still being composed waits.
const inTraditional = id => fonts.isMaster(id) || fonts.sameNameAsMaster(id);
const drawnText = (text, kept, busy = null) => inTraditional(activeFont()) ? toTraditional(text, { kept, busy }) : text;
const prepareTable = async id => !inTraditional(id) || tableReady() || loadTable();
const layoutPage = () => layoutText(measuring, {...state, text: drawnText(state.text, state.kept, editor.composing()), font: activeFont()}, ...dimensions());
function random(seed) { return () => { seed = (seed*1664525+1013904223)>>>0; return seed/4294967296; }; }
const PAPER = { raw: '#f2eddf', sized: '#f6f0e3' };
function paintPaper(c, w, h) {
  const raw = state.paper === 'raw', rng = random(82);
  c.fillStyle = raw ? PAPER.raw : PAPER.sized;
  c.fillRect(0, 0, w, h);
  // Fibres of sixteen strengths, drawn strength by strength: thousands of separate strokes are
  // slow on a phone.
  const fibres = Array.from({ length: 16 }, () => new Path2D());
  for (let i = 0; i < (raw ? 25000 : 10000); i++) {
    const x = rng()*w, y = rng()*h, path = fibres[Math.floor(rng()*16)];
    path.moveTo(x, y); path.lineTo(x+rng()*(raw ? 4 : 1), y+rng()*2);
  }
  c.lineWidth = .4;
  fibres.forEach((path, n) => { c.strokeStyle = `rgba(108,94,67,${(n + .5) / 16 * (raw ? .085 : .045)})`; c.stroke(path); });
}
function paperTexture() {
  const key = `${state.size}-${state.paper}`, [w, h] = dimensions();
  if (texture.key !== key) {
    // The page redraws while typing, so its paper is painted once and reused.
    texture = { key, canvas: document.createElement('canvas') };
    texture.canvas.width = Math.floor(w * TEXTURE_SCALE); texture.canvas.height = Math.floor(h * TEXTURE_SCALE);
    const c = texture.canvas.getContext('2d'); c.scale(TEXTURE_SCALE, TEXTURE_SCALE);
    tookNow('paper texture', () => paintPaper(c, w, h));
  }
  return texture.canvas;
}
// A phone has no sheet on a table: the whole space is the paper, and the page's own wide margins,
// which the exported picture keeps, shrink to a small one. Lines break exactly as in the picture.
const EDGE = 14, tall = new Map(), smallScreen = matchMedia('(max-width:767px),(max-height:500px)');
const wholeScreen = () => editor.touch() && smallScreen.matches;
// Nothing is written under the line at the bottom of a phone's screen.
const safeBottom = () => parseFloat(getComputedStyle($('.stage')).scrollPaddingBottom) || 0;
function phoneScale(w, h, W, H) {
  // The keyboard covers part of the screen; that must not change the size of the writing.
  tall.set(W, Math.max(tall.get(W) || 0, H));
  const size = state.fontSize, across = (W - 2 * EDGE) / (w - 2 * state.margin), down = (tall.get(W) - 2 * EDGE - safeBottom()) / (h - 2 * state.margin);
  const fits = state.orientation === 'vertical' ? Math.max(Math.min(across, down), Math.min(across, 16 / size)) : W < tall.get(W) ? across : Math.min(across, Math.max(down, 24 / size));
  // Smaller writing is enlarged while it is being written, and then follows the caret sideways.
  return zoomed && fits * size < 15 ? 16 / size : fits;
}
// On a computer or tablet the whole page shows, unless that would make the writing too small to read.
// On a tablet it is enlarged while writing.
function pageScale(w, h, W, H) {
  const edge = zoomed ? 6 : smallScreen.matches ? 12 : 24, size = state.fontSize;
  const whole = Math.max(.1, Math.min((W - 2 * edge) / w, (H - 2 * edge) / h));
  if (!editor.touch()) return Math.max(whole, Math.min((W - 2 * edge) / w, 14 / size));
  if (!zoomed) return whole;
  const comfortable = state.orientation === 'vertical' ? 22 / size : Math.min(22 / size, (W - 20) / (w - 2 * state.margin));
  return Math.max((W - 2 * edge) / w, 16 / size, comfortable);
}
// The part of the page the canvas covers, in the page's own units, and where the page lies on the screen.
function place(layout, W, H) {
  const [w, h] = dimensions(), vertical = layout.vertical, extra = spill(layout), stage = $('.stage'), sheet = $('.sheet'), canvas = $('#page'), area = $('.workspace'), full = wholeScreen();
  document.documentElement.classList.toggle('whole-screen', full);
  const scale = full ? phoneScale(w, h, W, H) : pageScale(w, h, W, H);
  sheet.style.width = `${w * scale}px`; sheet.style.height = `${h * scale}px`;
  let view;
  if (full) {
    const inner = Math.max(W, (w - 2 * layout.margin + (vertical ? extra : 0)) * scale + 2 * EDGE), deep = Math.max(H, (h - 2 * layout.margin + (vertical ? 0 : extra)) * scale + 2 * EDGE + safeBottom());
    const left = vertical ? inner - EDGE - (w - layout.margin) * scale : (inner - w * scale) / 2, top = EDGE - layout.margin * scale;
    // 直書 grows to the left; what is in view stays where it is.
    const fromRight = vertical && stage.style.width ? area.scrollWidth - area.scrollLeft : W;
    stage.style.width = `${inner}px`; stage.style.height = `${deep}px`;
    if (vertical) area.scrollLeft = inner - fromRight;
    sheet.style.left = `${left}px`; sheet.style.top = `${top}px`;
    canvas.style.left = `${-left}px`; canvas.style.top = `${-top}px`;
    view = { x: -left / scale, y: -top / scale, width: inner / scale, height: deep / scale };
  } else {
    for (const node of [stage, sheet, canvas]) node.style.left = node.style.top = '';
    stage.style.width = stage.style.height = '';
    view = { x: vertical ? -extra : 0, y: 0, width: w + (vertical ? extra : 0), height: h + (vertical ? 0 : extra) };
    // Writing past the end of the page shows beside or below it, where it can be shortened.
    stage.style.setProperty('--past-left', `${-view.x * scale}px`); stage.style.setProperty('--past-end', `${(view.height - h) * scale}px`);
  }
  canvas.style.width = `${view.width * scale}px`; canvas.style.height = `${view.height * scale}px`;
  return { scale, view, full };
}
function drawPaper(c, sharp, view, full) {
  if (!full) { c.drawImage(paperTexture(), 0, 0, ...dimensions()); return; }
  c.save();
  c.setTransform(sharp / TEXTURE_SCALE, 0, 0, sharp / TEXTURE_SCALE, 0, 0);
  c.fillStyle = c.createPattern(paperTexture(), 'repeat');
  c.fillRect(0, 0, view.width * TEXTURE_SCALE + 1, view.height * TEXTURE_SCALE + 1);
  c.restore();
}
// Where the page ends, once there is writing past it.
function drawPageEnd(c, layout) {
  const at = layout.margin + layout.pageLines * layout.pitch - (layout.pitch - layout.size) / 2, from = layout.margin;
  c.fillStyle = '#29372b40';
  if (layout.vertical) c.fillRect(layout.width - at, from, 1, layout.inline); else c.fillRect(from, at, layout.inline, 1);
}
function paint() {
  const area = $('.workspace'), layout = layoutPage(), { scale, view, full } = place(layout, area.offsetWidth, area.offsetHeight), canvas = $('#page');
  const sharp = Math.min(Math.max(1.5, Math.ceil(scale * devicePixelRatio * 2) / 2), 3, Math.sqrt(12e6 / (view.width * view.height)));
  const pixels = [Math.round(view.width * sharp), Math.round(view.height * sharp)];
  if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) [canvas.width, canvas.height] = pixels;
  const c = canvas.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(sharp, 0, 0, sharp, -view.x * sharp, -view.y * sharp);
  drawPaper(c, sharp, view, full);
  // Any change made before the font is there is drawn at once, in the font at hand.
  if (!live && pageKey() !== openingKey) live = true;
  if (!live) {
    if (picture) c.drawImage(picture, 0, 0, picture.width / PICTURE_SCALE, picture.height / PICTURE_SCALE);
    shown(picture ? 'writing, as last seen' : 'paper');
    editor.fit(layout, scale);
    return;
  }
  if (picture) { picture.close(); picture = null; }
  if (full && layout.lines.length > layout.pageLines) drawPageEnd(c, layout);
  paintText(c, layout);
  shown('writing');
  if (fonts.resolve(state.font) === activeFont()) shown('writing in its own font');
  $('#overflow').textContent = layout.overflow ? `紙張已滿，超出 ${layout.overflow} 字。請縮小字級或減少文字。` : '';
  editor.fit(layout, scale);
}
const loadGlyphs = family => took(`glyphs of ${family}`, () => document.fonts.load(`400 ${state.fontSize}px ${family}`, (drawnText(state.text, state.kept) || '墨') + VERTICAL_FORMS).catch(() => {}));
async function prepareFont(complete = false) {
  const id = fonts.resolve(state.font);
  // Only fonts added by hand are in the database.
  if (!fonts.isProvided(id)) await fonts.ready;
  if (complete || !fonts.isMaster(id)) await fonts.ensure(id);
  if (complete && fonts.isMaster(id) && !fonts.usable(id)) throw new Error(`${fonts.name(id)}尚未下載，請連線後再匯出。`);
  const table = await prepareTable(id);
  if (complete && !table) throw new Error('繁體字表尚未下載，請連線後再匯出。');
  showFont();
  // Characters missing from the chosen font come from the bundled one, on every device.
  await loadGlyphs(fontStack(activeFont()));
}
async function render() {
  const token = ++renderToken;
  await prepareFont();
  if (token !== renderToken) return;
  live = true;
  paint();
  drawnKey = pageKey();
  settle();
  keepSoon();
}
const wait = time => new Promise(resolve => setTimeout(resolve, time));
const nextFrame = () => Promise.race([new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve))), wait(200)]);
// Opening: first the last picture of the page, or bare paper, then the chosen font, because
// unpacking a large font holds everything else up. The bundled font for missing characters is last.
async function openPage() {
  const token = ++renderToken;
  const found = await lastPage;
  if (found) keptKey = openingKey;
  if (found && !live) { picture = found; paint(); } else found?.close();
  await nextFrame();
  const own = (async () => {
    const id = fonts.resolve(state.font);
    if (!fonts.isProvided(id)) await fonts.ready;
    useFont();
    await Promise.all([fonts.ensure(id), prepareTable(id)]);
    await prepareTable(id);
    await loadGlyphs(`"${activeFont()}"`);
  })();
  // Without a picture, writing in another font is better than none.
  await (picture ? own : Promise.race([own, wait(700)]));
  if (token !== renderToken) return;
  showFont();
  live = true;
  paint();
  await nextFrame();
  if (token === renderToken) render();
}

// Keep the page's picture for the next opening, once the writing has rested a moment.
function keepSoon() { clearTimeout(keepSoon.timer); keepSoon.timer = setTimeout(keep, 2500); }
async function keep() {
  clearTimeout(keepSoon.timer);
  const key = pageKey();
  if (key !== drawnKey || key === keptKey || fonts.resolve(state.font) !== activeFont() || spill(layoutPage())) return;
  keptKey = key;
  if (!await keepLastPage(key, c => paintText(c, layoutPage()), ...dimensions()) && keptKey === key) keptKey = undefined;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keep(); });
// The keyboard opening is a resize too: the line being written must stay above it.
new ResizeObserver(() => { paint(); editor.reveal(); }).observe($('.workspace'));

// Export. The preview is the file itself, in a frame that has its final size from the start.
let making = 0;
function previewFile(file) {
  const image = $('#export-image');
  if (image.src) URL.revokeObjectURL(image.src);
  image.hidden = !file;
  if (file) image.src = URL.createObjectURL(file); else image.removeAttribute('src');
}
$('#export').onclick = async () => {
  const run = ++making, [w, h] = dimensions();
  previewFile(null);
  $('.export-page').style.setProperty('--ratio', w / h);
  $('.export-page').style.background = PAPER[state.paper] || PAPER.raw;
  $('#export-dialog').showModal();
  $('#export-details').textContent = '';
  $('#export-status').textContent = '正在製作圖片…';
  $('#download').disabled = $('#share').disabled = $('#copy-picture').disabled = true;
  try {
    await prepareFont(true);
    const layout = layoutPage();
    if (layout.overflow) throw new Error('文字超出一頁，請縮小字級或減少文字後再匯出。');
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.width = Math.round(w * 300/96); canvas.height = Math.round(h * 300/96);
    const pixels = `${canvas.width} × ${canvas.height}`;
    c.scale(300/96, 300/96);
    paintPaper(c, w, h);
    paintText(c, layout);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    canvas.width = canvas.height = 0;
    if (run !== making) return;
    if (!blob) throw new Error('圖片製作失敗，請再試一次。');
    // Named as the page reads, so in Traditional with a master font.
    prepared = new File([blob], (drawnText(state.title, []).replace(/[^\p{L}\p{N}\s_-]/gu, '').trim() || '墨') + '.png', {type:'image/png'});
    previewFile(prepared);
    $('#export-details').textContent = `${paperName()} · ${pixels} 像素`;
    $('#export-status').textContent = '';
    $('#download').disabled = $('#share').disabled = $('#copy-picture').disabled = false;
  } catch (e) { if (run === making) $('#export-status').textContent = chinese(e) || '圖片製作失敗，請再試一次。'; }
};
$('#close-dialog').onclick = () => $('#export-dialog').close();
$('#export-dialog').addEventListener('close', () => { making++; tellExport(); previewFile(null); leave($('#export')); });
$('#download').onclick = () => {
  if (!prepared) return;
  tellExport();
  const url = URL.createObjectURL(prepared), a = document.createElement('a');
  a.href = url; a.download = prepared.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
// Messages are for a failure or a next step only.
function tellExport(...lines) { $('#export-status').replaceChildren(...lines); }
const canShare = file => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
// The system's share window hands the picture itself to WhatsApp, on computers and phones.
// Only a computer browser without one gets the copy button, in its place.
const sharing = canShare(new File(['x'], 'x.png', { type: 'image/png' }));
$('#share').hidden = !sharing;
// There a download leaves the app for a page with the file on it, while the share window has 儲存影像,
// so one button does both.
const oneButton = sharing && apple;
if (oneButton) { $('#download').hidden = true; $('#share').innerHTML = `${icons.whatsapp}儲存或分享圖片`; }
$('#copy-picture').hidden = sharing || editor.touch();
$('#share').onclick = async () => {
  if (!prepared) return;
  tellExport();
  // On iPhone the picture goes alone: a title beside it could count as a second thing to save.
  try { await navigator.share(oneButton ? { files: [prepared] } : { files: [prepared], title: state.title }); }
  catch (e) { if (e.name !== 'AbortError') tellExport(oneButton ? '無法開啟分享視窗，請長按上面的圖片儲存。' : '無法開啟分享視窗，請先下載圖片，再附加到對話。'); }
};
// No link can carry a picture into WhatsApp, so it is copied and pasted into the chat. WhatsApp
// opens from a link that is clicked: browsers may block an app that opens by itself.
$('#copy-picture').onclick = async () => {
  if (!prepared) return;
  tellExport();
  const run = making;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': prepared })]); }
  catch { if (run === making) tellExport('無法複製圖片，請先下載，再附加到 WhatsApp。'); return; }
  if (run !== making) return;
  const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text });
  const web = Object.assign(link('https://web.whatsapp.com/', '網頁版'), { target: '_blank', rel: 'noopener' });
  tellExport('圖片已複製。', link('whatsapp://app', '打開 WhatsApp'), '（或', web, '），', document.createElement('br'), `在對話中按 ${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+'}V 貼上。`);
};

followKeyboard();

showState();
update();
clearTimeout(render.timer);
if (!editor.touch()) editor.focus();
openPage();

// Once the app itself is ready offline, save the master fonts in the background.
const saveMasters = () => Promise.all([settled, navigator.serviceWorker?.ready]).then(() => masters.saveAll((count, step) => fontsSaved(count === masters.list.length ? 'saved' : step)));
if (navigator.serviceWorker) saveMasters();
addEventListener('online', () => { useFont(); if (navigator.serviceWorker) saveMasters(); });

}
