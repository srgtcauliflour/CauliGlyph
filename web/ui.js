'use strict';
const {MAX,capacity,drawQR,sha,equal,readOptical,raster,optical,Assembly}=CauliGlyph;
function check(ok,message='Frame did not match the input.'){if(!ok)throw Error(message)}
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-AU');
let packet,identifier,index=0,total=0,clock,asm=new Assembly(),received,download;
function stop(){clearInterval(clock);clock=null;$('play').textContent='Play'}
function error(message=''){$('err').textContent=message;$('err').hidden=!message}
async function busy(fn){
  stop();error();
  const controls=document.querySelectorAll('button,input,textarea,select');
  for(const el of controls)el.disabled=true;
  try{await fn()}catch(e){error(e.message||'Unable to process this input.')}
  finally{for(const el of controls)el.disabled=false}
}
function clear(){
  stop();error();packet=null;total=0;
  for(const id of ['orig','size','frames'])$(id).textContent='—';
  $('frame').hidden=$('qr').hidden=$('pager').hidden=true;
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
  total=Math.max(1,Math.ceil(packet.length/cap));$('size').textContent=fmt(cap)+' B';index=(index+total)%total;
  $('frames').textContent=fmt(total);$('pager').hidden=total<2;
  const r=raster(optical(packet,d,index,identifier)),canvas=$('frame');
  canvas.width=r.width;canvas.height=r.height;canvas.hidden=false;
  canvas.getContext('2d').putImageData(new ImageData(r.data,r.width,r.height),0,0);
  $('cap').textContent='Frame '+(index+1)+' of '+total+' · '+fmt(cap)+' bytes available per frame';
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
  stop();error();$('send').hidden=read;$('receive').hidden=!read;
  $('read').setAttribute('aria-pressed',String(read));$('make').setAttribute('aria-pressed',String(!read));
}
$('make').onclick=()=>tab(false);$('read').onclick=()=>tab(true);
$('build').onclick=()=>busy(build);$('demo').onclick=demo;
$('source').onchange=()=>{if($('source').files.length)$('note').value='';clear()};
$('note').oninput=()=>{$('source').value='';clear()};
$('depth').onchange=()=>{stop();index=0;$('proof').textContent='';paint()};
$('prev').onclick=()=>{stop();index--;paint()};$('next').onclick=()=>{stop();index++;paint()};
$('play').onclick=()=>{if(clock)stop();else{$('play').textContent='Pause';clock=setInterval(()=>{index++;paint()},650)}};
$('image').onclick=()=>busy(async()=>{
  requireCode();const blob=await new Promise(resolve=>$('frame').toBlob(resolve,'image/png'));
  check(blob,'Image export failed.');saveBlob(blob,'CauliGlyph-'+String(index+1).padStart(5,'0')+'.png');
});
$('verify').onclick=()=>busy(async()=>{
  requireCode();const canvas=$('frame'),frame=readOptical(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height));
  const i=frame.index*capacity(frame.depth);
  check(equal(frame.bytes,packet.subarray(i,i+frame.bytes.length))&&equal(frame.id,identifier.subarray(0,16)));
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
$('scan').onclick=()=>busy(async()=>{
  clearReport();forget();received=null;const files=Array.from($('photos').files);check(files.length,'Choose one or more images.');
  let bad=0,last='';
  for(const f of files){
    const event=$('inspect').checked?{stage:'image'}:null;
    if(event)events.push(event);
    try{
      const frame=await imageFile(f,event,files.length===1);
      const duplicate=asm.parts.has(frame.index);
      if(event)event.stage='assembly';
      received=await asm.add(frame);
      if(event)Object.assign(event,{stage:duplicate?'duplicate':'accepted',depth:frame.depth,
        index:frame.index,total:frame.total,repairs:frame.repairs,verified:received!==null});
      $('progress').textContent=asm.parts.size+' of '+frame.total+' frames · '+frame.repairs+' corrected bytes in last frame';
      if(received)break;
    }catch(e){last=e.message;bad++}
  }
  if(events.length){
    const lastEvent=events[events.length-1];
    const markers=lastEvent.markers?.filter(m=>m.candidates).length;
    const summary=[events.length+' checked',bad+' rejected','Last image · '+lastEvent.stage];
    if(markers!==undefined)summary.push(markers+'/4 corners');
    if(lastEvent.pixelsPerCell)summary.push(lastEvent.pixelsPerCell.toFixed(2)+' px/cell');
    if(lastEvent.pass==='recovery')summary.push('Low-resolution retry');
    if(lastEvent.pass==='colour')summary.push('Adaptive colour retry');
    $('summary').textContent=summary.join(' · ');
    $('stats').hidden=false;$('capture').hidden=!replayCanvas;
  }
  if(received)await rebuild();
  else if(bad)error(bad+' rejected. '+last);
});
$('save').onclick=()=>{if(download)saveBlob(new Blob([download],{type:'application/octet-stream'}),$('plainPreview').hidden?'restored.bin':'restored.txt')};
$('reset').onclick=()=>{
  clearReport();error();asm=new Assembly();received=null;forget();$('progress').textContent='Waiting for input';
  for(const id of ['photos'])$(id).value='';
};
$('photos').onchange=()=>{clearReport();forget();if(received)asm=new Assembly();received=null};
demo();
