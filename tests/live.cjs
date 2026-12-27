// Run the bundled lab with a controllable video source and clock. No hardware.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const glyph=require('..');
require('../tools/lab.cjs');
async function test(){
  const html=fs.readFileSync('dist/CauliGlyph.html','utf8');
  const nodes={},handlers={},timers=new Set();
  for(const [,id] of html.matchAll(/ id="(\w+)"/g)){
    nodes[id]={value:'',files:[],setAttribute(){},getContext:()=>({putImageData(){}})};
  }
  const listeners=(name,fn)=>{handlers[name]=fn};
  let pixels,stops=0,opens=0,ended,revoked=0;
  function stream(){
    const track={stop(){stops++},addEventListener(name,fn){ended=fn}};
    return {getTracks:()=>[track],getVideoTracks:()=>[track]};
  }
  async function open(options){
    assert.equal(options.audio,false);
    assert.equal(options.video.facingMode.ideal,'environment');
    opens++;return stream();
  }
  const mediaDevices={getUserMedia:open};
  nodes.depth.value='3';
  Object.assign(nodes.video,{play:async()=>{},pause(){},load(){},removeAttribute(){},
    videoWidth:768,videoHeight:448,readyState:4});
  const sandbox={console,performance,Blob,TextEncoder,TextDecoder,Uint8Array,Uint8ClampedArray,
    ImageData:class{},crypto:globalThis.crypto,navigator:{mediaDevices},addEventListener:listeners,
    setTimeout(fn){timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn),clearInterval(){},
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){revoked++}},
    Image:class{async decode(){this.naturalWidth=this.naturalHeight=448}},
    document:{addEventListener:listeners,getElementById:id=>nodes[id],querySelectorAll:()=>Object.values(nodes),
      createElement(){
        const canvas={getContext:()=>({canvas,drawImage(src,...args){
          if(src===nodes.video)assert.deepEqual(args,[160,0,448,448,0,0,448,448]);
        },getImageData:()=>pixels})};
        return canvas;
      }}
  };
  const context=vm.createContext(sandbox);
  const run=code=>vm.runInContext(code,context);
  await run(html.split('<script>')[1].split('</script>')[0]);
  assert.equal(opens,0);
  const bytes=Buffer.alloc(7200,73),tx=await glyph.encode(bytes);
  const frame=i=>tx.frame(i,4);
  async function tick(image){
    pixels=image;
    assert.equal(timers.size,1);
    const [fn]=timers;timers.delete(fn);
    fn();
    for(let i=0;i<100&&timers.size===0&&run('!!scanner.session');i++)
      await new Promise(resolve=>setTimeout(resolve,2));
  }
  nodes.read.onclick();
  await nodes.start.onclick();
  assert.equal(opens,1);
  await tick(frame(2));
  assert.match(nodes.missing.textContent,/1–2, 4/);
  await tick(frame(2));
  const blank=frame(0);blank.data.fill(255);
  await tick(blank);
  await tick((await glyph.encode(Buffer.from('other'))).frame(0,4));
  assert.equal(nodes.meter.value,1);
  assert.match(nodes.counts.textContent,/1 repeats · 2 unreadable/);
  nodes.pause.onclick();
  assert.equal(stops,1);assert.equal(timers.size,0);
  nodes.photos.files=[{size:128}];pixels=frame(3);await nodes.scan.onclick();
  assert.equal(nodes.meter.value,2);
  await nodes.start.onclick();
  await tick(frame(0));
  assert.equal(nodes.save.hidden,true);
  assert.match(nodes.missing.textContent,/Missing 2\./);
  sandbox.document.hidden=true;handlers.visibilitychange();
  assert.equal(stops,2);assert.equal(timers.size,0);
  sandbox.document.hidden=false;
  await nodes.start.onclick();
  await tick(frame(1));
  assert.equal(stops,3);assert.equal(timers.size,0);
  assert.equal(nodes.save.hidden,false);
  assert.deepEqual(Buffer.from(run('download')),bytes);
  assert.match(nodes.timings.textContent,/Verified in .*including pauses/);
  assert.equal(nodes.video.srcObject,null);
  nodes.reset.onclick();
  assert.equal(nodes.meter.value,0);
  await nodes.start.onclick();ended();
  assert.equal(stops,4);assert.equal(timers.size,0);
  await nodes.start.onclick();handlers.pagehide();
  assert.equal(stops,5);
  mediaDevices.getUserMedia=async()=>{throw Object.assign(Error(),{name:'NotAllowedError'})};
  await nodes.start.onclick();
  assert.match(nodes.hint.textContent,/denied/);
  assert.equal(nodes.stills.hidden,false);
  let grant;
  mediaDevices.getUserMedia=()=>new Promise(resolve=>{grant=resolve});
  const request=nodes.start.onclick();
  nodes.reset.onclick();grant(stream());await request;
  assert.equal(stops,6);assert.equal(timers.size,0);
  mediaDevices.getUserMedia=open;
  nodes.recording.files=[{}];await nodes.recording.onchange();
  assert.equal(nodes.video.loop,true);
  const empty=(await glyph.encode(new Uint8Array())).frame(0,4);
  await tick(empty);
  assert.equal(run('download.length'),0);
  assert.equal(revoked,2); // still and recording
  nodes.reset.onclick();
  let worker;
  sandbox.Worker=class{constructor(){worker=this}postMessage(){}terminate(){this.closed=true}};
  await nodes.start.onclick();
  const [step]=timers;timers.delete(step);step();
  assert.equal(timers.size,0);
  nodes.make.onclick();
  assert(worker.closed);
  await worker.onmessage({data:glyph.inspectOptical(empty)});
  assert.equal(nodes.save.hidden,true);assert.equal(timers.size,0);
  assert.equal(stops,7);
  nodes.reset.onclick();
  const protectedTx=await glyph.encode(bytes,{repair:true});
  for(const i of [0,2,3,4]){
    sandbox.testFrame=glyph.readOptical(protectedTx.frame(i,4));
    await run('acceptFrame(testFrame)');
  }
  assert.deepEqual(Buffer.from(run('download')),bytes);
  assert.match(nodes.progress.textContent,/1 reconstructed/);
  assert.equal(nodes.missing.textContent,'');
  console.log('PASS live assembly, duplicates, gaps, pause, still import, video, interruptions and late callbacks');
}
test().catch(e=>{console.error(e);process.exitCode=1});
