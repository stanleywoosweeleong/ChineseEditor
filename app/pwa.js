export function initializeOffline(settings, beforeReload=()=>true) {
 const section=document.createElement('section');
 section.innerHTML='<div class="section-heading">應用程式與離線使用</div><p class="hint" id="offline-status" role="status">正在準備離線使用…</p><p class="hint">新版本下載完成後會自動儲存並更新。可從瀏覽器選單安裝；蘋果手機請點選「分享」→「加入主畫面」。</p>';
 settings.append(section);
 const status=section.querySelector('#offline-status');
 if(!('serviceWorker' in navigator)||!import.meta.env.PROD){status.textContent='正式版本支援離線使用。';return;}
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
 navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{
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
