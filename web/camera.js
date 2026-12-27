'use strict';
const el=id=>document.getElementById(id);
const buttons=targets.map(t=>el('d'+t.depth));
const attempts=[];
let current;
function select(target){
  current=target;
  for(const [i,button] of buttons.entries())button.setAttribute('aria-pressed',String(i+1===target.depth));
  el('target').src=target.src;
  el('spec').textContent='Target '+target.depth+' / 3  ·  '+target.size.toLocaleString('en-AU')+' bytes';
  el('photo').value='';
  el('result').textContent='';
}
for(const target of targets)el('d'+target.depth).onclick=()=>select(target);
select(targets[0]);

async function verify(image,expected,event){
  const {frame,diagnostics}=CauliGlyph.inspectOptical(image);
  Object.assign(event,diagnostics);
  if(!frame)return 'Could not decode. Failed at '+event.stage+'.';
  event.detectedDepth=frame.depth;
  event.repairs=frame.repairs;
  if(frame.depth!==expected.depth||frame.total!==1||frame.size!==expected.size){
    event.stage='foreign';
    return 'Different frame. Check the selected target.';
  }
  event.stage='verification';
  const bytes=await new CauliGlyph.Assembly().add(frame);
  const hash=Array.from(await CauliGlyph.sha(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==expected.sha256)return 'The photo did not match the test payload.';
  event.stage='verified';
  const pass={standard:'first pass',recovery:'low-resolution retry',colour:'adaptive colour retry',aligned:'local grid alignment',sharpened:'colour bleed recovery'};
  return 'Verified '+bytes.length.toLocaleString('en-AU')+' bytes · '+frame.repairs+' corrected · '+
    diagnostics.pixelsPerCell.toFixed(2)+' px/cell · '+pass[diagnostics.pass];
}
el('photo').onchange=async()=>{
  const file=el('photo').files[0];
  if(!file)return;
  const event={target:current.depth,stage:'image',displayWidthCss:el('target').clientWidth};
  for(const field of [...buttons,el('photo'),el('download')])field.disabled=true;
  const result=el('result');
  let url;
  try{
    if(file.size>32*1024*1024)throw Error('Choose a photo under 32 MiB.');
    const img=new Image();
    url=URL.createObjectURL(file);
    img.src=url;
    await img.decode();
    const scale=Math.min(1,2000/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.floor(img.naturalWidth*scale);
    canvas.height=Math.floor(img.naturalHeight*scale);
    Object.assign(event,{originalWidth:img.naturalWidth,originalHeight:img.naturalHeight,
      width:canvas.width,height:canvas.height});
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    result.textContent=await verify(ctx.getImageData(0,0,canvas.width,canvas.height),current,event);
  }catch(e){
    result.textContent=event.stage==='image'?'Cannot open image. Try JPEG or PNG under 32 MiB.':
      'Verification failed. Check browser support for Web Crypto and try again.';
  }finally{
    if(url)URL.revokeObjectURL(url);
    attempts.push(event);
    result.dataset.ok=String(event.stage==='verified');
    const verified=new Set(attempts.filter(e=>e.stage==='verified').map(e=>e.target));
    el('count').textContent=verified.size+' of 3 targets verified · '+attempts.length+' photos checked';
    el('download').hidden=false;
    el('photo').value='';
    for(const field of [...buttons,el('photo'),el('download')])field.disabled=false;
  }
};
el('download').onclick=()=>{
  const blob=new Blob([JSON.stringify({version:1,attempts},null,2)],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='CauliGlyph-camera-results.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
};
