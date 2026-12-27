'use strict';
const {MAX,capacity,drawQR,sha,equal,readOptical,raster,optical,Assembly}=CauliGlyph;
function check(ok,message='Frame did not match the input.'){if(!ok)throw Error(message)}
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-AU');
let packet,identifier,index=0,total=0,clock,asm=new Assembly(),received,download;
function playbackStatus(){
  const state=$('playState');
  state.hidden=total<2;
  state.setAttribute('data-active',String(!!clock));
  state.textContent=clock?'Playing · '+(Number($('dwell').value)||650)+' ms per frame':'Paused · Press Play to continue';
}
function stop(){clearInterval(clock);clock=null;$('play').textContent='Play';playbackStatus()}
function error(message=''){$('err').textContent=message;$('err').hidden=!message}
async function busy(fn){
  stop();error();
  const controls=document.querySelectorAll('button,input,textarea,select');
  for(const el of controls)el.disabled=true;
  try{await fn()}catch(e){error(e.message||'Unable to process this input.')}
  finally{for(const el of controls)el.disabled=false}
}
function clear(){
  stop();error();packet=null;total=0;playbackStatus();
  for(const id of ['orig','size','frames'])$(id).textContent='—';
  $('frame').hidden=$('qr').hidden=$('pager').hidden=$('timing').hidden=$('expand').hidden=true;
  $('proof').textContent=$('qrNote').textContent='';
  $('cap').textContent='Generate frames to see the image.';
}
async function file(id){
  const f=$(id).files[0];check(f,'Choose the required file first.');check(f.size<=MAX,'File exceeds 16 MiB.');
  return new Uint8Array(await f.arrayBuffer());
}
function depth(){return Number($('depth').value)}
function paint(){
  if(!packet)return;
  const d=depth(),cap=capacity(d);
  const dataCount=Math.max(1,Math.ceil(packet.length/cap)),repair=!!$('repair').checked;
  total=dataCount+(repair?CauliGlyph.repairCount(dataCount):0);
  $('size').textContent=fmt(cap)+' B';index=(index+total)%total;
  $('frames').textContent=fmt(total);$('pager').hidden=$('timing').hidden=total<2;$('expand').hidden=false;
  const r=raster(optical(packet,d,index,identifier,repair)),canvas=$('frame');
  canvas.width=r.width;canvas.height=r.height;canvas.hidden=false;
  canvas.getContext('2d').putImageData(new ImageData(r.data,r.width,r.height),0,0);
  playbackStatus();
  $('cap').textContent='Frame '+(index+1)+' of '+total+(repair?' · '+(index>=dataCount?'Repair':'Data')+' · '+dataCount+' data + '+(total-dataCount)+' repair':' · '+fmt(cap)+' bytes available per frame');
}

async function build(){
  clear();
  const bytes=$('source').files.length?await file('source'):new TextEncoder().encode($('note').value);
  check(bytes.length<=MAX,'Source too large.');identifier=await sha(bytes);packet=bytes;
  $('orig').textContent=fmt(packet.length)+' B';index=0;paint();
  if(bytes.length&&bytes.length<=213&&bytes.every(v=>v>=32&&v<127)){
    $('qr').hidden=false;drawQR(new TextDecoder().decode(bytes),$('qr'));
    $('qrNote').textContent='This alternative QR contains the plain text.';
  }else $('qrNote').textContent='Select 1 to 213 printable ASCII characters for a standard QR.';
}
function demo(){
  $('source').value='';$('note').value='CauliGlyph • An offline message carried by colour.';
  return busy(build);
}
function saveBlob(blob,name){
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function requireCode(){check(packet,'Encode the source first.')}
function tab(read){
  stop();if(!read)scanner.stop();error();$('send').hidden=read;$('receive').hidden=!read;
  $('read').setAttribute('aria-pressed',String(read));$('make').setAttribute('aria-pressed',String(!read));
}
$('make').onclick=()=>tab(false);$('read').onclick=()=>tab(true);
$('build').onclick=()=>busy(build);$('demo').onclick=demo;
$('sequence').onclick=async()=>{
  $('source').value='';
  $('note').value='CauliGlyph • Multi-frame test\n'+'0123456789'.repeat(1024);
  await busy(build);
  if(packet&&total>1&&!document.hidden){
    if(!$('preview').classList.contains('expanded'))$('expand').onclick();
    $('play').onclick();
  }
};
$('expand').onclick=()=>{
  const large=$('preview').classList.toggle('expanded');
  $('expand').textContent=large?'Exit large view':'Enlarge';
};
$('source').onchange=()=>{if($('source').files.length)$('note').value='';clear()};
$('note').oninput=()=>{$('source').value='';clear()};
$('repair').onchange=$('depth').onchange=()=>{stop();index=0;$('proof').textContent='';paint()};
$('prev').onclick=()=>{stop();index--;paint()};$('next').onclick=()=>{stop();index++;paint()};
$('play').onclick=()=>{if(clock)stop();else{$('play').textContent='Pause';clock=setInterval(()=>{index++;paint()},Number($('dwell').value)||650);playbackStatus()}};
$('dwell').onchange=()=>{if(clock){stop();$('play').onclick()}};
$('image').onclick=()=>busy(async()=>{
  requireCode();const blob=await new Promise(resolve=>$('frame').toBlob(resolve,'image/png'));
  check(blob,'Image export failed.');saveBlob(blob,'CauliGlyph-'+String(index+1).padStart(5,'0')+'.png');
});
$('verify').onclick=()=>busy(async()=>{
  requireCode();const canvas=$('frame'),frame=readOptical(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height));
  const expected=CauliGlyph.frameBytes(packet,depth(),index,!!$('repair').checked);
  check(frame.index===index&&frame.depth===depth()&&equal(frame.bytes,expected)&&equal(frame.id,identifier.subarray(0,16)));
  $('proof').textContent='Frame '+(frame.index+1)+' decoded and matched.';
  if(total===1){
    const bytes=await new Assembly().add(frame);
    check(equal(packet,bytes));$('proof').textContent+=' All '+fmt(bytes.length)+' bytes verified.';
  }
});
function forget(){download=null;$('plainPreview').hidden=true;$('plainPreview').value='';$('save').hidden=true;$('result').textContent=''}
async function rebuild(){
  const x=received;
  if(x.length&&x.length<=65536&&!x.some(v=>v<32&&v!==9&&v!==10&&v!==13)){
    try{
      $('plainPreview').value=new TextDecoder('utf-8',{fatal:true}).decode(x);
      $('plainPreview').hidden=false;
    }catch{}
  }
  download=x;$('result').textContent='Transfer digest verified · '+fmt(x.length)+' bytes reconstructed.';$('save').hidden=false;
}
let replayCanvas,events=[];
function clearReport(){
  replayCanvas=null;events=[];$('stats').hidden=true;$('summary').textContent='';
}
$('inspect').onchange=clearReport;
$('report').onclick=()=>{
  const json=JSON.stringify({version:1,events},null,2);
  saveBlob(new Blob([json],{type:'application/json'}),'CauliGlyph-diagnostics.json');
};
$('capture').onclick=()=>busy(async()=>{
  const blob=await new Promise(resolve=>replayCanvas.toBlob(resolve,'image/png'));
  check(blob,'Replay image export failed.');
  saveBlob(blob,'CauliGlyph-capture.png');
});
async function imageFile(f,event,keepPixels){
  check(f.size<=32*1024*1024,'Image exceeds 32 MiB.');
  const img=new Image(),url=URL.createObjectURL(f);
  try{
    img.src=url;await img.decode();
    const ratio=Math.min(1,2000/Math.max(img.naturalWidth,img.naturalHeight));
    const c=document.createElement('canvas');c.width=Math.floor(img.naturalWidth*ratio);c.height=Math.floor(img.naturalHeight*ratio);
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0,c.width,c.height);
    const pixels=ctx.getImageData(0,0,c.width,c.height);
    if(!event)return readOptical(pixels);
    if(keepPixels)replayCanvas=c;
    const {frame,diagnostics,error:message}=CauliGlyph.inspectOptical(pixels);
    Object.assign(event,{originalWidth:img.naturalWidth,originalHeight:img.naturalHeight,
      width:c.width,height:c.height},diagnostics);
    check(frame,message);
    return frame;
  }finally{URL.revokeObjectURL(url)}
}
let duplicates=0,rejected=0,scanStarted=null,firstFrame=null;
function elapsed(){
  return ((performance.now()-scanStarted)/1000).toFixed(2)+' s';
}
function counts(){
  $('counts').textContent=duplicates+' repeats · '+rejected+' unreadable or unrelated views';
}
function showParts(frame){
  const n=asm.parts.size,limit=frame.total;
  $('meter').max=limit;$('meter').value=n;
  $('progress').textContent=n+' of '+limit+' frames · '+frame.repairs+' corrected bytes in last frame';
  if(asm.parity.size)$('progress').textContent+=' · '+asm.parity.size+' repair frames · '+asm.recovered+' reconstructed';
  const gaps=[];
  for(let i=0;i<limit;i++){
    if(asm.parts.has(i))continue;
    if(gaps.length===6){gaps.push('…');break}
    const start=i;
    while(i+1<limit&&!asm.parts.has(i+1))i++;
    gaps.push(start===i?String(i+1):(start+1)+'–'+(i+1));
  }
  $('missing').textContent=gaps.length?'Missing '+gaps.join(', ')+'. Keep playback looping.':'';
  counts();
}
function resetReceiver(){
  asm=new Assembly();received=null;duplicates=0;rejected=0;scanStarted=firstFrame=null;
  forget();clearReport();error();
  $('meter').value=0;$('progress').textContent='Waiting for a frame';
  $('missing').textContent=$('counts').textContent=$('timings').textContent='';
  $('hint').textContent='Centre the square with all four corners visible.';
  $('start').hidden=$('movie').hidden=false;
}
async function acceptFrame(frame,current=()=>true,event){
  const owner=asm,duplicate=owner.has(frame.index);
  if(event)event.stage='assembly';
  // Don't publish the last part until its digest is verified. Reset or
  // cancellation during Web Crypto must not complete a later session.
  const final=!duplicate&&frame.total-owner.parts.size<=((frame.parity||owner.parity.size)?17:1);
  const next=final?owner.clone():owner;
  const bytes=await next.add(frame);
  if(!current()||owner!==asm)return false;
  asm=next;
  if(scanStarted!==null&&firstFrame===null)firstFrame=elapsed();
  if(duplicate)duplicates++;
  if(event)Object.assign(event,{stage:duplicate?'duplicate':'accepted',depth:frame.depth,
    index:frame.index,total:frame.total,repairs:frame.repairs,verified:bytes!==null});
  showParts(frame);
  if(bytes===null)return false;
  received=bytes;
  await rebuild();
  if(scanStarted!==null){
    $('timings').textContent='First frame in '+firstFrame+' · Verified in '+elapsed()+' including pauses';
  }
  $('start').hidden=$('movie').hidden=true;
  $('hint').textContent='Verified. Reset to scan another transfer.';
  return true;
}
function hint(message){
  if($('hint').textContent!==message)$('hint').textContent=message;
}
const scanner=new LiveScanner($('video'),opticalWorkerSource,{
  state(active,message){
    $('viewport').hidden=$('pause').hidden=!active;
    $('stills').hidden=active;
    if(active&&!asm.first)scanStarted=null;
    $('start').hidden=$('movie').hidden=active||!!received;
    hint(message);
  },
  ready(){if(!asm.first)scanStarted=performance.now()},
  hint,
  miss(diagnostics){
    rejected++;counts();
    hint(diagnostics.stage==='markers'?'Keep all four corners inside the square.':
      'Hold steady, move closer or slow playback.');
  },
  async accept(frame,current){
    if(asm.first&&(!equal(frame.id,asm.first.id)||frame.depth!==asm.first.depth||frame.size!==asm.first.size)){
      rejected++;counts();hint('Different transfer. Reset to switch.');return false;
    }
    const duplicate=asm.has(frame.index);
    const done=await acceptFrame(frame,current);
    if(current()&&!done)hint(asm.parts.size+' of '+frame.total+' collected · '+
      (duplicate?'Already received this frame.':frame.parity?'Received repair frame.':'Received frame '+(frame.index+1)+'.'));
    return done;
  }
});
function startScan(file){
  if(scanner.session||received)return;
  clearReport();error();
  return scanner.start(file);
}
$('start').onclick=()=>startScan();
$('pause').onclick=()=>scanner.stop();
$('movie').onclick=()=>$('recording').click();
$('recording').onchange=()=>{
  const file=$('recording').files[0];$('recording').value='';
  if(file)return startScan(file);
};
function leavePage(){
  stop();scanner.stop('Scanning stopped. Resume when ready.');
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leavePage()});
globalThis.addEventListener('pagehide',leavePage);
$('scan').onclick=()=>busy(async()=>{
  if(received)return;
  clearReport();forget();received=null;const files=Array.from($('photos').files);check(files.length,'Choose one or more images.');
  let bad=0,last='';
  for(const f of files){
    const event=$('inspect').checked?{stage:'image'}:null;
    if(event)events.push(event);
    try{
      const frame=await imageFile(f,event,files.length===1);
      if(await acceptFrame(frame,undefined,event))break;
    }catch(e){last=e.message;bad++;rejected++;counts()}
  }
  if(events.length){
    const lastEvent=events[events.length-1];
    const markers=lastEvent.markers?.filter(m=>m.candidates).length;
    const summary=[events.length+' checked',bad+' rejected','Last image · '+lastEvent.stage];
    if(markers!==undefined)summary.push(markers+'/4 corners');
    if(lastEvent.pixelsPerCell)summary.push(lastEvent.pixelsPerCell.toFixed(2)+' px/cell');
    if(lastEvent.pass==='recovery')summary.push('Low-resolution retry');
    if(lastEvent.pass==='colour')summary.push('Adaptive colour retry');
    if(lastEvent.pass==='aligned')summary.push('Local grid alignment');
    if(lastEvent.pass==='sharpened')summary.push('Colour bleed recovery');
    $('summary').textContent=summary.join(' · ');
    $('stats').hidden=false;$('capture').hidden=!replayCanvas;
  }
  if(!received&&bad)error(bad+' rejected. '+last);
});
$('save').onclick=()=>{if(download)saveBlob(new Blob([download],{type:'application/octet-stream'}),$('plainPreview').hidden?'restored.bin':'restored.txt')};
$('reset').onclick=()=>{
  scanner.stop();resetReceiver();$('photos').value='';
};
$('photos').onchange=()=>{if(received)resetReceiver();else clearReport()};
demo();
