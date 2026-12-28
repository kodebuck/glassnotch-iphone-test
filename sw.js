// Turns the pieces the page receives into an ordinary download of the browser's, one piece at a time.
const waiting=new Map();
addEventListener('install',()=>skipWaiting());addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('message',e=>{if(e.data&&e.data.id){waiting.set(e.data.id,{...e.data,port:e.ports[0]});e.source.postMessage({ready:e.data.id})}});
addEventListener('fetch',e=>{const m=new URL(e.request.url).pathname.match(/\/save\/([\w-]+)$/);if(!m)return;const j=waiting.get(m[1]);if(!j){e.respondWith(new Response('This download is over.',{status:404}));return}waiting.delete(m[1]);
  let give;j.port.onmessage=x=>{const g=give;give=null;g&&g(x.data)};
  const body=new ReadableStream({async pull(c){const v=await new Promise(ok=>{give=ok;j.port.postMessage('more')});if(v===null)c.close();else if(v==='error')c.error(new Error('stopped'));else c.enqueue(v)},cancel(){j.port.postMessage('stop')}},{highWaterMark:2});
  e.respondWith(new Response(body,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(j.size),'Content-Disposition':`attachment; filename="${j.name}"`}}))});
