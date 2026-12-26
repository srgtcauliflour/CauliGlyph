// Optional ImageMagick 6 colour loss test. Round trip a full frame via JPEG.
const c=require('..'),png=require('../png.cjs'),{execFileSync}=require('node:child_process');
async function main(){
  for(const depth of [1,2,3]){
    const x=Uint8Array.from({length:c.capacity(depth)},(_,i)=>(i*43+17)%256);
    const g=c.optical(x,depth,0,await c.sha(x));
    for(const scale of [4,6,8])for(const q of [55,85]){
      const input=png.encode(c.raster(g,scale));
      const jpg=execFileSync('convert',['png:-','-sampling-factor','4:2:0','-quality',String(q),'jpg:-'],{input,maxBuffer:10000000});
      const data=execFileSync('convert',['jpg:-','PNG24:-'],{input:jpg,maxBuffer:10000000});
      const image=png.decode(data);
      let frame;
      try{frame=c.readOptical(image)}catch{console.log(depth,scale,q,'rejected');continue}
      if(!c.equal(frame.bytes,x))throw Error('wrong data');
      console.log(depth,scale,q,'verified, corrected',frame.repairs);
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
