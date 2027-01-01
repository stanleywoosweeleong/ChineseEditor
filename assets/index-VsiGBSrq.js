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
const {FALLBACK,createFonts}=(()=>{

const LIMIT = 40 * 1024 * 1024;
const FALLBACK = 'Noto Serif SC';
const builtIn = new Map([[FALLBACK, '思源宋體'], ['Noto Sans SC', '思源黑體']]);

// Imported fonts live in the same IndexedDB store as earlier releases. Only the
// font in use is read at start; the rest are read when the font panel opens.
function createFonts() {
  let db, stored = new Set();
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
    await face.load();
    document.fonts.add(face);
    faces.set(record.id, face);
  }
  // Resolves to true when the font can be drawn. A damaged font never blocks the others.
  function ensure(id) {
    if (builtIn.has(id)) return Promise.resolve(true);
    if (!stored.has(id)) return Promise.resolve(false);
    if (!loading.has(id)) loading.set(id, (async () => {
      try {
        const record = await transaction('readonly', s => s.get(id));
        // Fonts from earlier releases were stored under their file name.
        names.set(id, await fontName(record.data, record.name)); sizes.set(id, record.data.byteLength);
        await activate(record);
        return true;
      } catch { loading.delete(id); return false; }
    })());
    return loading.get(id);
  }

  return {
    ready, ensure, refresh,
    available: () => !!db,
    list: () => [...builtIn.keys(), ...stored],
    isBuiltIn: id => builtIn.has(id),
    name: id => builtIn.get(id) || names.get(id) || '自訂字型',
    usable: id => builtIn.has(id) || faces.has(id),
    async add(file) {
      if (!db) throw new Error('此瀏覽器目前無法儲存字型。');
      if (/\.zip$/i.test(file.name)) throw new Error('請先解壓縮，再選擇裡面的字型檔。');
      if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) throw new Error('請選擇 TTF、OTF、WOFF 或 WOFF2 字型檔。');
      if (file.size > LIMIT) throw new Error('字型檔須小於 40 MB。');
      const data = await file.arrayBuffer();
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
    async remove(id) {
      await transaction('readwrite', s => s.delete(id));
      if (faces.has(id)) document.fonts.delete(faces.get(id));
      for (const map of [loading, names, sizes, faces]) map.delete(id);
      stored.delete(id);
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
function initializeOffline(settings, beforeReload=()=>true) {
 const section=document.createElement('section');
 section.innerHTML='<h3>離線使用</h3><p class="hint" id="offline-status" role="status">正在準備離線使用…</p><p class="hint" id="install-hint">安裝到手機：按瀏覽器的「分享」或選單，再選「加入主畫面」。</p>';
 if(matchMedia('(display-mode:standalone)').matches||navigator.standalone||!matchMedia('(pointer:coarse)').matches)section.querySelector('#install-hint').remove();
 settings.append(section);
 const status=section.querySelector('#offline-status');
 if(!('serviceWorker' in navigator)||!true){status.textContent='正式版本支援離線使用。';return;}
 let composing=false,controlled=!!navigator.serviceWorker.controller,reloading=false,pendingReload=false,registration;
 const canProceed=()=>{
  if(composing){status.textContent='新版本已準備好，完成選字後會自動更新。';return false;}
  if(!beforeReload()){status.textContent='目前無法儲存，暫停更新以保留文字。請先備份內容並檢查儲存空間。';return false;}
  return true;
 };
 const reload=()=>{if(reloading||!canProceed())return;reloading=true;location.reload();};
 const apply=()=>{if(pendingReload){reload();return;}if(registration?.waiting&&canProceed()){status.textContent='內容已儲存，正在更新…';registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});}};
 document.addEventListener('compositionstart',()=>{composing=true;});
 document.addEventListener('compositionend',()=>{composing=false;setTimeout(apply,0);});
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled){pendingReload=true;reload();}controlled=true;});
 navigator.serviceWorker.register(`${'/ChineseEditor/'}sw.js`,{scope:'/ChineseEditor/',updateViaCache:'none'}).then(reg=>{
  registration=reg;
  const ready=()=>{status.textContent='可離線使用，已啟用自動更新。';};
  const watch=worker=>worker?.addEventListener('statechange',()=>{
   if(worker.state==='installed'&&navigator.serviceWorker.controller)setTimeout(apply,0);
   if(worker.state==='activated'&&!pendingReload)ready();
   if(worker.state==='redundant')status.textContent='離線設定尚未完成，連線後會再試一次。';
  });
  watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));
  navigator.serviceWorker.ready.then(()=>{if(!reg.waiting)ready();});
  const check=()=>{if(document.visibilityState==='visible'){apply();reg.update().catch(()=>{});}};
  window.addEventListener('online',check);window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
  setInterval(check,30000);check();
 }).catch(()=>{status.textContent='目前無法設定離線使用，連線時仍可繼續書寫。';});
}

return {initializeOffline};})();
const {VERTICAL_FORMS,fontStack,paintText}=(()=>{
const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
const graphemes = text => Array.from(segmenter.segment(text), item => item.segment);

const punct = {'，':'︐','。':'︒','、':'︑','：':'︓','；':'︔','！':'︕','？':'︖','（':'︵','）':'︶','「':'﹁','」':'﹂','『':'﹃','』':'﹄','—':'︱','…':'︙'};
const VERTICAL_FORMS = Object.values(punct).join('');
const fontStack = font => `"${font}", "Noto Serif SC", serif`;

// Imported fonts often have no vertical punctuation, which would bring in marks
// from another typeface. Turn or move the font's own marks instead.
function paintOwnMark(c, char, x, y) {
  if ('（）「」『』—…'.includes(char)) {
    c.save(); c.translate(x, y); c.rotate(Math.PI / 2); c.fillText(char, 0, 0); c.restore();
  } else if ('，。、'.includes(char)) {
    // A mark low on the left moves to the upper right; a centred one stays put.
    const ink = c.measureText(char);
    const dx = (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2;
    const dy = (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2;
    c.fillText(char, x - 2 * dx, y - 2 * dy);
  } else c.fillText(char, x, y);
}

// Canvas does not expose OpenType vertical advances. Use upright em cells for
// vertical Chinese; horizontal runs use the selected font's real shaping metrics.
function paintText(c, state, width, height) {
  const size = Number(state.fontSize), line = size * Number(state.spacing), m = state.margin;
  const vertical = state.orientation === 'vertical';
  const gap = size * Number(vertical ? state.verticalSpacing : state.horizontalSpacing);
  c.fillStyle = state.ink;
  c.font = `400 ${size}px ${fontStack(state.font)}`;
  c.textBaseline = 'middle';
  c.fontKerning = 'normal';
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  if (vertical) {
    let x = width - m - size / 2, y = m + size / 2;
    c.textAlign = 'center';
    const ownMarks = state.font.startsWith('custom-');
    for (const char of graphemes(state.text.replace(/\r\n?/g, '\n'))) {
      if (char === '\n') { x -= line; y = m + size / 2; continue; }
      if (y + size / 2 > height - m) { x -= line; y = m + size / 2; }
      if (x - size / 2 < m) return true;
      if (ownMarks && punct[char]) paintOwnMark(c, char, x, y);
      else c.fillText(punct[char] || char, x, y);
      y += size + gap;
    }
    return false;
  }
  c.textAlign = 'left';
  const nativeTracking = 'letterSpacing' in c;
  if (nativeTracking) c.letterSpacing = `${gap}px`;
  const measure = text => c.measureText(text).width + (nativeTracking ? -gap : Math.max(0, graphemes(text).length - 1) * gap);
  let y = m + size / 2;
  const paintLine = text => {
    if (y + size / 2 > height - m) return false;
    if (nativeTracking || gap === 0) c.fillText(text, m, y);
    else {
      // Older browsers: measure shaped prefixes and keep combining marks together.
      let prefix = '', index = 0;
      for (const char of graphemes(text)) {
        const x = m + c.measureText(prefix + char).width - c.measureText(char).width + index * gap;
        c.fillText(char, x, y); prefix += char; index++;
      }
    }
    y += line;
    return true;
  };
  for (const paragraph of state.text.replace(/\r\n?/g, '\n').split('\n')) {
    let run = '';
    for (const char of graphemes(paragraph)) {
      if (run && measure(run + char) > width - 2 * m) {
        if (!paintLine(run)) return true;
        run = '';
      }
      if (!run && measure(char) > width - 2 * m) return true;
      run += char;
    }
    if (run || paragraph === '') { if (!paintLine(run)) return true; }
  }
  return false;
}

return {VERTICAL_FORMS,fontStack,paintText};})();
{

const $ = s => document.querySelector(s);
const defaults = {text:'把日子寫成詩\n\n一窗風月，一盞清茶。\n在留白之間，安放日常。\n讓心慢下來，\n聽見文字的聲音。',title:'靜好的午後',orientation:'vertical',paper:'raw',size:'A4',font:FALLBACK,fontSize:32,spacing:1.8,horizontalSpacing:0,verticalSpacing:0,margin:80,ink:'#303a32'};
let state = {...defaults};
try {
  const saved = JSON.parse(localStorage.getItem('inkstone-draft') || '{}');
  Object.assign(state, saved);
  if (saved.text !== undefined && saved.verticalSpacing === undefined) state.verticalSpacing = 0.28;
} catch {}
if (state.title === 'A quiet afternoon') state.title = '靜好的午後';
if (state.title === 'Untitled page') state.title = '未命名作品';
const pages = openPages(state);
state = {...defaults, ...pages.current()};

const fonts = createFonts();
const chinese = error => /[\u3400-\u9fff]/.test(error?.message || '') ? error.message : '';
const paperName = () => state.size === 'Letter' ? '美式信紙' : 'A4';
const svg = body => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const icons = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  share: svg('<path d="M12 15V4M8 7.5 12 3.5l4 4M7 11H5v9.5h14V11h-2"/>'),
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
  <button id="view-toggle" aria-label="顯示預覽">預覽</button>
  <button id="fonts-button" aria-haspopup="dialog">字型</button>
  <button id="settings" class="icon" aria-label="設定" title="設定" aria-haspopup="dialog">${icons.settings}</button>
  <button id="export" class="primary" aria-label="匯出與分享" title="匯出與分享">${icons.share}<span>匯出</span></button>
</header>
<p id="saved" class="notice" role="status"></p>
<p id="overflow" class="notice" role="status"></p>
<main>
  <div class="writing"><input id="title" aria-label="作品名稱" maxlength="80" autocomplete="off"><textarea id="text" aria-label="書寫內容" spellcheck="false"></textarea></div>
  <div class="workspace"><canvas id="page" role="img" aria-label="作品預覽"></canvas></div>
</main>
${panel('pages', '頁面', '<div id="page-list"></div><p class="hint">清除網站資料會一併移除頁面與字型。</p>')}
${panel('fonts', '字型', `<button id="import" class="wide">${icons.plus} 加入字型</button><input type="file" id="font-file" accept=".ttf,.otf,.woff,.woff2" multiple hidden><div id="font-list"></div>`)}
${panel('settings', '設定', `
  <section><h3>書寫方向</h3><div class="choices">${choice('direction','vertical','直書')}${choice('direction','horizontal','橫書')}</div></section>
  <section>${slider('fontSize','字級',18,64,1)}${slider('characterSpacing','字距',-0.1,1,0.01)}<button id="reset-tracking" class="text-button">字距歸零</button>${slider('spacing','行距',1.2,2.8,0.1)}</section>
  <section><h3>墨色</h3><div class="choices">${[['#303a32','松煙綠'],['#202020','濃墨黑'],['#666957','苔蘚綠'],['#80433a','硃砂紅']].map(([c,n]) => `<button class="ink" data-ink="${c}" style="--ink:${c}" aria-label="${n}" title="${n}"><i></i></button>`).join('')}</div></section>
  <section><h3>紙張</h3><div class="choices">${choice('size','A4','A4')}${choice('size','Letter','美式信紙')}</div><div class="choices">${choice('paper','raw','生宣')}${choice('paper','sized','熟宣')}</div></section>`)}
<dialog id="export-dialog" aria-labelledby="export-heading"><div class="panel-heading"><h2 id="export-heading">匯出圖片</h2><button id="close-dialog" class="close" aria-label="關閉匯出">${icons.close}</button></div><div class="panel-body"><p id="export-details"></p><button id="download" class="primary wide">下載圖片</button><button id="share" class="wide">分享圖片</button><p id="export-status" role="status"></p></div></dialog>
<div id="drop" aria-hidden="true">放開以加入字型</div>
<div id="toast" role="status"></div>`;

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
  dialog.addEventListener('close', () => { document.body.classList.remove('styling'); button.setAttribute('aria-expanded', 'false'); button.focus(); });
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
setupPanel('fonts', $('#fonts-button'), { styling: true, open: openFonts });
setupPanel('settings', $('#settings'), { styling: true });
initializeOffline($('#settings-dialog .panel-body'), () => !importing && save());

function setView(view) {
  const preview = view === 'preview';
  document.body.dataset.view = view;
  $('#view-toggle').textContent = preview ? '書寫' : '預覽';
  $('#view-toggle').setAttribute('aria-label', preview ? '顯示書寫' : '顯示預覽');
}
$('#view-toggle').onclick = () => { document.activeElement?.blur(); setView(document.body.dataset.view === 'preview' ? 'write' : 'preview'); };
setView('write');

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
  for (const key of ['title', 'text', 'fontSize', 'spacing']) $('#' + key).value = state[key];
}
function loadPage() {
  state = {...defaults, ...pages.current()};
  prepared = null;
  showState();
  $('#text').scrollTop = 0;
  update();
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
  try { pages.create({...state, text:'', title:'未命名作品'}); loadPage(); setView('write'); $('#text').focus(); } catch { pageError(); }
};

// Fonts
let importing = false;
const activeFont = () => fonts.usable(state.font) ? state.font : FALLBACK;
function showFont() {
  const text = $('#text');
  text.style.fontFamily = fontStack(activeFont());
  text.style.color = state.ink;
  document.querySelectorAll('[data-font]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.font === activeFont())));
}
function listFonts() {
  $('#font-list').replaceChildren(...fonts.list().map(id => {
    const row = document.createElement('div'); row.className = 'row';
    const pick = document.createElement('button'); pick.className = 'pick-font'; pick.dataset.font = id;
    const sample = document.createElement('span'); sample.className = 'sample'; sample.textContent = '永和九年'; sample.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span'); name.className = 'font-name'; name.textContent = fonts.isBuiltIn(id) || fonts.usable(id) ? fonts.name(id) : '讀取中…';
    pick.append(sample, name);
    pick.onclick = () => { state.font = id; save(); };
    row.append(pick);
    fonts.ensure(id).then(ok => { name.textContent = ok ? fonts.name(id) : `${fonts.name(id)}（無法讀取）`; pick.disabled = !ok; sample.style.fontFamily = fontStack(id); showFont(); });
    if (!fonts.isBuiltIn(id)) {
      row.classList.add('custom-font');
      const remove = document.createElement('button'); remove.className = 'remove'; remove.textContent = '移除';
      remove.onclick = async () => {
        if (!confirm(`移除「${fonts.name(id)}」？使用此字型的頁面會改用思源宋體。`)) return;
        try { await fonts.remove(id); if (state.font === id) { state.font = FALLBACK; save(); } listFonts(); } catch { notify('無法移除此字型。'); }
      };
      row.append(remove);
    }
    return row;
  }));
  showFont();
}
async function openFonts() {
  listFonts();
  const shown = fonts.list().join();
  await fonts.ready; await fonts.refresh().catch(() => {});
  if (fonts.list().join() !== shown) listFonts();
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
  if (added.length) { state.font = added[0]; save(); }
  listFonts();
  notify([added.length === 1 ? `已加入「${fonts.name(added[0])}」` : added.length ? `已加入 ${added.length} 種字型` : '', ...failed].filter(Boolean).join('\n'));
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
const options = [['direction', 'orientation'], ['size', 'size'], ['paper', 'paper'], ['ink', 'ink']];
for (const [attribute, key] of options) document.querySelectorAll(`[data-${attribute}]`).forEach(b => { b.onclick = () => { state[key] = b.dataset[attribute]; save(); }; });
for (const key of ['title', 'text', 'fontSize', 'spacing']) $('#' + key).addEventListener('input', e => { state[key] = ['fontSize', 'spacing'].includes(key) ? Number(e.target.value) : e.target.value; save(); });
$('#characterSpacing').oninput = e => { state[spacingKey()] = Number(e.target.value); save(); };
$('#reset-tracking').onclick = () => { state[spacingKey()] = 0; save(); };

function update() {
  for (const [attribute, key] of options) document.querySelectorAll(`[data-${attribute}]`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attribute] === state[key])));
  $('#pages-button').textContent = `頁面 ${pages.list().length}`;
  const tracking = Number(state[spacingKey()]);
  $('#characterSpacing').value = tracking;
  $('#characterSpacing-value').textContent = `${tracking > 0 ? '+' : ''}${tracking.toFixed(2)}`;
  $('#reset-tracking').hidden = tracking === 0;
  $('#spacing-label').textContent = state.orientation === 'vertical' ? '欄距' : '行距';
  $('#fontSize-value').textContent = state.fontSize;
  $('#spacing-value').textContent = Number(state.spacing).toFixed(1);
  showFont();
  clearTimeout(render.timer);
  render.timer = setTimeout(render, 100);
}

// Paper
const PREVIEW_SCALE = 1.5;
let renderToken = 0, overflow = false, texture = {};
const dimensions = () => state.size === 'A4' ? [210/25.4*96, 297/25.4*96] : [816, 1056];
function random(seed) { return () => { seed = (seed*1664525+1013904223)>>>0; return seed/4294967296; }; }
function paintPaper(c, w, h) {
  const raw = state.paper === 'raw', rng = random(82);
  c.fillStyle = raw ? '#f2eddf' : '#f6f0e3';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < (raw ? 25000 : 10000); i++) {
    const x = rng()*w, y = rng()*h;
    c.strokeStyle = `rgba(108,94,67,${rng()*(raw ? .085 : .045)})`; c.lineWidth = .4;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x+rng()*(raw ? 4 : 1), y+rng()*2); c.stroke();
  }
}
function sized(canvas, scale) {
  const [w, h] = dimensions(), width = Math.round(w*scale), height = Math.round(h*scale);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const c = canvas.getContext('2d');
  c.setTransform(scale, 0, 0, scale, 0, 0);
  return [c, w, h];
}
function draw(canvas, scale) {
  const [c, w, h] = sized(canvas, scale);
  if (scale === PREVIEW_SCALE) {
    // The preview redraws while typing, so its paper texture is painted once and reused.
    const key = `${state.size}-${state.paper}`;
    if (texture.key !== key) { texture = { key, canvas: document.createElement('canvas') }; paintPaper(...sized(texture.canvas, scale)); }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(texture.canvas, 0, 0); c.restore();
  } else paintPaper(c, w, h);
  overflow = paintText(c, {...state, font: activeFont()}, w, h);
  return canvas;
}
async function prepareFont() {
  await fonts.ready;
  await fonts.ensure(state.font);
  showFont();
  // Characters missing from an imported font come from the bundled one, on every device.
  await document.fonts.load(`400 ${state.fontSize}px ${fontStack(activeFont())}`, (state.text || '墨') + VERTICAL_FORMS).catch(() => {});
}
async function render() {
  const token = ++renderToken;
  await prepareFont();
  if (token !== renderToken) return;
  const [w, h] = dimensions();
  $('#page').style.setProperty('--ratio', w / h);
  draw($('#page'), PREVIEW_SCALE);
  $('#overflow').textContent = overflow ? '紙張已滿，請縮小字級或減少文字。' : '';
}

// Export
$('#export').onclick = async () => {
  $('#export-dialog').showModal();
  $('#export-details').textContent = '';
  $('#export-status').textContent = '正在製作圖片…';
  $('#download').disabled = $('#share').disabled = true;
  try {
    await prepareFont();
    const canvas = draw(document.createElement('canvas'), 300/96);
    if (overflow) throw new Error('文字超出一頁，請縮小字級或減少文字後再匯出。');
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('圖片製作失敗，請再試一次。');
    prepared = new File([blob], (state.title.replace(/[^\p{L}\p{N}\s_-]/gu, '').trim() || '墨') + '.png', {type:'image/png'});
    $('#export-details').textContent = `${paperName()} · ${canvas.width} × ${canvas.height} 像素`;
    $('#export-status').textContent = '';
    $('#download').disabled = $('#share').disabled = false;
  } catch (e) { $('#export-status').textContent = chinese(e) || '圖片製作失敗，請再試一次。'; }
};
$('#close-dialog').onclick = () => $('#export-dialog').close();
$('#download').onclick = () => {
  if (!prepared) return;
  const url = URL.createObjectURL(prepared), a = document.createElement('a');
  a.href = url; a.download = prepared.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  $('#export-status').textContent = '圖片已下載。';
};
$('#share').onclick = async () => {
  if (!prepared) return;
  try {
    if (navigator.canShare?.({files:[prepared]})) { await navigator.share({files:[prepared], title:state.title}); $('#export-status').textContent = '分享選單已關閉。'; }
    else $('#export-status').textContent = '此瀏覽器不支援分享圖片，請先下載，再附加至對話。';
  } catch (e) { $('#export-status').textContent = e.name === 'AbortError' ? '已取消分享，圖片仍可下載。' : '無法開啟分享選單，請下載圖片後手動分享。'; }
};

// Keep the writing area above the on-screen keyboard; pinch zoom must not shrink it.
function fitEditor() { const v = window.visualViewport; document.documentElement.style.setProperty('--editor-height', `${v ? v.height*v.scale : innerHeight}px`); }
window.visualViewport?.addEventListener('resize', fitEditor); addEventListener('resize', fitEditor); fitEditor();

showState();
update();

}
