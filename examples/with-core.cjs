// Optional. Pass the path to an independent CauliCore checkout.
const path=require('node:path'),assert=require('node:assert/strict');
const glyph=require('..'),core=require(path.resolve(process.argv[2]||'../CauliCore'));
async function main(){
  const chunk=crypto.getRandomValues(new Uint8Array(5200));
  const source=new Uint8Array(chunk.length*10);
  for(let i=0;i<10;i++)source.set(chunk,i*chunk.length);
  const capsule=await core.encode(source);
  const tx=await glyph.encode(capsule,{depth:3});
  // Only raster data crosses the boundary. A receiving device can scan in any order.
  const frames=Array.from({length:tx.count},(_,i)=>tx.frame(i));
  const recovered=await glyph.decode(frames.reverse());
  const output=await core.decode(recovered);
  assert.deepEqual(output,source);
  console.log(source.length,'bytes →',capsule.length,'capsule bytes →',tx.count,'frames → verified');
}
main().catch(e=>{console.error(e);process.exitCode=1});
