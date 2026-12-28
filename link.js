// The encrypted line to the PC. The code that was scanned holds its addresses, the fingerprint of its certificate and a
// secret; that part of a link (after #) is never sent to any server.
const MiB=1048576,bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
function readLink(hash){const q=new URLSearchParams(hash.slice(1)),a=(q.get('a')||'').split(',').filter(x=>/^\d{1,3}(\.\d{1,3}){3}$/.test(x)||x==='localhost'),h=q.get('h')||'',k=q.get('k')||'',p=+q.get('p');return a.length&&h.length===43&&k&&p?{a,p,h,k}:null}
async function dial(link,wrong){
  const print=bytes(link.h);if(wrong)print[0]^=255;
  const tries=link.a.map(a=>new WebTransport(`https://${a}:${link.p}/glassnotch`,{serverCertificateHashes:[{algorithm:'sha-256',value:print.buffer}]}));
  for(const t of tries)t.closed.catch(()=>{});
  let timer;const late=new Promise((_,no)=>timer=setTimeout(()=>no(new Error('No answer within 12 seconds')),12000));
  try{const t=await Promise.race([Promise.any(tries.map(t=>t.ready.then(()=>t))),late]);for(const o of tries)if(o!==t)try{o.close()}catch{}return t}
  catch(e){for(const o of tries)try{o.close()}catch{}throw e.errors?e.errors[0]:e}finally{clearTimeout(timer)}
}
async function open(line,link,ask,more){const s=await line.createBidirectionalStream(),w=s.writable.getWriter();await w.write(new TextEncoder().encode(JSON.stringify({key:link.k,...ask})+'\n'));if(more)await more(w);await w.close();return s.readable.getReader()}
async function text(reader){let t='';const d=new TextDecoder();for(;;){const{value,done}=await reader.read();if(done)return t;t+=d.decode(value,{stream:true})}}
