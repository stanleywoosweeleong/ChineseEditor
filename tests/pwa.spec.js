import { test, expect } from '@playwright/test';
import fs from 'node:fs';
test('manifest has a dedicated identity and installable icons',async({page,request})=>{
 await page.goto('./');const href=await page.locator('link[rel=manifest]').getAttribute('href');const manifest=await (await request.get(href)).json();
 expect(manifest.id).toBe('/ChineseEditor/inkstone');expect(manifest.scope).toBe('/ChineseEditor/');expect(manifest.start_url).toBe('/ChineseEditor/?source=pwa');expect(manifest.display).toBe('standalone');
 for(const icon of manifest.icons){const response=await request.get('/ChineseEditor/'+icon.src);expect(response.ok()).toBeTruthy();const bytes=await response.body();const [width,height]=icon.sizes.split('x').map(Number);expect(bytes.readUInt32BE(16)).toBe(width);expect(bytes.readUInt32BE(20)).toBe(height);}
});
test('offline app, Chinese fonts, imported fonts and export survive reload without touching other app caches',async({page,context})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>{window.otherCache=caches.open('chinese-bible-test-cache').then(c=>c.put('/ChineseBible/test',new Response('other app')));});
 await page.goto('./');await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 expect(await page.evaluate(async()=> (await navigator.serviceWorker.getRegistration()).scope)).toContain('/ChineseEditor/');
 await page.locator('#text').fill('離線書寫\n清風徐來');await page.locator('#settings').click();
 const dir='node_modules/@fontsource/noto-serif-sc/files/';const font=fs.readdirSync(dir).find(f=>f.includes('-latin-400-normal.woff2'));await page.locator('#font-file').setInputFiles(dir+font);await expect(page.locator('#text')).toHaveCSS('font-family',/custom-/);const selected=await page.locator('#text').evaluate(el=>el.style.fontFamily);
 await expect(page.locator('#offline-status')).toContainText('可離線使用',{timeout:60000});
 await context.setOffline(true);await page.reload();await expect(page.locator('#text')).toHaveValue('離線書寫\n清風徐來');await expect.poll(()=>page.locator('#text').evaluate(el=>el.style.fontFamily)).toBe(selected);
 await page.locator('#settings').click();await page.locator('[data-font="Noto Sans SC"]').click();await page.locator('#close-settings').click();await page.locator('#text').fill('離線新增漢字：龍鳳山河');
 await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();await expect(page.locator('#export-details')).toContainText('2480 × 3508');
 expect(await page.evaluate(async()=>await (await caches.match('/ChineseBible/test')).text())).toBe('other app');
 const assets=await page.evaluate(async()=>{const names=await caches.keys();const own=names.find(n=>n.startsWith('inkstone-chinese-editor-v1-'));return (await (await caches.open(own)).keys()).map(r=>new URL(r.url).pathname);});
 expect(assets.every(path=>path.startsWith('/ChineseEditor/'))).toBeTruthy();expect(assets.filter(path=>path.endsWith('.woff2')).length).toBeGreaterThan(100);
});
test('updates never reload the page in front, wait for IME completion and take over once out of sight',async({page})=>{
 test.setTimeout(60000);
 const { createServer }=await import('node:http');const { resolve, extname }=await import('node:path');
 const root=resolve('dist');let update=false;
 const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(!pathname.startsWith('/ChineseEditor/')){res.writeHead(404).end();return;}
  const file=resolve(root,pathname.slice('/ChineseEditor/'.length)||'index.html');
  if(!file.startsWith(root+'/')){res.writeHead(403).end();return;}
  try{
   let body=fs.readFileSync(file);
   if(file.endsWith('/sw.js')&&update)body=Buffer.from(body.toString().replace(/inkstone-chinese-editor-v1-[a-f0-9]+/,'$&-next'));
   res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.png':'image/png'})[extname(file)]||'application/octet-stream');res.end(body);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  await page.goto(`http://127.0.0.1:${server.address().port}/ChineseEditor/`);await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.locator('#text').fill('更新後保留的文字');await page.locator('#settings').click();
  await page.locator('#text').dispatchEvent('compositionstart');
  update=true;await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});
  const waiting=()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);
  const sight=state=>page.evaluate(state=>{Object.defineProperty(document,'visibilityState',{value:state,configurable:true});document.dispatchEvent(new Event('visibilitychange'));},state);
  await page.evaluate(()=>{window.sameDocument=true;});
  await expect.poll(waiting,{timeout:30000}).toBe(true);await expect(page.locator('#offline-status')).toContainText('可離線使用');
  await sight('hidden');await page.waitForTimeout(500);expect(await waiting()).toBe(true);
  await sight('visible');await page.locator('#text').dispatchEvent('compositionend');
  await sight('hidden');await expect.poll(waiting).toBe(false);await sight('visible');
  expect(await page.evaluate(()=>window.sameDocument)).toBe(true);await expect(page.locator('#text')).toHaveValue('更新後保留的文字');
  await page.reload();await expect(page.locator('#text')).toHaveValue('更新後保留的文字');
  expect(await page.evaluate(async()=>(await caches.keys()).filter(k=>k.startsWith('inkstone-chinese-editor-v1-')).length)).toBe(2);
 }finally{await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
test('a newer release that is still downloading leaves the offline message alone',async({page})=>{
 test.setTimeout(120000);
 const { createServer }=await import('node:http');const { resolve, extname }=await import('node:path');
 const root=resolve('dist');let update=false,held=0;
 const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname,file=resolve(root,pathname.slice('/ChineseEditor/'.length)||'index.html');
  if(!pathname.startsWith('/ChineseEditor/')||!file.startsWith(root+'/')){res.writeHead(404).end();return;}
  if(update&&!file.endsWith('/sw.js')){held++;return;} // the new release never finishes downloading
  try{
   let body=fs.readFileSync(file);
   if(file.endsWith('/sw.js')&&update)body=Buffer.from(body.toString().replace(/inkstone-chinese-editor-v1-[a-f0-9]+/,'$&-next'));
   res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css'})[extname(file)]||'application/octet-stream');res.end(body);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  await page.goto(`http://127.0.0.1:${server.address().port}/ChineseEditor/`);await page.locator('#settings').click();
  await expect(page.locator('#offline-status')).toContainText('可離線使用',{timeout:60000});
  update=true;await page.evaluate(()=>{navigator.serviceWorker.getRegistration().then(reg=>reg.update());});await expect.poll(()=>held).toBeGreaterThan(0);
  await page.reload();await page.locator('#settings').click();await expect(page.locator('#offline-status')).toContainText('可離線使用');
 }finally{await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
