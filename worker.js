// Moves the data, away from the page, so the page stays smooth. Never holds more than a few pieces at a time.
importScripts('link.js');
let link,line;const NAME='incoming.bin';
const connected=async()=>{if(!line){line=await dial(link);const mine=line;line.closed.catch(()=>{}).finally(()=>{if(line===mine)line=null})}return line};
const jobs={
  async start(m){link=m.link;await connected();const t=performance.now(),r=await text(await open(line,link,{do:'hello'}));if(r!=='GlassNotch')throw new Error('Odd answer');return Math.round(performance.now()-t)},
  async wrong(){try{(await dial(link,true)).close();return 'accepted'}catch{return 'refused'}},
  async put(m,tell){await connected();const block=new Uint8Array(MiB).fill(7),t=performance.now();
    const r=await open(line,link,{do:'put'},async w=>{for(let i=0;i<m.size/MiB;i++){await w.ready;await w.write(block);if(i%8===0)tell(i*MiB)}});
    const n=+await text(r);if(n!==m.size)throw new Error(`The PC got ${n} of ${m.size}`);return (performance.now()-t)/1000},
  // Straight to the phone's storage, piece by piece.
  async store(m,tell){
    const root=await navigator.storage.getDirectory(),h=await root.getFileHandle(NAME,{create:true}),f=await h.createSyncAccessHandle();
    try{
      let at=m.resume?Math.floor(f.getSize()/MiB)*MiB:0;f.truncate(at);const from=at,t=performance.now();let told=0,flushed=at;
      await connected();const r=await open(line,link,{do:'get',from:at,size:m.size});
      for(;;){const{value,done}=await r.read();if(done)break;let v=value;while(v.length){const n=f.write(v,{at});if(!n)throw new DOMException('Storage is full','QuotaExceededError');at+=n;v=v.subarray(n)}
        if(at-flushed>64*MiB){f.flush();flushed=at}const now=performance.now();if(now-told>200){told=now;tell(at)}}
      f.flush();const secs=(performance.now()-t)/1000;if(at!==m.size)throw new Error(`Only ${at} of ${m.size} arrived`);
      // Every piece says where it belongs.
      const b=new Uint8Array(8),d=new DataView(b.buffer);for(let i=0;i*MiB<m.size;i++){f.read(b,{at:i*MiB});if(d.getUint32(0,true)!==i)throw new Error('Piece '+i+' is wrong')}
      return {secs,bytes:at-from}
    }finally{f.close()}
  },
  async clear(){const root=await navigator.storage.getDirectory();try{await root.removeEntry(NAME)}catch{}},
  // Not even stored here: each piece goes on to the browser's own download when that asks for the next one.
  async pass(m,tell){
    await connected();const r=await open(line,link,{do:'get',from:0,size:m.size}),port=m.port,t=performance.now();let at=0,told=0;
    await new Promise((ok,no)=>{let busy=false;port.onmessage=async e=>{
      if(e.data==='stop'){r.cancel().catch(()=>{});no(new Error('The browser stopped the download'));return}
      if(busy)return;busy=true;
      try{const{value,done}=await r.read();if(done){port.postMessage(null);ok()}else{at+=value.length;const c=value.byteLength===value.buffer.byteLength?value:value.slice();port.postMessage(c,[c.buffer]);const now=performance.now();if(now-told>200){told=now;tell(at)}}}
      catch(x){port.postMessage('error');no(x)}busy=false}});
    return (performance.now()-t)/1000
  },
  async result(m){await connected();await text(await open(line,link,{do:'result',text:m.text}))}
};
onmessage=async e=>{const m=e.data;if(m.do==='support'){postMessage({id:m.id,ok:{wt:typeof WebTransport==='function',handle:typeof FileSystemFileHandle==='function'&&'createSyncAccessHandle'in FileSystemFileHandle.prototype}});return}
  try{postMessage({id:m.id,ok:await jobs[m.do](m,at=>postMessage({id:m.id,at}))})}catch(x){postMessage({id:m.id,no:(x&&x.name&&x.name!=='Error'?x.name+': ':'')+(x&&x.message||x||'failed')})}};
