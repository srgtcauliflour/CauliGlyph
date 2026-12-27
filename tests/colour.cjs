'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const glyph=require('..');

// Stress the mismatch between small displayed cells and broad swatches.
// Apply a vertical brightness gradient plus a periodic screen pattern only
// to the data area. Preserve the calibration strips for the initial labels.
function screen(image,lift,turn){
  const {width:w,data}=image;
  const rotated=new Uint8ClampedArray(data.length);
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    let u=x,v=y;
    for(let i=0;i<turn;i++)[u,v]=[w-1-v,u];
    const src=4*(y*w+x),dest=4*(v*w+u);
    let amount=0;
    if(x>=32&&x<416&&y>=56&&y<396){
      const pattern=(x*133+y*57+Math.floor(x/4)*71+Math.floor(y/4)*39)%251;
      amount=lift*(1-.32*Math.abs((y-226)/170))+.24*(pattern/251-.5);
    }
    for(let k=0;k<3;k++)rotated[dest+k]=data[src+k]+amount*(255-data[src+k]);
    rotated[dest+3]=255;
  }
  return {...image,data:rotated};
}
async function test(){
  for(const depth of [1,2,3]){
    for(let turn=0;turn<4;turn++){
      const bytes=Buffer.alloc(glyph.capacity(depth));
      for(let i=0;i<bytes.length;i+=32){
        createHash('sha256').update('screen/'+depth+'/'+turn+'/'+i).digest().copy(bytes,i);
      }
      const tx=await glyph.encode(bytes,{depth}),original=tx.frame(0,4);
      const image=screen(original,[0,.44,.43,.39][depth],turn);
      const copy=image.data.slice();
      assert.equal(glyph.inspectOptical(image,{recovery:false}).frame,null);
      const {frame,diagnostics}=glyph.inspectOptical(image);
      assert.equal(diagnostics.pass,'colour');
      assert.equal(diagnostics.stage,'decoded');
      assert.equal(frame.depth,depth);
      assert(diagnostics.attempts.length<=24);
      assert.deepEqual(Buffer.from(await glyph.decode([image])),bytes);
      assert.deepEqual(image.data,copy);
      // Removing all data leaves four valid markers and both swatch rows.
      original.data.fill(255,4*original.width*56,4*original.width*396);
      const blank=glyph.inspectOptical(original);
      assert.equal(blank.diagnostics.pass,'aligned');
      assert.equal(blank.frame,null);
    }
  }
  console.log('PASS 12 colour retries across three depths and four rotations, 12 erased frames rejected');
  // Bow the data lattice while leaving its four corner markers fixed.
  const bytes=Buffer.from('Local grid alignment regression');
  const tx=await glyph.encode(bytes,{depth:3});
  const {width:w,data}=tx.frame(0,6);
  const warped=new Uint8ClampedArray(data.length);
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    const bend=Math.sin(Math.PI*x/w)*Math.sin(Math.PI*y/w);
    const p=4*((y+Math.round(4*bend))*w+x-Math.round(3*bend));
    warped.set(data.subarray(p,p+4),4*(y*w+x));
  }
  const image={width:w,height:w,data:warped};
  assert.equal(glyph.inspectOptical(image,{recovery:false}).frame,null);
  const result=glyph.inspectOptical(image);
  assert.equal(result.diagnostics.pass,'aligned');
  assert.deepEqual(Buffer.from(await new glyph.Assembly().add(result.frame)),bytes);
  console.log('PASS local alignment of curved eight-colour lattice');
}
test().catch(e=>{console.error(e);process.exitCode=1});
