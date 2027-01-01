const KEY = 'inkstone-pages-v1';
export function openPages(initial) {
 let library;
 try {
  const stored=JSON.parse(localStorage.getItem(KEY)||'null');
  if(stored?.pages?.length && stored.pages.every(p=>typeof p.id==='string' && p.data && typeof p.data.text==='string'))library=stored;
 } catch {}
 if(!library){const id=crypto.randomUUID();library={active:id,pages:[{id,data:{...initial},updated:Date.now()}]};}
 if(!library.pages.some(p=>p.id===library.active))library.active=library.pages[0].id;
 function fresh(){try{const stored=JSON.parse(localStorage.getItem(KEY)||'null');if(stored?.pages?.length)return stored;}catch{}return library;}
 function commit(next){localStorage.setItem(KEY,JSON.stringify(next));library=next;}
 return {
  current:()=>({...library.pages.find(p=>p.id===library.active).data}),
  list:()=>library.pages.map(p=>({...p,active:p.id===library.active})),
  save(data){commit({...library,pages:fresh().pages.map(p=>p.id===library.active?{...p,data:{...data},updated:Date.now()}:p)});},
  create(data){const id=crypto.randomUUID();commit({...library,active:id,pages:[...fresh().pages,{id,data:{...data},updated:Date.now()}]});},
  select(id){if(library.pages.some(p=>p.id===id))commit({...library,active:id});},
  remove(id){const pages=fresh().pages.filter(p=>p.id!==id);if(!pages.length)throw new Error('請至少保留一頁。');commit({...library,pages,active:library.active===id?pages[0].id:library.active});}
 };
}
