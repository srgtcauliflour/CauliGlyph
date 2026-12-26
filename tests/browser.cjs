// Exercise the unmodified offline page in a fresh headless Chrome profile.
// Use a private debugging pipe to wait for image decoding and Web Crypto.
'use strict';
const {spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
if(!process.env.CHROME_BIN&&!(process.env.GITHUB_ACTIONS&&process.platform==='linux'))process.exit(0);
require('../tools/camera.cjs');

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
