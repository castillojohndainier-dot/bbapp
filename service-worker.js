const CACHE='bullet-baller-mobile-fix-v13';
const FILES=['./','./index.html','./style.css','./app.js','./manifest.json','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('bullet-baller-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  const isAppFile=url.pathname.endsWith('/app.js')||url.pathname.endsWith('/style.css')||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/');
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    // For code/UI files, try the network first so fixes do not get stuck behind stale cached JS.
    if(isAppFile){
      try { const fresh=await fetch(event.request,{cache:'no-store'}); if(fresh.ok){cache.put(event.request,fresh.clone());return fresh;} } catch(e) {}
    }
    const cached=await cache.match(event.request);
    if(cached)return cached;
    try { const response=await fetch(event.request); if(response.ok&&url.origin===self.location.origin)cache.put(event.request,response.clone()); return response; }
    catch(e){return cache.match('./index.html');}
  })());
});
