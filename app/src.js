import '@fontsource/noto-serif-sc/400.css';
import '@fontsource/noto-sans-sc/400.css';
import './style.css';
import { openPages } from './pages.js';
import { initializeOffline } from './pwa.js';
import { paintText } from './text-layout.js';
const $ = s => document.querySelector(s);
const defaults = {text:'把日子寫成詩\n\n一窗風月，一盞清茶。\n在留白之間，安放日常。\n讓心慢下來，\n聽見文字的聲音。',title:'靜好的午後',orientation:'vertical',paper:'raw',size:'A4',font:'Noto Serif SC',fontSize:32,spacing:1.8,horizontalSpacing:0,verticalSpacing:0,margin:80,ink:'#303a32'};
let state={...defaults};try{const saved=JSON.parse(localStorage.getItem('inkstone-draft')||'{}');Object.assign(state,saved);if(saved.text!==undefined && saved.verticalSpacing===undefined)state.verticalSpacing=0.28;}catch{}
if(state.title==='A quiet afternoon')state.title='靜好的午後';
if(state.title==='Untitled page')state.title='未命名作品';
const pages=openPages(state);
state={...defaults,...pages.current()};
const paperName=()=>state.size==='Letter'?'美式信紙':'A4';
let fonts=[],db,renderToken=0,overflow=false,prepared=null;
const shareIcon='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg>';
$('#app').innerHTML=`<header><a class="brand" href="./"><span class="seal">墨</span></a><div class="header-actions"><span id="saved">● 已儲存於此裝置</span><button id="export" class="primary">匯出與分享 <span>${shareIcon}</span></button></div></header><main><aside><input id="title" aria-label="作品名稱" class="title-input" maxlength="80"><textarea id="text" aria-label="書寫內容" spellcheck="false" placeholder="從一個字開始…"></textarea><div class="text-footer"><span id="count"></span><div class="page-actions"><button id="pages-button" class="text-button" aria-haspopup="dialog">頁面</button><button id="reset" class="text-button">新增一頁</button></div></div><section><div class="section-heading">書寫方向</div><div class="segments"><button data-direction="vertical"><b>↓</b> 直書 <small>由右至左</small></button><button data-direction="horizontal"><b>→</b> 橫書 <small>由左至右</small></button></div></section><section><div class="section-heading">字型 <button id="import" class="text-button">＋ 匯入字型</button></div><select id="font" aria-label="字型"><option value="Noto Serif SC">思源宋體</option><option value="Noto Sans SC">思源黑體</option></select><input type="file" id="font-file" accept=".ttf,.otf,.woff,.woff2" multiple hidden><p class="hint" id="font-hint">匯入的字型會保存在此裝置。</p><div id="font-list"></div><label class="range-label" for="fontSize">字級 <span><output id="fontSize-value"></output> 像素</span></label><input id="fontSize" type="range" min="18" max="64"><label class="range-label" for="characterSpacing">字距 <output id="characterSpacing-value"></output></label><input id="characterSpacing" type="range" min="-0.1" max="1" step="0.01" value="0" aria-describedby="tracking-hint"><div class="tracking-footer"><span id="tracking-hint" class="hint"></span><button id="reset-tracking" class="text-button">歸零</button></div><label class="range-label" for="spacing"><span id="spacing-label">行距</span><output id="spacing-value"></output></label><input id="spacing" type="range" min="1.2" max="2.8" step="0.1"></section><section><div class="section-heading">墨色</div><div class="inks">${['#303a32','#202020','#666957','#80433a'].map((c,i)=>`<button class="ink" data-ink="${c}" style="--ink:${c}" aria-label="${['松煙綠','濃墨黑','苔蘚綠','硃砂紅'][i]}"></button>`).join('')}</div></section><div class="local-note"><span>文字與字型僅儲存於你的瀏覽器。</span></div></aside><div class="workspace"><div class="workspace-toolbar"><button id="focus" class="quiet-button">⛶ <span>專注</span></button></div><div class="canvas-space"><canvas id="page" aria-label="作品預覽"></canvas></div><div class="page-caption"><span id="paper-caption"></span><span id="overflow" role="status"></span></div><div class="paper-controls"><div class="paper-group"><span class="control-label">紙張尺寸</span><div class="small-segments"><button data-size="A4">A4 <small>210 × 297 毫米</small></button><button data-size="Letter" >美式信紙 <small>8.5 × 11 英吋</small></button></div></div><div class="paper-group"><span class="control-label">宣紙質感</span><div class="finishes"><button data-paper="raw"><i class="swatch raw"></i><span>生宣 <small>紋理柔和，質感自然</small></span></button><button data-paper="sized"><i class="swatch sized"></i><span>熟宣 <small>紙面細緻，色澤溫潤</small></span></button></div></div></div></div></main><dialog id="export-dialog"><button id="close-dialog" class="close" aria-label="關閉匯出">×</button><h2>匯出圖片</h2><p>將文字、字型與宣紙質感匯成高畫質圖片。</p><div id="export-details"></div><button id="download" class="primary">↓ 下載圖片</button><button id="share" class="share-button">${shareIcon} 分享圖片</button><p class="hint">在裝置的分享選單中選擇通訊應用程式；若無法直接分享，請先下載圖片，再附加至對話。</p><p id="export-status" role="status"></p></dialog><div id="toast" role="status"></div>`;
// Mobile views reuse the same controls and draft; no duplicate editor state.
const sidebar = $('aside');
const writing = document.createElement('div');
writing.className = 'writing-controls';
while (sidebar.firstElementChild && sidebar.firstElementChild.tagName !== 'SECTION') writing.append(sidebar.firstElementChild);
sidebar.prepend(writing);
const styling = document.createElement('div');
styling.className = 'styling-controls';
sidebar.querySelectorAll('section, .local-note').forEach(node => styling.append(node));
const settings = document.createElement('dialog');
settings.id = 'settings-dialog';
settings.setAttribute('aria-labelledby', 'settings-title');
settings.innerHTML = `<div class="settings-heading"><h2 id="settings-title">設定</h2><button id="close-settings" class="close" aria-label="關閉設定" autofocus>×</button></div>`;
styling.append($('.paper-controls'));
settings.append(styling);
initializeOffline(styling,()=>save());
document.body.append(settings);
const settingsButton = document.createElement('button');
settingsButton.id = 'settings';
settingsButton.className = 'icon-button';
settingsButton.setAttribute('aria-label', '設定');
settingsButton.setAttribute('title', '設定');
settingsButton.setAttribute('aria-haspopup', 'dialog');
settingsButton.setAttribute('aria-controls', 'settings-dialog');
settingsButton.setAttribute('aria-expanded', 'false');
settingsButton.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="9" cy="18" r="2" fill="currentColor"/></svg>';
$('.header-actions').append(settingsButton);
settingsButton.onclick = () => { settings.showModal(); settingsButton.setAttribute('aria-expanded','true'); document.body.classList.add('settings-open'); };
$('#close-settings').onclick = () => settings.close();
settings.addEventListener('close', () => { settingsButton.setAttribute('aria-expanded','false'); document.body.classList.remove('settings-open'); settingsButton.focus(); });
settings.addEventListener('click', event => { if(event.target !== settings) return; const rect=settings.getBoundingClientRect(); if(event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) settings.close(); });
const viewToggle = document.createElement('button');
viewToggle.id = 'view-toggle';
viewToggle.className = 'view-toggle';
viewToggle.textContent = '預覽';
viewToggle.setAttribute('aria-label', '顯示預覽');
$('.header-actions').prepend(viewToggle);
document.body.dataset.view = 'write';
viewToggle.onclick = () => {
  document.activeElement?.blur();
  const preview = document.body.dataset.view !== 'preview';
  document.body.dataset.view = preview ? 'preview' : 'write';
  viewToggle.textContent = preview ? '書寫' : '預覽';
  viewToggle.setAttribute('aria-label', preview ? '顯示書寫' : '顯示預覽');
  window.scrollTo({top:0, behavior:'instant'});
};
$('#export').setAttribute('aria-label', '匯出與分享');
$('#export').innerHTML = `<span class="export-label">匯出與分享</span>${shareIcon}`;
const mobileLayout = matchMedia('(max-width: 767px)');
mobileLayout.addEventListener('change', () => { if(mobileLayout.matches) { document.body.classList.remove('focused'); $('#focus span').textContent='專注'; } });

for(const key of ['title','text','font','fontSize','spacing']) $('#'+key).value=state[key];
function notify(message){(document.querySelector('dialog[open]')||document.body).append($('#toast'));$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#toast').classList.remove('show'),4500);}
function save(){prepared=null;let saved=true;try{pages.save(state);$('#saved').textContent='● 已儲存於此裝置';try{localStorage.setItem('inkstone-draft',JSON.stringify(state));}catch{}}catch{$('#saved').textContent='目前無法儲存';saved=false;}update();return saved;}
function loadPage(){state={...defaults,...pages.current()};prepared=null;for(const key of ['title','text','font','fontSize','spacing'])$('#'+key).value=state[key];$('#text').scrollTop=0;update();}
function pageError(){notify('無法儲存頁面，請先複製文字備份，再檢查裝置儲存空間。');}
const pagesDialog=document.createElement('dialog');pagesDialog.id='pages-dialog';pagesDialog.setAttribute('aria-labelledby','pages-heading');pagesDialog.innerHTML='<div class="settings-heading"><h2 id="pages-heading">頁面</h2><button id="close-pages" class="close" aria-label="關閉頁面">×</button></div><div id="page-list"></div><p class="hint pages-note">所有頁面儲存於此裝置。清除網站資料將一併移除頁面。</p>';document.body.append(pagesDialog);
function listPages(){const list=$('#page-list');list.replaceChildren();for(const item of pages.list()){
 const row=document.createElement('div');row.className='saved-page';
 const open=document.createElement('button');open.className='open-page';open.setAttribute('aria-current',String(item.active));
 const title=document.createElement('strong');title.textContent=item.data.title||'未命名作品';
 const excerpt=document.createElement('span');excerpt.textContent=item.data.text.replace(/\s+/g,' ').slice(0,55)||'空白頁';open.append(title,excerpt);
 open.onclick=()=>{try{if(!save()){pageError();return;}pages.select(item.id);loadPage();pagesDialog.close();}catch{pageError();}};
 row.append(open);if(pages.list().length>1){const remove=document.createElement('button');remove.className='delete-page';remove.textContent='刪除';remove.setAttribute('aria-label',`刪除「${item.data.title||'未命名作品'}」`);remove.onclick=()=>{if(!confirm('確定刪除此頁？此操作無法復原。'))return;try{if(!save()){pageError();return;}pages.remove(item.id);loadPage();listPages();}catch{pageError();}};row.append(remove);}list.append(row);
}}
$('#pages-button').onclick=()=>{listPages();pagesDialog.showModal();};$('#close-pages').onclick=()=>pagesDialog.close();
function fitEditor(){document.documentElement.style.setProperty('--editor-height',`${window.visualViewport?.height||window.innerHeight}px`);}
window.visualViewport?.addEventListener('resize',fitEditor);window.addEventListener('resize',fitEditor);fitEditor();

function update(){for(const [attr,key] of [['direction','orientation'],['size','size'],['paper','paper'],['ink','ink']]) document.querySelectorAll('[data-'+attr+']').forEach(b=>{const active=b.dataset[attr]===state[key];b.classList.toggle('active',active);b.setAttribute('aria-pressed',active);});$('#pages-button').textContent=`頁面 · ${pages.list().length}`;const tracking=state.orientation==='vertical'?state.verticalSpacing:state.horizontalSpacing;$('#characterSpacing').value=tracking;$('#characterSpacing-value').textContent=`${tracking>0?'+':''}${Number(tracking).toFixed(2)} 字寬`;$('#tracking-hint').textContent=state.orientation==='vertical'?'直書字距：零代表一個字身高度':'橫書字距：零保留字型原有間距';$('#spacing-label').textContent=state.orientation==='vertical'?'欄距':'行距';$('#count').textContent=`${Array.from(state.text.replace(/\s/g,'')).length} 字`;$('#fontSize-value').textContent=state.fontSize;$('#spacing-value').textContent=Number(state.spacing).toFixed(1);$('#paper-caption').textContent=`${paperName()} · ${state.paper==='raw'?'生宣':'熟宣'} · ${state.orientation==='vertical'?'直書':'橫書'}`;clearTimeout(render.timer);render.timer=setTimeout(render,100);}
const dimensions=()=>state.size==='A4'?[210/25.4*96,297/25.4*96]:[816,1056];
function random(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function draw(canvas,scale=1){const [w,h]=dimensions();canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);const c=canvas.getContext('2d');c.scale(scale,scale);c.fillStyle=state.paper==='raw'?'#f2eddf':'#f6f0e3';c.fillRect(0,0,w,h);const rng=random(82);const raw=state.paper==='raw';for(let i=0;i<(raw?25000:10000);i++){const x=rng()*w,y=rng()*h;c.strokeStyle=`rgba(108,94,67,${rng()*(raw?.085:.045)})`;c.lineWidth=.4;c.beginPath();c.moveTo(x,y);c.lineTo(x+rng()*(raw?4:1),y+rng()*2);c.stroke();}overflow=paintText(c,state,w,h);
return canvas;}
async function render(){const token=++renderToken;await document.fonts.load(`400 ${state.fontSize}px "${state.font}"`,state.text||'墨');if(token!==renderToken)return;draw($('#page'),1.5);$('#overflow').textContent=overflow?'紙張已滿，請縮小字級或減少文字。':'';}
for(const key of ['title','text','font','fontSize','spacing']) $('#'+key).addEventListener('input',e=>{state[key]=['fontSize','spacing'].includes(key)?Number(e.target.value):e.target.value;save();});
for(const [attr,key] of [['direction','orientation'],['size','size'],['paper','paper'],['ink','ink']])document.querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=()=>{state[key]=b.dataset[attr];save();});
$('#characterSpacing').oninput=e=>{state[state.orientation==='vertical'?'verticalSpacing':'horizontalSpacing']=Number(e.target.value);save();};
$('#reset-tracking').onclick=()=>{state[state.orientation==='vertical'?'verticalSpacing':'horizontalSpacing']=0;save();};
$('#focus').onclick=()=>{document.body.classList.toggle('focused');$('#focus span').textContent=document.body.classList.contains('focused')?'離開專注':'專注';};
$('#reset').onclick=()=>{if(!save()){pageError();return;}try{pages.create({...state,text:'',title:'未命名作品'});loadPage();document.body.dataset.view='write';viewToggle.textContent='預覽';viewToggle.setAttribute('aria-label','顯示預覽');$('#text').focus();}catch{pageError();}};
function transaction(mode,action){return new Promise((resolve,reject)=>{const tx=db.transaction('fonts',mode);const request=action(tx.objectStore('fonts'));tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
async function loadFont(record){const face=new FontFace(record.id,record.data);await face.load();document.fonts.add(face);fonts.push({...record,face});const option=new Option(record.name,record.id);$('#font').add(option);const row=document.createElement('div');row.className='font-row';const label=document.createElement('span');label.textContent=record.name;const button=document.createElement('button');button.textContent='移除';button.onclick=async()=>{try{await transaction('readwrite',s=>s.delete(record.id));document.fonts.delete(face);fonts=fonts.filter(f=>f.id!==record.id);option.remove();row.remove();if(state.font===record.id){state.font='Noto Serif SC';$('#font').value=state.font;save();}}catch{notify('無法移除此字型。');}};row.append(label,button);$('#font-list').append(row);}
async function initFonts(){try{db=await new Promise((resolve,reject)=>{const r=indexedDB.open('inkstone',1);r.onupgradeneeded=()=>r.result.createObjectStore('fonts',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});const records=await transaction('readonly',s=>s.getAll());for(const record of records)await loadFont(record);if(![...$('#font').options].some(o=>o.value===state.font))state.font='Noto Serif SC';$('#font').value=state.font;}catch{$('#font-hint').textContent='此瀏覽器目前無法儲存字型。';}update();}
$('#import').onclick=()=>$('#font-file').click();$('#font-file').onchange=async e=>{for(const file of e.target.files){try{if(!db)throw new Error('目前無法在此裝置儲存字型。');if(!/\.(ttf|otf|woff2?)$/i.test(file.name))throw new Error('請選擇 TTF、OTF、WOFF 或 WOFF2 格式的字型檔。');if(file.size>40*1024*1024)throw new Error('請選擇小於 40 百萬位元組的字型檔。');const record={id:'custom-'+crypto.randomUUID(),name:file.name.replace(/\.[^.]+$/,''),data:await file.arrayBuffer()};await new FontFace(record.id,record.data).load();await transaction('readwrite',s=>s.put(record));await loadFont(record);state.font=record.id;$('#font').value=record.id;navigator.storage?.persist?.().catch(()=>{});save();notify('字型已匯入並儲存於此裝置。');}catch(error){notify(/[\u3400-\u9fff]/.test(error.message||'')?error.message:'無法載入此字型，請確認檔案格式。');}}e.target.value='';};
$('#export').onclick=async()=>{$('#export-dialog').showModal();$('#export-status').textContent='正在製作圖片…';$('#download').disabled=$('#share').disabled=true;try{await document.fonts.load(`400 ${state.fontSize}px "${state.font}"`,state.text||'墨');const canvas=draw(document.createElement('canvas'),300/96);if(overflow)throw new Error('文字超出一頁，請縮小字級或減少文字後再匯出。');const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('圖片製作失敗，請再試一次。');prepared=new File([blob],(state.title.replace(/[^\p{L}\p{N}\s_-]/gu,'').trim()||'墨')+'.png',{type:'image/png'});$('#export-details').textContent=`${paperName()} · ${canvas.width} × ${canvas.height} 像素 · 每英吋 300 點列印`;$('#export-status').textContent='圖片已準備好，可以下載或分享。';$('#download').disabled=$('#share').disabled=false;}catch(e){$('#export-status').textContent=/[\u3400-\u9fff]/.test(e.message||'')?e.message:'圖片製作失敗，請再試一次。';}};
$('#close-dialog').onclick=()=>$('#export-dialog').close();$('#download').onclick=()=>{if(!prepared)return;const url=URL.createObjectURL(prepared);const a=document.createElement('a');a.href=url;a.download=prepared.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);$('#export-status').textContent='圖片已下載，可附加至通訊應用程式的對話。';};$('#share').onclick=async()=>{if(!prepared)return;try{if(navigator.canShare?.({files:[prepared]})){await navigator.share({files:[prepared],title:state.title});$('#export-status').textContent='分享選單已關閉。';}else{$('#export-status').textContent='此瀏覽器不支援分享圖片，請先下載，再附加至對話。';}}catch(e){$('#export-status').textContent=e.name==='AbortError'?'已取消分享，圖片仍可下載。':'無法開啟分享選單，請下載圖片後手動分享。';}};
initFonts();
