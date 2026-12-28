const C='zoomdex-7',M='zoomdex-modello-1',FISSI=/\/vendor\/|\.bin\d$/;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(Promise.all([caches.open(M).then(c=>c.addAll(['vendor/ort.wasm.min.js','vendor/ort-wasm-simd-threaded.mjs','vendor/ort-wasm-simd-threaded.wasm'])),caches.open(C).then(c=>c.addAll(['./','app.js','avatar.js','curiosita.js','poster.js','occhio.js','modello/testa.json','manifest.webmanifest','icon.svg']))]))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==M).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// Il modello si scarica una volta sola. Il resto: rete prima, copia salvata se manca la connessione. Le chiamate al server non si salvano.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.protocol.startsWith('http')||u.pathname.startsWith('/api/'))return;
 const f=FISSI.test(u.pathname),n=f?M:C,rete=()=>fetch(e.request).then(r=>{if(r.ok||r.type==='opaque'){const k=r.clone();e.waitUntil(caches.open(n).then(c=>c.put(e.request,k)))}return r});
 e.respondWith(f?caches.match(e.request).then(r=>r||rete()):rete().catch(()=>caches.match(e.request,{ignoreSearch:true})))});
