const CACHE='upe-central-public-v1';
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(['/central/','/central-icon-192.png','/central-icon-512.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('upe-central-public-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{
 if(event.data?.type!=='CACHE_PUBLIC_ASSETS'||!event.source?.url||!new URL(event.source.url).pathname.startsWith('/central/'))return;
 const urls=(Array.isArray(event.data.urls)?event.data.urls:[]).filter(value=>{try{const u=new URL(value);return u.origin===self.location.origin&&u.pathname.startsWith('/assets/')&&/\.(?:js|css|woff2?)$/.test(u.pathname)}catch{return false}}).slice(0,80);
 event.waitUntil(caches.open(CACHE).then(cache=>Promise.all(urls.map(url=>cache.add(url).catch(()=>{})))));
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 // Nunca intercepta APIs, dados de atendimento, links privados ou páginas administrativas.
 if(url.pathname.startsWith('/api/')||url.pathname.includes('/acompanhar'))return;
 const shell=url.pathname==='/central/';
 const asset=url.pathname.startsWith('/assets/')&&/\.(?:js|css|woff2?)$/.test(url.pathname)||/^\/(?:central-icon-(?:192|512)\.png|upe-negativo\.png|upe-colorido\.png)$/.test(url.pathname);
 if(!shell&&!asset)return;
 event.respondWith(fetch(request).then(response=>{
  if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)));}
  return response;
 }).catch(async()=>{const cached=await caches.match(request);return cached||new Response('Sem conexão. Abra a Central novamente quando tiver internet.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}));
});
