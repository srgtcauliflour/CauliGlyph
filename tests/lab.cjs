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
    document:{getElementById:id=>nodes[id],querySelectorAll:()=>Object.values(nodes)}};
  vm.runInNewContext(html.split('<script>')[1].split('</script>')[0].trim().replace(/demo\(\);$/,'globalThis.ready=demo();'),sandbox);
  await sandbox.ready;
  assert(!nodes.err.textContent,nodes.err.textContent);
  for(const depth of [1,2,3]){
    nodes.depth.value=String(depth);nodes.depth.onchange();await nodes.verify.onclick();
    assert.match(nodes.proof.textContent,/bytes verified/);
  }
  nodes.note.value='';await nodes.build.onclick();await nodes.verify.onclick();
  assert.match(nodes.proof.textContent,/All 0 bytes verified/);
  assert(!nodes.err.textContent,nodes.err.textContent);
  console.log('PASS bundled lab with simulated controls');
}
test().catch(e=>{console.error(e);process.exitCode=1});
