const CACHE = __CACHE_NAME__;
const FILES = __PRECACHE__;
const BASE = '/ChineseEditor/';
const OWN_CACHE_PREFIX = 'inkstone-chinese-editor-v1-';
const paths = new Set(FILES);
self.addEventListener('install', event => {
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Complete the entire release before it may activate, including Chinese fonts.
  // Font files carry their content hash in their name, so those already on the device are kept.
  const own=await Promise.all((await caches.keys()).filter(key=>key.startsWith(OWN_CACHE_PREFIX)).map(key=>caches.open(key))),wanted=[];
  for(const url of FILES){
   let kept;
   if(/\/assets\/.+\.woff2?$/.test(url))for(const store of own)if(kept=await store.match(url))break;
   if(kept)await cache.put(url,kept);else wanted.push(url);
  }
  for(let i=0;i<wanted.length;i+=12) await cache.addAll(wanted.slice(i,i+12).map(url=>new Request(url,{cache:'reload'})));
 })());
});
self.addEventListener('activate', event => {
 event.waitUntil((async()=>{
  // Keep the preceding release for other tabs still using its hashed assets.
  const previous=(await caches.keys()).filter(key=>key.startsWith(OWN_CACHE_PREFIX)&&key!==CACHE);
  for(const key of previous.slice(0,-1)) await caches.delete(key);
  await self.clients.claim();
 })());
});
self.addEventListener('message', event => {
 if(event.data?.type==='ACTIVATE_UPDATE') self.skipWaiting();
});
self.addEventListener('fetch', event => {
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(BASE))return;
 const shell=request.mode==='navigate'&&(url.pathname===BASE||url.pathname===BASE+'index.html');
 const asset=url.pathname.startsWith(BASE+'assets/');
 if(!shell&&!paths.has(url.pathname)&&!asset)return;
 event.respondWith((async()=>{
  const cached=await (await caches.open(CACHE)).match(shell?BASE+'index.html':url.pathname);
  if(cached)return cached;
  if(asset)for(const key of await caches.keys()){
   if(key.startsWith(OWN_CACHE_PREFIX)&&key!==CACHE){const previous=await (await caches.open(key)).match(url.pathname);if(previous)return previous;}
  }
  return fetch(request);
 })());
});
