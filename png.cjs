// Bounded PNG bridge for non-interlaced 8-bit RGB/RGBA. Browser uses its own image decoder.
const z=require('node:zlib'),{crc}=require('./cauliglyph.js');
const sig=Buffer.from('89504e470d0a1a0a','hex');
function u(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(type,b){
  const body=Buffer.concat([Buffer.from(type),b]);
  return Buffer.concat([u(b.length),body,u(crc(body))]);
}
function encode({width:w,height:h,data}){
  const head=Buffer.concat([u(w),u(h),Buffer.from([8,6,0,0,0])]);
  const rows=Buffer.alloc((4*w+1)*h);
  for(let j=0;j<h;j++)rows.set(data.subarray(j*4*w,(j+1)*4*w),j*(4*w+1)+1);
  return Buffer.concat([sig,chunk('IHDR',head),chunk('IDAT',z.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
function decode(b){
  function need(v){if(!v)throw Error('Use a valid 8-bit RGB/RGBA PNG up to 5 megapixels.')}
  need(b.subarray(0,8).equals(sig));
  let w,h,d,end=false;const chunks=[];
  for(let i=8;i+12<=b.length;){
    const n=b.readUInt32BE(i),type=b.toString('ascii',i+4,i+8),p=i+8;
    need(p+n+4<=b.length&&b.readUInt32BE(p+n)===crc(b.subarray(i+4,p+n)));
    if(type==='IHDR'){
      need(i===8&&n===13);w=b.readUInt32BE(p);h=b.readUInt32BE(p+4);
      need(w&&h&&w*h<=5000000&&b[p+8]===8&&[2,6].includes(b[p+9])&&!b[p+10]&&!b[p+11]&&!b[p+12]);
      d=b[p+9]===2?3:4;
    }else if(type==='IDAT'){need(chunks.length<8192);chunks.push(b.subarray(p,p+n))}
    else if(type==='IEND'){end=true;break}
    i=p+n+4;
  }
  need(w&&end);
  const stride=w*d,limit=(stride+1)*h,raw=z.inflateSync(Buffer.concat(chunks),{maxOutputLength:limit});
  need(raw.length===limit);
  const data=new Uint8ClampedArray(w*h*4);
  for(let y=0,j=0;y<h;y++){
    const filter=raw[j++];need(filter<=4);
    for(let i=0;i<stride;i++,j++){
      const a=i>=d?raw[j-d]:0,t=y?raw[j-stride-1]:0,c=y&&i>=d?raw[j-stride-d-1]:0;
      const pa=Math.abs(t-c),pb=Math.abs(a-c),pc=Math.abs(a+t-2*c);
      const pred=pa<=pb&&pa<=pc?a:pb<=pc?t:c;
      raw[j]+=filter===0?0:filter===1?a:filter===2?t:filter===3?(a+t)>>1:pred;
      const pos=(y*w+Math.floor(i/d))*4;
      data[pos+3]=255;data[pos+i%d]=raw[j];
    }
  }
  return {data,width:w,height:h};
}
module.exports={encode,decode};
