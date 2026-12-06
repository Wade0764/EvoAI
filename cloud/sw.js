/* EvoAI service worker: caches the app shell only. Never touches Supabase (auth, REST, storage). */
var CACHE='evoai-shell-v43-firstvisit';
var KEEP=/^evoai-dt-/;   /* document thumbnail cache (p18), owned by the page */
var SHELL=['./','index.html','app.css?v=43','app.js?v=43','vendor.js?v=43','assets/lockup.webp','assets/mark.webp','assets/emblem.webp','assets/centre.webp','assets/carbon-twill.webp','assets/inter.woff','assets/evodisplay.woff','assets/cormorant.woff','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','icons/favicon-32.png','icons/favicon-16.png','icons/icon-maskable-512.png','icons/icon-maskable-192.png','icons/favicon.ico'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){return Promise.all(SHELL.map(function(u){return c.add(u).catch(function(){});}));}).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==CACHE&&!KEEP.test(k);}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(e){
  var req=e.request,url=new URL(req.url);
  if(req.method!=='GET')return;
  if(url.origin!==self.location.origin)return;            /* Supabase and everything cross-origin: network only */
  if(/supabase/i.test(url.hostname)||/\/(auth|rest|storage|functions)\/v1\//.test(url.pathname))return;
  /* v25b: pages are network-first so an installed PWA gets a new release on the next launch (cache only when offline) */
  if(req.mode==='navigate'){e.respondWith(fetch(req).then(function(res){if(res&&res.ok&&res.type==='basic'){var cp=res.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}return res;}).catch(function(){return caches.match(req).then(function(h){return h||caches.match('./').then(function(x){return x||caches.match('index.html');});});}));return;}
  e.respondWith(caches.match(req).then(function(hit){
    var net=fetch(req).then(function(res){
      if(res&&res.ok&&res.type==='basic'){var cp=res.clone();caches.open(CACHE).then(function(c){c.put(req,cp);});}
      return res;
    }).catch(function(){return hit||(req.mode==='navigate'?caches.match('index.html'):undefined);});
    return hit||net;
  }));
});
