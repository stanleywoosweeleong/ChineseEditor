import '@fontsource/noto-serif-sc/400.css';
import '@fontsource/noto-sans-sc/400.css';
import './style.css';
import { createFonts, FALLBACK } from './fonts.js';
import { masters } from './masters.js';
import { openPages } from './pages.js';
import { initializeOffline } from './pwa.js';
import { paintText, fontStack, VERTICAL_FORMS } from './text-layout.js';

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
<p id="font-status" class="notice calm" role="status"></p>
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
  try { pages.create({...state, text:'', title:'未命名作品'}); loadPage(); setView('write'); $('#text').focus(); } catch { pageError(); }
};

// Fonts
let importing = false;
const activeFont = () => { const id = fonts.resolve(state.font); return fonts.usable(id) ? id : FALLBACK; };
function showFont() {
  const text = $('#text'), id = fonts.resolve(state.font), chosen = fonts.has(id) ? id : FALLBACK;
  text.style.fontFamily = fontStack(activeFont());
  text.style.color = state.ink;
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
  if (ok) update();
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
      try { await fonts.remove(id); if (state.font === id && fonts.resolve(id) === id) { state.font = FALLBACK; save(); } useFont(); listFonts(); } catch { notify('無法移除此字型。'); }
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
async function prepareFont(complete = false) {
  await fonts.ready;
  const id = fonts.resolve(state.font);
  if (complete || !fonts.isMaster(id)) await fonts.ensure(id);
  if (complete && fonts.isMaster(id) && !fonts.usable(id)) throw new Error(`${fonts.name(id)}尚未下載，請連線後再匯出。`);
  showFont();
  // Characters missing from the chosen font come from the bundled one, on every device.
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
    await prepareFont(true);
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
fonts.ready.then(useFont);

// Once the app itself is ready offline, save the master fonts in the background.
const mastersStatus = document.createElement('p'); mastersStatus.className = 'hint'; mastersStatus.id = 'masters-status';
$('#offline-status').after(mastersStatus);
const saveMasters = () => masters.saveAll((count, step) => {
  mastersStatus.textContent = count === masters.list.length ? '六種書體可離線使用。'
    : step === 'thrifty' ? '六種書體在選用時下載。'
    : `六種書體已下載 ${count}／${masters.list.length}${{ waiting: '，連線後繼續。', full: '，裝置空間不足。' }[step] || '…'}`;
});
navigator.serviceWorker?.ready.then(saveMasters);
addEventListener('online', () => { useFont(); navigator.serviceWorker?.ready.then(saveMasters); });
