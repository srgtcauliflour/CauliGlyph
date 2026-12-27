'use strict';
const g=require('..'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
async function test(){
  const bytes=Buffer.concat(Array.from({length:5600},(_,i)=>createHash('sha256').update('CauliGlyph-16fps-'+i).digest()));
  const tx=await g.encode(bytes,{repair:true}),legacy=await g.encode(bytes);
  assert.equal(tx.count,96);
  assert.equal(tx.dataCount,80);
  assert.deepEqual(legacy.frame(0),tx.frame(0));
  assert.throws(()=>legacy.frame(80));
  const frames=Array.from({length:96},(_,i)=>g.readOptical(tx.frame(i,4)));
  const losses=[
    [19,23,36,37,41,45,49,51,54,62,74,79],
    [2,15,17,19,23,28,33,36,38,42,47,49,54,56,62,65,68,70,75,78],
    [19,23,36,49,54,62],[6],[],[...Array(16)].map((_,i)=>i+65),
    [1,7,46,80,81,83,84,85,86,88,89,90,91,93,94,95]
  ];
  for(const lost of losses){
    const a=new g.Assembly();
    let result;
    for(const f of frames.slice().reverse())if(!lost.includes(f.index+1))result=await a.add(f);
    if(lost.length>16){assert.equal(result,null);continue}
    assert.deepEqual(Buffer.from(result),bytes);
    assert.deepEqual(Buffer.from(await a.add(frames[95])),bytes);
  }
  const a=new g.Assembly();
  for(const f of frames.slice(17))assert.equal(await a.add(f),null);
  assert.deepEqual(Buffer.from(await a.add(frames[0])),bytes);
  assert.equal(a.recovered,16);
  await assert.rejects(a.add({...frames[80],index:96}));
  await assert.rejects(a.add({...frames[80],parity:false}));
  await assert.rejects(a.add({...frames[80],bytes:new Uint8Array(2260)}));
  const bad=new g.Assembly();
  for(const f of frames.slice(1,80))await bad.add(f);
  await assert.rejects(bad.add({...frames[80],bytes:new Uint8Array(2260)}),/digest/);
  for(const depth of [1,2,3]){
    for(const n of [0,1,g.capacity(depth),g.capacity(depth)*80+3]){
      const p=bytes.subarray(0,n),t=await g.encode(p,{depth,repair:true});
      const images=function*(){
        for(let i=t.count-1;i>=0;i--)if(i!==0&&(i!==80||i>=t.dataCount))yield t.frame(i,4);
      };
      assert.deepEqual(Buffer.from(await g.decode(images())),p);
    }
  }
  console.log('PASS CP1 optical recovery, observed gaps, mixed losses, corruption and group boundaries');
}
test().catch(e=>{console.error(e);process.exitCode=1});
