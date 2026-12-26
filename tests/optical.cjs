const c=require('..'),png=require('../png.cjs'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
let s=908231;
function rand(){s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296}
const bytes=n=>Uint8Array.from({length:n},()=>rand()*256);
function distort(src,turn,tilt,noise,scale,angleOffset=.06){
  // Inverse projective warp with subpixel sampling, shading, tint and additive noise.
  const w=scale*112,n=src.width,data=new Uint8ClampedArray(w*w*4);
  const angle=turn*Math.PI/2+angleOffset,cs=Math.cos(angle),sn=Math.sin(angle);
  for(let j=0,k=0;j<w;j++)for(let i=0;i<w;i++,k+=4){
    const u=(i+.5)/w-.5,v=(j+.5)/w-.5,den=.84+tilt*u-.04*v;
    const x=((u*cs-v*sn)/den+.5)*n-.5,y=((v*cs+u*sn)/den+.5)*n-.5;
    const a=Math.floor(x),b=Math.floor(y),f=x-a,g=y-b,t=4*(a+b*n),d=src.data;
    for(let ch=0;ch<3;ch++){
      const p=t+ch,q=p+4*n;
      const z=(a<0||b<0||a>=n-1||b>=n-1)?255:
        (d[p]*(1-f)+d[p+4]*f)*(1-g)+(d[q]*(1-f)+d[q+4]*f)*g;
      data[k+ch]=z*(.88+.17*v+.04*ch)+7+noise*(rand()-.5);
    }
    data[k+3]=255;
  }
  return {width:w,height:w,data};
}
function blur(image,weight=.25){
  const {data,width:w,height:h}=image,t=data.slice();
  for(const step of [4,4*w]){
    t.set(data);
    for(let i=step;i<data.length-step;i++)data[i]=(t[i-step]+t[i+step])*weight+t[i]*(1-2*weight);
  }
  return image;
}
async function main(){
  const [flag,dir,...rest]=process.argv.slice(2);
  if(flag!==undefined){
    assert(flag==='--save'&&dir&&!rest.length,'Use --save NEW_DIRECTORY');
    fs.mkdirSync(dir);
  }
  const manifest={version:1,source:'synthetic',runs:[]};
  const save=(name,data)=>fs.writeFileSync(path.join(dir,name),data,{flag:'wx'});
  for(let n=0;n<=32;n++)for(let r=0;r<10;r++){
    const w=c.protect(bytes(191)),copy=w.slice(),used=new Set();
    while(used.size<n){const i=Math.floor(rand()*255);if(!used.has(i)){copy[i]^=1+Math.floor(rand()*255);used.add(i)}}
    assert.equal(c.correct(copy),n);assert.deepEqual(copy,w);
  }
  console.log('330 Reed-Solomon trials passed');
  for(const d of [1,2,3]){
    const max=c.capacity(d),x=bytes(max*3+3),id=await c.sha(x),a=new c.Assembly();
    let p;
    for(const i of [2,3,0,2,1]){
      const grid=c.optical(x,d,i,id);
      p=await a.add(c.readOptical(png.decode(png.encode(c.raster(grid,5)))));
    }
    assert(c.equal(p,x));
    const bad=c.readOptical(c.raster(c.optical(x,d,0,id)));
    bad.id[0]^=1;await assert.rejects(a.add(bad));
    const grid=c.optical(x,d,0,id);
    for(let y=30;y<42;y++)for(let xx=26;xx<38;xx++)grid[y*112+xx]^=(1<<d)-1;
    const fixed=c.readOptical(c.raster(grid,6));assert(c.equal(fixed.bytes,x.slice(0,max)));
    console.log('Depth',d,'capacity',max,'12x12 damage repaired bytes',fixed.repairs);
    for(const scale of [6,4,3,2]){
      let matches=0,failed=0;
      for(let r=0;r<8;r++){
        const target=bytes(max),hash=await c.sha(target),src=c.raster(c.optical(target,d,0,hash));
        const img=blur(distort(src,r%4,.06+.01*r,22,scale));
        if(dir){
          const name='d'+d+'-s'+scale+'-r'+r;
          save(name+'.png',png.encode(img));
          save(name+'.bin',target);
          manifest.runs.push({depth:d,expected:name+'.bin',sha256:Buffer.from(hash).toString('hex'),captures:[name+'.png']});
        }
        const {frame:result,diagnostics}=c.inspectOptical(img);
        if(scale===2){
          const baseline=c.inspectOptical(img,{recovery:false});
          assert.equal(baseline.frame,null);
          assert.equal(baseline.diagnostics.stage,'correction');
          assert.equal(diagnostics.pass,'recovery');
        }else assert.equal(diagnostics.pass,'standard');
        if(!result){
          assert.throws(()=>c.readOptical(img));
          failed++;
          continue;
        }
        assert.equal(diagnostics.stage,'decoded');
        assert.deepEqual(result,c.readOptical(img));
        assert(c.equal(result.bytes,target));matches++;
      }
      console.log('  ',scale,'pixels / cell before margins:',matches,'verified,',failed,'rejected');
      assert.equal(matches,8);
    }
  }
  if(dir)save('synthetic.json',JSON.stringify(manifest,null,2)+'\n');
}
module.exports={distort,blur};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
