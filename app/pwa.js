// Returns a function that takes the state of the built-in fonts: offline use is announced only
// once they are saved too.
export function initializeOffline(settings, beforeReload=()=>true,settled=Promise.resolve()) {
 const section=document.createElement('section');
 section.innerHTML='<h3>離線使用</h3><p class="hint" id="offline-status" role="status">正在準備離線使用…</p><p class="hint" id="install-hint">安裝到手機：按瀏覽器的「分享」或選單，再選「加入主畫面」。</p>';
 if(matchMedia('(display-mode:standalone)').matches||navigator.standalone||!matchMedia('(pointer:coarse)').matches)section.querySelector('#install-hint').remove();
 settings.append(section);
 const status=section.querySelector('#offline-status');
 if(!('serviceWorker' in navigator)||!import.meta.env.PROD){status.textContent='正式版本支援離線使用。';return ()=>{};}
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
 const join=()=>navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{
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
