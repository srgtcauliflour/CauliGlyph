'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {distort,blur}=require('./optical.cjs');
const glyph=require('..');

// Independent of the original 96 fixtures. Compare identical pixel buffers
// with and without recovery. Include a no-blur control for each transform.
async function test(){
  let negative=0;
  for(const depth of [1,2,3]){
    const totals={};
    for(let i=0;i<12;i++){
      const bytes=createHash('sha256').update('recovery-'+depth+'-'+i).digest();
      const tx=await glyph.encode(bytes,{depth});
      const image=distort(tx.frame(0),(i+1)%4,-.08+i*.014,12+3*(i%5),2,-.09+i*.015);
      for(const weight of [0,.18,.25,.28]){
        const capture=blur({...image,data:image.data.slice()},weight);
        const copy=capture.data.slice();
        const base=glyph.inspectOptical(capture,{recovery:false});
        const {frame,diagnostics}=glyph.inspectOptical(capture);
        const stats=totals[weight]??={standard:0,verified:0};
        if(base.frame){
          stats.standard++;
          assert.deepEqual(frame,base.frame);
          assert.equal(diagnostics.pass,'standard');
        }
        if(frame){
          const output=await new glyph.Assembly().add(frame);
          assert.deepEqual(Buffer.from(output),bytes);
          stats.verified++;
        }
        assert.deepEqual(capture.data,copy);
      }
      // Deliberately erase the middle of a low resolution symbol.
      image.data.fill(255,4*image.width*65,4*image.width*130);
      const bad=glyph.inspectOptical(image);
      assert.equal(bad.frame,null);
      assert.equal(bad.diagnostics.pass,'recovery');
      assert(bad.diagnostics.attempts.length<=24);
      negative++;
    }
    for(const weight of [0,.18,.25])assert.equal(totals[weight].verified,12);
    assert(totals[.28].verified>=[0,11,10,3][depth]);
    console.log('Depth',depth,totals);
  }
  console.log('Rejected',negative,'occluded frames');
}
test().catch(e=>{console.error(e);process.exitCode=1});
