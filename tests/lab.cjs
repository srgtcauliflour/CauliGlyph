// Test the actual browser bundle in a simulated UI. No display or network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
require('../tools/lab.cjs');
async function test(){
  const html=fs.readFileSync('dist/CauliGlyph.html','utf8');
  const nodes={};
  for(const match of html.matchAll(/ id="(\w+)"/g)){
    let pixels;
    nodes[match[1]]={files:[],setAttribute(){},value:'',getContext(){return {fillRect(){},putImageData(p){pixels=p},getImageData(){return pixels}}}};
  }
  if(nodes.depth) nodes.depth.value='3';
  const sandbox={TextEncoder,TextDecoder,Blob,URL,console,setTimeout,clearInterval,crypto:globalThis.crypto,Uint8Array,Uint8ClampedArray,btoa,atob,
    CompressionStream,DecompressionStream,ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height})}},
    addEventListener(){},document:{addEventListener(){},getElementById:id=>nodes[id],querySelectorAll:()=>Object.values(nodes)}};
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0].trim().replace(/demo\(\);$/,'globalThis.ready=demo();'),sandbox);
  await sandbox.ready;
  assert(!nodes.err.textContent,nodes.err.textContent);
  for(const depth of [1,2,3]){
    nodes.depth.value=String(depth);nodes.depth.onchange();await nodes.verify.onclick();
    assert.match(nodes.proof.textContent,/bytes verified/);
  }
  nodes.repair.checked=true;nodes.repair.onchange();nodes.next.onclick();await nodes.verify.onclick();
  assert.match(nodes.cap.textContent,/Repair/);
  assert.match(nodes.proof.textContent,/Frame 2 decoded and matched/);
  nodes.repair.checked=false;nodes.repair.onchange();
  nodes.note.value='';await nodes.build.onclick();await nodes.verify.onclick();
  assert.match(nodes.proof.textContent,/All 0 bytes verified/);
  assert(!nodes.err.textContent,nodes.err.textContent);
  // Exercise the bundled opt-in paths with controlled pixels and local downloads.
  let image=nodes.frame.getContext().getImageData(),blob;
  sandbox.Image=class{async decode(){this.naturalWidth=image.width;this.naturalHeight=image.height}};
  sandbox.URL={createObjectURL(value){blob=value;return 'blob:local'},revokeObjectURL(){}};
  sandbox.setTimeout=fn=>fn();
  sandbox.document.createElement=tag=>{
    if(tag==='a')return {click(){}};
    assert.equal(tag,'canvas');
    return {getContext:()=>({drawImage(){},getImageData:()=>image}),
      toBlob:callback=>callback(new Blob([image.data],{type:'image/png'}))};
  };
  nodes.photos.files=[{size:100,name:'private.png'}];
  await nodes.scan.onclick();
  assert.equal(nodes.stats.hidden,true);
  assert.match(nodes.result.textContent,/0 bytes reconstructed/);
  nodes.reset.onclick();
  nodes.inspect.checked=true;
  await nodes.scan.onclick();
  assert.match(nodes.summary.textContent,/accepted.*4\/4 corners.*8.00 px/);
  nodes.report.onclick();
  const report=await blob.text();
  assert(!report.includes('private.png'));
  const [event]=JSON.parse(report).events;
  assert.equal(event.verified,true);
  for(const key of ['id','bytes','data'])assert(!(key in event));
  nodes.reset.onclick();
  image.data.fill(255);
  await nodes.scan.onclick();
  assert.match(nodes.summary.textContent,/markers.*0\/4 corners/);
  assert.equal(nodes.save.hidden,true);
  assert.equal(nodes.capture.hidden,false);
  await nodes.capture.onclick();
  assert.equal(blob.type,'image/png');
  nodes.inspect.checked=false;nodes.inspect.onchange();
  assert.equal(nodes.stats.hidden,true);
  console.log('PASS bundled lab with simulated controls, capture diagnostics and exports');
}
test().catch(e=>{console.error(e);process.exitCode=1});
