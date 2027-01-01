// Returns a function that takes the state of the built-in fonts: offline use is announced only
// once they are saved too.
export function initializeOffline(settings, beforeReload=()=>true) {
 const section=document.createElement('section');
 section.innerHTML='<h3>離線使用</h3><p class="hint" id="offline-status" role="status">正在準備離線使用…</p><p class="hint" id="install-hint">安裝到手機：按瀏覽器的「分享」或選單，再選「加入主畫面」。</p>';
 if(matchMedia('(display-mode:standalone)').matches||navigator.standalone||!matchMedia('(pointer:coarse)').matches)section.querySelector('#install-hint').remove();
 settings.append(section);
 const status=section.querySelector('#offline-status');
 if(!('serviceWorker' in navigator)||!import.meta.env.PROD){status.textContent='正式版本支援離線使用。';return ()=>{};}
 const lines={saved:'可離線使用，已啟用自動更新。',saving:'正在準備離線使用…',waiting:'離線設定尚未完成，連線後會再試一次。',full:'裝置空間不足，部分字型需連線使用。',thrifty:'可離線使用，書法字型在選用時下載。'};
 // What holds an update back comes first, then the saved version. A newer release that is
 // downloading, waiting or failing never changes the message: the saved one still works offline.
 let appReady=false,fontState='saving',firstSave=lines.saving,held='';
 const tell=()=>{status.textContent=held||(appReady?lines[fontState]:firstSave);};
 // Not inside register(): the browser keeps that waiting while a newer release downloads.
 navigator.serviceWorker.ready.then(()=>{appReady=true;tell();});
 let composing=false,controlled=!!navigator.serviceWorker.controller,reloading=false,pendingReload=false,registration;
 const canProceed=()=>{
  held=composing?'新版本已準備好，完成選字後會自動更新。':!beforeReload()?'目前無法儲存，暫停更新以保留文字。請先備份內容並檢查儲存空間。':'';
  tell();
  return !held;
 };
 const reload=()=>{if(reloading||!canProceed())return;reloading=true;location.reload();};
 const apply=()=>{if(pendingReload)reload();else if(registration?.waiting&&canProceed())registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});};
 document.addEventListener('compositionstart',()=>{composing=true;});
 document.addEventListener('compositionend',()=>{composing=false;setTimeout(apply,0);});
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled){pendingReload=true;reload();}controlled=true;});
 const watch=worker=>worker?.addEventListener('statechange',()=>{
  if(worker.state==='installed'&&navigator.serviceWorker.controller)setTimeout(apply,0);
  if(worker.state==='redundant'){firstSave=lines.waiting;tell();}
 });
 const join=()=>navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{
  if(reg===registration)return;
  registration=reg;
  watch(reg.installing);reg.addEventListener('updatefound',()=>{firstSave=lines.saving;tell();watch(reg.installing);});
  apply();
 }).catch(()=>{firstSave='目前無法設定離線使用，連線時仍可繼續書寫。';tell();});
 // A first save that failed starts again here; later this looks for a newer release.
 const check=()=>{if(document.visibilityState!=='visible')return;apply();if(appReady)registration?.update().catch(()=>{});else join();};
 window.addEventListener('online',check);window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
 setInterval(check,30000);join().then(check);
 return state=>{fontState=state;tell();};
}
