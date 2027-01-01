import '@fontsource/noto-serif-sc/400.css';
import '@fontsource/noto-sans-sc/400.css';
import './style.css';
import { createFonts, FALLBACK } from './fonts.js';
import { masters } from './masters.js';
import { openPages } from './pages.js';
import { initializeOffline } from './pwa.js';
import { carryAligns, setAligns } from './align.js';
import { createEditor } from './editor.js';
import { fingerprint, keepLastPage, PICTURE_SCALE, readLastPage } from './last-page.js';
import { followKeyboard, pointer } from './viewport.js';
import { carryKept, loadTable, tableReady, toTraditional } from './traditional.js';
import { shown, took, tookNow } from './timing.js';
import { layoutText, paintText, spill, fontStack, VERTICAL_FORMS, WEIGHTS } from './text-layout.js';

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
const editor = createEditor({ text: $('#text'), sheet: $('.sheet'), stage: $('.stage'), workspace: $('.workspace'), caret: $('#caret'), marks: $('#marks') }, { onZoom: on => { zoomed = on; document.body.classList.toggle('typing', on); paint();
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
// so one button does both. An iPad says it is a Mac, but a Mac has no touch screen.
const oneButton = sharing && (/iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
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
