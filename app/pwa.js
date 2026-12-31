export function initializeOffline(settings) {
 const section=document.createElement('section');
 section.innerHTML='<div class="section-heading">App & offline <span>離線</span></div><p class="hint" id="offline-status" role="status">Preparing offline access…</p><button id="app-update" class="text-button" hidden>Update & reload</button><p class="hint">Install from your browser’s menu. On iPhone: Share → Add to Home Screen. Offline access is ready after the app finishes saving its files.</p>';
 settings.append(section);
 const status=section.querySelector('#offline-status'),button=section.querySelector('#app-update');
 if(!('serviceWorker' in navigator)||!import.meta.env.PROD){status.textContent='Offline mode is available in the published app.';return;}
 let applyUpdate=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applyUpdate)location.reload();});
 navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{
  const ready=()=>{status.textContent='Ready offline · app and built-in fonts saved on this device.';};
  const waiting=()=>{status.textContent='An update is ready. Your draft and imported fonts will be kept.';button.hidden=false;};
  button.onclick=()=>{if(reg.waiting){applyUpdate=true;button.disabled=true;reg.waiting.postMessage({type:'ACTIVATE_UPDATE'});}};
  if(reg.waiting)waiting();else if(reg.active)ready();
  const watch=worker=>worker?.addEventListener('statechange',()=>{
   if(worker.state==='installed'){if(navigator.serviceWorker.controller)waiting();}
   if(worker.state==='activated')ready();
   if(worker.state==='redundant')status.textContent='Offline setup did not finish. Reopen online to retry.';
  });
  watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));
  navigator.serviceWorker.ready.then(()=>{if(!reg.waiting)ready();});
  reg.update().catch(()=>{});
 }).catch(()=>{status.textContent='Offline setup is unavailable. You can keep writing while online.';});
}
