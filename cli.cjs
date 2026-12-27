const fs=require('node:fs'),path=require('node:path'),glyph=require('./cauliglyph.js'),png=require('./png.cjs');
const [cmd,input,output,opt,...rest]=process.argv.slice(2);
function load(file,max){
  if(fs.statSync(file).size>max)throw Error('Input exceeds limit.');
  return fs.readFileSync(file);
}
function save(file,data){fs.writeFileSync(file,data,{flag:'wx'})}
async function main(){
  if(cmd==='send'&&input&&output&&(rest.length===0||(rest.length===1&&rest[0]==='--repair'&&opt!=='--repair'))){
    const repair=opt==='--repair'||rest[0]==='--repair';
    const data=load(input,glyph.MAX),tx=await glyph.encode(data,{depth:opt==='--repair'?3:Number(opt??3),repair});
    if(tx.count>2048)throw Error('Batch limit of 2048 PNGs exceeded.');
    fs.mkdirSync(output);
    for(let i=0;i<tx.count;i++){
      save(path.join(output,String(i+1).padStart(5,'0')+'.png'),png.encode(tx.frame(i)));
    }
    console.log(data.length,'bytes in',tx.count,'frames');
  }else if(cmd==='receive'&&input&&output&&opt===undefined){
    const files=fs.readdirSync(input).filter(n=>/\.png$/i.test(n));
    if(files.length>4096)throw Error('Too many images.');
    function* images(){for(const f of files)yield png.decode(load(path.join(input,f),32*1024*1024))}
    const bytes=await glyph.decode(images());
    save(output,bytes);console.log('Verified',bytes.length,'bytes');
  }else throw Error('node cli.cjs send FILE NEW_DIRECTORY [1|2|3] [--repair]\nnode cli.cjs receive DIRECTORY NEW_FILE');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
