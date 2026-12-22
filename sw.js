const CACHE='hc-v28';
const ASSETS=['./','index.html','jarvis.js','manifest.json','icon-192.png','icon-512.png'];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await Promise.all(ASSETS.map(async path=>{
      try{
        const request=new Request(new URL(path,self.registration.scope).href,{cache:'reload'});
        const response=await fetch(request);
        if(response.ok)await cache.put(request,response);
      }catch(error){
        /* A single optional asset must not prevent the app shell updating. */
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('hc-v')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith((async()=>{
    try{
      /* Bypass the browser HTTP cache so installed PWAs don't pin old HTML/JS. */
      const freshRequest=new Request(request,{cache:'reload'});
      const response=await fetch(freshRequest);
      if(response&&response.ok){
        const cache=await caches.open(CACHE);
        await cache.put(request,response.clone());
      }
      return response;
    }catch(error){
      const cached=await caches.match(request);
      if(cached)return cached;
      if(request.mode==='navigate'){
        const shell=await caches.match(new URL('index.html',self.registration.scope).href);
        if(shell)return shell;
      }
      return Response.error();
    }
  })());
});
