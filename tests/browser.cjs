// Exercise the unmodified offline page in a fresh headless Chrome profile.
// Use a private debugging pipe to wait for image decoding and Web Crypto.
'use strict';
const {spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
if(!process.env.CHROME_BIN&&!(process.env.GITHUB_ACTIONS&&process.platform==='linux'))process.exit(0);
require('../tools/camera.cjs');
require('../tools/lab.cjs');

async function imports(){
  for(let d=1;d<=3;d++){
    document.getElementById('d'+d).click();
    const img=document.getElementById('target');
    await img.decode();
    const bytes=Uint8Array.from(atob(img.src.split(',')[1]),c=>c.charCodeAt(0));
    const transfer=new DataTransfer();
    transfer.items.add(new File([bytes],'capture.png',{type:'image/png'}));
    const input=document.getElementById('photo');
    input.files=transfer.files;
    await input.onchange();
    const output=document.getElementById('result');
    if(output.dataset.ok!=='true')throw Error(output.textContent);
  }
  return document.getElementById('count').textContent;
}

// Exercise real video, canvas, worker and assembly using a synthetic stream.
// Only camera acquisition is replaced. No physical permissions are required.
async function liveImport(){
  const node=id=>document.getElementById(id);
  const wait=async(condition,label)=>{
    const start=performance.now();
    while(!condition()){
      if(performance.now()-start>5000)throw Error(label+' · '+node('hint').textContent+' · '+node('progress').textContent);
      await new Promise(resolve=>setTimeout(resolve,40));
    }
  };
  await wait(()=>!node('sequence').disabled,'Lab startup');
  await node('sequence').onclick();
  if(node('frames').textContent!=='5')throw Error('Expected five demo frames');
  const expected=new TextEncoder().encode(node('note').value);
  if(!node('preview').classList.contains('expanded')||node('play').textContent!=='Pause')throw Error('Demo did not start');
  await wait(()=>node('cap').textContent.startsWith('Frame 2 '),'Playback');
  node('play').click();node('expand').click();
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=448;
  const ctx=canvas.getContext('2d');
  const stream=canvas.captureStream(12);
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
    getUserMedia:async options=>{
      if(options.audio!==false)throw Error('Unexpected microphone request');
      return stream;
    }
  }});
  node('read').click();
  const interval=setInterval(()=>ctx.drawImage(node('frame'),0,0,448,448),65);
  try{
    node('start').click();
    await wait(()=>node('meter').value===1,'First capture');
    if(!scanner.session.worker)throw Error('Expected a working decoder worker');
    await wait(()=>!node('counts').textContent.startsWith('0 repeats'),'Duplicate');
    for(let n=2;n<=5;n++){
      node('next').click();
      await wait(()=>node('meter').value===n,'Capture '+n);
    }
    await wait(()=>!node('save').hidden&&stream.getTracks()[0].readyState==='ended','Verification and release');
    if(!CauliGlyph.equal(expected,download))throw Error('Reconstructed bytes differ');
    const result=node('result').textContent;
    // Record a separate control, then import it through the file picker.
    node('reset').click();
    node('make').click();
    await node('demo').onclick();
    const note=node('note').value;
    ctx.drawImage(node('frame'),0,0,448,448);
    const recording=canvas.captureStream(12),chunks=[];
    try{
      const encoder=new MediaRecorder(recording,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:4000000});
      encoder.ondataavailable=e=>chunks.push(e.data);
      const finished=new Promise(resolve=>{encoder.onstop=resolve});
      encoder.start();
      await new Promise(resolve=>setTimeout(resolve,1000));
      encoder.stop();
      await finished;
      const picker=new DataTransfer();
      picker.items.add(new File(chunks,'control.webm',{type:'video/webm'}));
      node('read').click();
      node('recording').files=picker.files;
      await node('recording').onchange();
      await wait(()=>!node('save').hidden,'Local video');
      if(node('plainPreview').value!==note||node('video').hasAttribute('src'))throw Error('Local video mismatch or leak');
    }finally{recording.getTracks().forEach(t=>t.stop())}
    return result;
  }finally{
    clearInterval(interval);
    stream.getTracks().forEach(t=>t.stop());
  }
}

async function test(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'glyph-browser-'));
  const chrome=spawn(process.env.CHROME_BIN||'google-chrome',[
    '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
    '--user-data-dir='+dir,'--remote-debugging-pipe','about:blank'
  ],{stdio:['ignore','ignore','inherit','pipe','pipe']});
  const timeout=setTimeout(()=>chrome.kill('SIGKILL'),45000);
  const closed=new Promise(resolve=>chrome.once('close',resolve));
  let id=0,buffer='',onLoad;
  const pending=new Map();
  function send(method,params={},sessionId){
    return new Promise((resolve,reject)=>{
      pending.set(++id,{resolve,reject});
      chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
    });
  }
  chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
    const messages=(buffer+chunk).split('\0');
    buffer=messages.pop();
    for(const text of messages){
      if(!text)continue;
      const msg=JSON.parse(text);
      if(msg.method==='Page.loadEventFired')onLoad?.();
      const request=pending.get(msg.id);
      if(!request)continue;
      pending.delete(msg.id);
      if(msg.error)request.reject(Error(msg.error.message));
      else request.resolve(msg.result);
    }
  });
  async function run(){
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    await send('Page.enable',{},sessionId);
    const loaded=new Promise(resolve=>{onLoad=resolve});
    const url=pathToFileURL(path.resolve('dist/CauliGlyph-Camera-Test.html')).href;
    const nav=await send('Page.navigate',{url},sessionId);
    if(nav.errorText)throw Error(nav.errorText);
    await loaded;
    const {result,exceptionDetails}=await send('Runtime.evaluate',{
      expression:'('+imports.toString()+')()',awaitPromise:true,returnByValue:true
    },sessionId);
    if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
    assert.match(result.value,/3 of 3 targets verified/);
    console.log('PASS three Chrome photo imports');
    const labReady=new Promise(resolve=>{onLoad=resolve});
    const lab=pathToFileURL(path.resolve('dist/CauliGlyph.html')).href;
    await send('Page.navigate',{url:lab},sessionId);
    await labReady;
    const scan=await send('Runtime.evaluate',{
      expression:'('+liveImport.toString()+')()',awaitPromise:true,returnByValue:true
    },sessionId);
    if(scan.exceptionDetails)throw Error(scan.exceptionDetails.exception?.description||scan.exceptionDetails.text);
    assert.match(scan.result.value,/Transfer digest verified/);
    console.log('PASS Chrome five-frame video stream, worker, duplicate, wrap, camera release and local WebM import');
  }
  try{
    await Promise.race([run(),closed.then(()=>{throw Error('Chrome exited before verification')})]);
  }finally{
    chrome.kill();
    await closed;
    clearTimeout(timeout);
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
  }
}
test().catch(e=>{console.error(e);process.exitCode=1});
