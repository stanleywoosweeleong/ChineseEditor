export function initializeOffline(settings) {
 const section=document.createElement('section');
 section.innerHTML='<div class="section-heading">應用程式與離線使用</div><p class="hint" id="offline-status" role="status">正在準備離線使用…</p><button id="app-update" class="text-button" hidden>更新並重新載入</button><p class="hint">可從瀏覽器選單安裝；蘋果手機請點選「分享」→「加入主畫面」。待檔案儲存完成後，即可離線使用。</p>';
 settings.append(section);
 const status=section.querySelector('#offline-status'),button=section.querySelector('#app-update');
 if(!('serviceWorker' in navigator)||!import.meta.env.PROD){status.textContent='正式版本支援離線使用。';return;}
 let applyUpdate=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applyUpdate)location.reload();});
 navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{
  const ready=()=>{status.textContent='可離線使用，程式與內建字型已儲存於此裝置。';};
  const waiting=()=>{status.textContent='新版本已準備好，更新後會保留草稿與匯入的字型。';button.hidden=false;};
  button.onclick=()=>{if(reg.waiting){applyUpdate=true;button.disabled=true;reg.waiting.postMessage({type:'ACTIVATE_UPDATE'});}};
  if(reg.waiting)waiting();else if(reg.active)ready();
  const watch=worker=>worker?.addEventListener('statechange',()=>{
   if(worker.state==='installed'){if(navigator.serviceWorker.controller)waiting();}
   if(worker.state==='activated')ready();
   if(worker.state==='redundant')status.textContent='離線設定尚未完成，請連線後重新開啟以重試。';
  });
  watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));
  navigator.serviceWorker.ready.then(()=>{if(!reg.waiting)ready();});
  reg.update().catch(()=>{});
 }).catch(()=>{status.textContent='目前無法設定離線使用，連線時仍可繼續書寫。';});
}
