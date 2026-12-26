const c=require('..'),png=require('../png.cjs'),assert=require('node:assert/strict');
async function test(){
  for(const depth of [1,2,3]){
    const cap=c.capacity(depth);
    for(const n of [0,1,3,39,40,cap-1,cap,cap+1,cap*2]){
      const source=Buffer.from(Array.from({length:n},(_,i)=>i*29+5)),expect=Buffer.from(source);
      const tx=await c.encode(source,{depth});source.fill(99);
      assert.equal(tx.count,Math.max(1,Math.ceil(n/cap)));
      const frames=Array.from({length:tx.count},(_,i)=>png.decode(png.encode(tx.frame(i,4))));
      assert.deepEqual(Buffer.from(await c.decode(frames.reverse())),expect);
      if(tx.count>1)await assert.rejects(c.decode(frames.slice(1)),/Missing/);
    }
  }
  await assert.rejects(c.encode(new Uint8Array(1),{depth:4}));
  assert.throws(()=>c.readOptical({width:500,height:500,data:new Uint8Array(1000000)}));
  assert.equal(c.qr('CauliGlyph').length,57);
  console.log('PASS 27 binary round trips, missing frames, invalid inputs, QR generation');
}
test().catch(e=>{console.error(e);process.exitCode=1});
