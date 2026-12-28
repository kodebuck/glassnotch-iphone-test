const $=i=>document.getElementById(i),log=[],link=readLink(location.hash),GB=n=>n>=1e9?(n/1e9).toFixed(1)+' GB':Math.round(n/1e6)+' MB';
const w=new Worker('worker.js'),waits=new Map();let n=0,size=0,name='',awake=null;
w.onmessage=e=>{const m=e.data,j=waits.get(m.id);if(!j)return;if('at'in m){j.at&&j.at(m.at);return}waits.delete(m.id);'no'in m?j.no(new Error(m.no)):j.ok(m.ok)};
const run=(what,o={},at,move=[])=>new Promise((ok,no)=>{const id=++n;waits.set(id,{ok,no,at});w.postMessage({id,do:what,...o},move)});
const note=t=>{if(log.at(-1)!==t)log.push(t);run('result',{text:t}).catch(()=>{})};
const fact=(what,value,kind)=>{const li=document.createElement('li'),a=document.createElement('span'),b=document.createElement('span');a.textContent=what;b.textContent=value;if(kind)b.className=kind;li.append(a,b);$('facts').append(li);return b};
const stay=async on=>{try{if(on)awake=await navigator.wakeLock.request('screen');else{await awake?.release();awake=null}}catch{}};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&awake)stay(true)});
const room=async()=>{try{const e=await navigator.storage.estimate();return Math.max(0,e.quota-e.usage)}catch{return null}};
function follow(bar,text,total){const t=performance.now();$(bar).hidden=false;let first=null;return at=>{first??=at;$(bar).value=at/total;const s=(performance.now()-t)/1000,v=(at-first)/Math.max(.2,s);$(text).textContent=`${GB(at)} of ${GB(total)} · ${Math.round(v/1e6)} MB/s`+(v>0&&s>2?` · ${left((total-at)/v)} left`:'')}}
const left=s=>s<90?Math.round(s)+' s':Math.round(s/60)+' min';

async function first(){
  $('facts').replaceChildren();$('again').hidden=true;
  const ua=navigator.userAgent,v=(ua.match(/Version\/([\d.]+)/)||[])[1],s=await run('support'),free=await room();
  const have={page:isSecureContext,line:s.wt,storage:s.handle,share:!!navigator.canShare,passing:'serviceWorker'in navigator};
  fact('Browser',v?'Safari '+v:'Other');fact('Encrypted line',have.line?'Available':'Not on this version',have.line?'good':'bad');fact('Direct storage',have.storage?'Available':'Not on this version',have.storage?'good':'bad');
  if(free!==null){fact('Space this page may use',GB(free));$('room').textContent=`Goes straight into the phone's storage in small pieces. This page may use up to ${GB(free)}.`}
  log.push(`${ua} | ${JSON.stringify(have)} | room ${free===null?'unknown':GB(free)} | main ${typeof WebTransport}`);
  if(!have.line){fact('Your PC','Not tried');end();return}
  const pc=fact('Your PC','Connecting…');
  try{const ms=await run('start',{link});pc.textContent='Connected, '+ms+' ms';pc.className='good';there=true;note(log.at(-1));note(`connected, answer in ${ms} ms`)}
  catch(e){pc.textContent=e.message;pc.className='bad';log.push('could not connect: '+e.message);$('again').hidden=false;end();return}
  const x=fact('A stranger posing as your PC','Checking…'),r=await run('wrong');x.textContent=r==='refused'?'Refused':'Accepted';x.className=r==='refused'?'good':'bad';note('wrong fingerprint: '+r);
  const up=fact('Phone to PC','Sending…');try{const t=await run('put',{size:100*MiB});up.textContent=Math.round(104.9/t)+' MB/s';up.className='good';note(`phone to PC ${Math.round(104.9/t)} MB/s`)}catch(e){up.textContent=e.message;up.className='bad';note('phone to PC failed: '+e.message)}
  $('s2').hidden=!have.storage;$('s3').hidden=!have.passing;end();
}
let there=false;const end=()=>{if(!there)$('end').textContent='The results could not reach your PC. Copy them, or take a screenshot of this page.';$('s4').hidden=false};
const chosen=()=>+document.querySelector('[name=size]:checked').value*MiB;

$('store').onclick=async()=>{
  const want=chosen(),again=size===want&&$('store').textContent==='Continue',free=await room();
  if(!again&&free!==null&&want>free){$('n2').textContent=`That needs ${GB(want)}, but this page may only use ${GB(free)}. Choose a smaller size.`;note(`too big: ${GB(want)} of ${GB(free)}`);return}
  size=want;name=`GlassNotch test ${want/MiB} MB.bin`;for(const i of['save','q2'])$(i).hidden=true;$('store').disabled=$('pass').disabled=true;stay(true);
  try{const r=await run('store',{size,resume:again},follow('p2','n2',size));$('p2').value=1;$('n2').textContent=`${GB(size)} arrived and checked, ${Math.round(r.bytes/1e6/r.secs)} MB/s`;note(`stored ${GB(size)} complete, ${Math.round(r.bytes/1e6/r.secs)} MB/s, room left ${GB(await room()??0)}`);$('store').textContent='Start again';$('save').hidden=false}
  catch(e){$('n2').textContent=/Quota/.test(e.message)?'The phone is full. Make room, or choose a smaller size.':'Stopped: '+e.message+'. Tap Continue to go on from there.';$('store').textContent='Continue';note(`storing ${GB(size)} stopped: ${e.message}`)}
  $('store').disabled=$('pass').disabled=false;stay(false);
};
for(const r of document.querySelectorAll('[name=size]'))r.onchange=()=>$('store').textContent='Start';
const stored=async()=>{const f=await(await(await navigator.storage.getDirectory()).getFileHandle('incoming.bin')).getFile();return new File([f],name,{type:'application/octet-stream'})};
let ready=null;new MutationObserver(async()=>{if(!$('save').hidden)ready=await stored().catch(()=>null)}).observe($('save'),{attributes:true});
$('share').onclick=async()=>{try{if(!ready||!navigator.canShare?.({files:[ready]}))throw new Error('sharing this file is not allowed');await navigator.share({files:[ready]});note('share sheet finished')}catch(e){$('n2').textContent=e.name==='AbortError'?'Closed without saving. Try again, or save another way.':'That didn’t work: '+e.message;note('share sheet: '+e.name+' '+e.message)}$('q2').hidden=false};
$('link').onclick=()=>{if(!ready)return;const a=document.createElement('a'),u=URL.createObjectURL(ready);a.href=u;a.download=name;a.click();note('link download started');$('q2').hidden=false};

$('pass').onclick=async()=>{
  const want=chosen(),id=crypto.randomUUID(),file=`GlassNotch direct ${want/MiB} MB.bin`;$('q3').hidden=true;$('pass').disabled=$('store').disabled=true;stay(true);let beat;
  try{
    await navigator.serviceWorker.register('sw.js');const sw=(await navigator.serviceWorker.ready).active,c=new MessageChannel();
    await new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error('the browser part did not start')),8000);navigator.serviceWorker.addEventListener('message',function f(e){if(e.data?.ready===id){clearTimeout(t);navigator.serviceWorker.removeEventListener('message',f);ok()}});sw.postMessage({id,name:file,size:want},[c.port1])});
    beat=setInterval(()=>sw.postMessage('still here'),5000);
    const going=run('pass',{size:want,port:c.port2},follow('p3','n3',want),[c.port2]);location.href='save/'+id;
    const secs=await going;$('p3').value=1;$('n3').textContent=`${GB(want)} passed on, ${Math.round(want/1e6/secs)} MB/s. Safari may still be finishing it.`;note(`passed ${GB(want)} on, ${Math.round(want/1e6/secs)} MB/s`)
  }catch(e){$('n3').textContent='That didn’t work: '+e.message;note('passing on failed: '+e.message)}
  clearInterval(beat);$('q3').hidden=false;$('pass').disabled=$('store').disabled=false;stay(false);
};
for(const b of document.querySelectorAll('[data-a]'))b.onclick=()=>{note(b.dataset.a);for(const o of b.parentElement.children)o.disabled=true;b.textContent='✓ '+b.textContent.replace('✓ ','')};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(log.join('\n'));$('copy').textContent='Copied'}catch{$('copy').textContent='Couldn’t copy'}};
$('clear').onclick=async()=>{await run('clear').catch(()=>{});$('save').hidden=true;$('clear').textContent='Deleted'};
$('again').onclick=first;
if(link){$('s1').hidden=false;history.replaceState(null,'',location.pathname+location.hash);first()}else $('none').hidden=false;
