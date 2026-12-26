'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const png=require('../png.cjs'),glyph=require('..'),{payloads}=require('../tools/capture.cjs');
require('../tools/camera.cjs');

async function test(){
  const html=fs.readFileSync('dist/CauliGlyph-Camera-Test.html','utf8');
  const nodes={};
  for(const [,id] of html.matchAll(/ id="(\w+)"/g))nodes[id]={dataset:{},setAttribute(){}};
  let image,download;
  const sandbox={
    crypto:globalThis.crypto,Blob,Uint8Array,Uint8ClampedArray,setTimeout:fn=>fn(),
    URL:{createObjectURL(blob){download=blob;return 'blob:local'},revokeObjectURL(){}},
    Image:class{async decode(){this.naturalWidth=image.width;this.naturalHeight=image.height}},
    document:{
      getElementById:id=>nodes[id],
      createElement:tag=>tag==='a'?{click(){}}:{getContext:()=>({drawImage(){},getImageData:()=>image})}
    }
  };
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],sandbox);
  nodes.photo.files=[{name:'private.png',size:100}];
  for(const depth of [1,2,3]){
    nodes['d'+depth].onclick();
    assert.match(nodes.target.src,/^data:image\/png;base64,/);
    image=png.decode(Buffer.from(nodes.target.src.split(',')[1],'base64'));
    assert.deepEqual(Buffer.from(await glyph.decode([image])),payloads(depth).full);
    await nodes.photo.onchange();
    assert.match(nodes.result.textContent,/Verified/);
  }
  assert.match(nodes.count.textContent,/3 of 3/);
  nodes.d1.onclick();
  await nodes.photo.onchange();
  assert.match(nodes.result.textContent,/Different frame/);
  image=(await glyph.encode(Buffer.alloc(glyph.capacity(1)),{depth:1})).frame(0);
  await nodes.photo.onchange();
  assert.match(nodes.result.textContent,/did not match/);
  image.data.fill(255);
  await nodes.photo.onchange();
  assert.match(nodes.result.textContent,/markers/);
  nodes.download.onclick();
  const report=await download.text();
  assert(!/private\.png|"bytes"|"id"|base64|sha256/.test(report));
  assert.deepEqual(JSON.parse(report).attempts.map(a=>a.stage),
    ['verified','verified','verified','foreign','verification','markers']);
  console.log('PASS portable camera test, three embedded targets, mismatches and report');
}
test().catch(e=>{console.error(e);process.exitCode=1});
