'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const glyph=require('..'),png=require('../png.cjs');
const digest=data=>createHash('sha256').update(data).digest('hex');
const MiB=1024*1024;
function requireValue(ok,message){if(!ok)throw Error(message)}

function payloads(depth){
  const cap=glyph.capacity(depth);
  function random(name,size){
    const bytes=Buffer.alloc(size);
    for(let i=0;i<size;i+=32){
      createHash('sha256').update('CC1/v1/'+depth+'/'+name+'/'+i).digest().copy(bytes,i);
    }
    return bytes;
  }
  return {
    empty:Buffer.alloc(0),one:random('one',1),full:random('full',cap),
    over:random('over',cap+1),multi:random('multi',3*cap+17),
    repeat:Buffer.alloc(2*cap,0xa5),text:Buffer.from('CauliGlyph • offline 🌱')
  };
}

async function generate(dir){
  fs.mkdirSync(dir);
  const save=(name,data)=>fs.writeFileSync(path.join(dir,name),data,{flag:'wx'});
  const manifest={version:1,source:'control',runs:[]};
  for(const depth of [1,2,3]){
    for(const [name,bytes] of Object.entries(payloads(depth))){
      const stem='d'+depth+'-'+name,expected=stem+'.bin',captures=[];
      const tx=await glyph.encode(bytes,{depth}),assembly=new glyph.Assembly();
      save(expected,bytes);
      let result;
      for(let index=0;index<tx.count;index++){
        const image=tx.frame(index),file=stem+'-'+index+'.png';
        result=await assembly.add(glyph.readOptical(image));
        save(file,png.encode(image));
        captures.push(file);
      }
      requireValue(result!==null&&glyph.equal(result,bytes),'Direct RGBA control failed.');
      manifest.runs.push({depth,expected,sha256:digest(bytes),captures});
    }
  }
  save('controls.json',JSON.stringify(manifest,null,2)+'\n');
  const runs=manifest.runs.filter(r=>r.expected.endsWith('-full.bin')).map(r=>({
    ...r,captures:['photo-d'+r.depth+'.png']
  }));
  save('camera.example.json',JSON.stringify({version:1,source:'camera',runs},null,2)+'\n');
}

// A manifest may be shared. Only read regular sibling files with simple names.
function load(file,max){
  const stat=fs.lstatSync(file);
  requireValue(stat.isFile()&&stat.size<=max,'Expected a regular file within the size limit.');
  return fs.readFileSync(file);
}
function validate(manifest){
  const {version,source,runs}=manifest;
  requireValue(version===1&&['control','synthetic','camera','print'].includes(source),
    'Unsupported manifest version or source.');
  requireValue(Array.isArray(runs)&&runs.length&&runs.length<=256,'Expected 1–256 runs.');
  let count=0;
  for(const r of runs){
    requireValue([1,2,3].includes(r.depth)&&/^[a-f0-9]{64}$/.test(r.sha256)&&typeof r.sha256==='string',
      'Invalid depth or expected digest.');
    requireValue(typeof r.expected==='string'&&/^[a-z0-9_-]+\.bin$/i.test(r.expected),'Invalid expected filename.');
    requireValue(Array.isArray(r.captures)&&r.captures.every(f=>typeof f==='string'&&/^[a-z0-9_-]+\.png$/i.test(f)),
      'Use simple sibling PNG filenames.');
    count+=r.captures.length;
    requireValue(count<=4096,'Too many captures.');
    if(r.elapsedMs!==undefined)requireValue(Number.isFinite(r.elapsedMs)&&r.elapsedMs>0,'Invalid elapsedMs.');
    if(r.timeout!==undefined)requireValue(typeof r.timeout==='boolean','Invalid timeout flag.');
    if(r.presentations!==undefined)requireValue(Number.isSafeInteger(r.presentations)&&r.presentations>=0,'Invalid presentations.');
  }
}

async function runCapture(dir,run,recovery){
  const {depth,expected,sha256,captures,elapsedMs,presentations}=run;
  const bytes=load(path.join(dir,expected),glyph.MAX);
  requireValue(digest(bytes)===sha256,'Expected payload failed its SHA-256 check.');
  const id=Buffer.from(sha256.slice(0,32),'hex'),cap=glyph.capacity(depth);
  const total=Math.max(1,Math.ceil(bytes.length/cap)),assembly=new glyph.Assembly();
  const events=[];
  let verified=false;
  const start=performance.now();
  for(const file of captures){
    const event={stage:'file'};
    events.push(event);
    let image;
    try{
      const encoded=load(path.join(dir,file),32*MiB);
      event.stage='png';
      image=png.decode(encoded);
    }catch{continue}
    const {frame,diagnostics}=glyph.inspectOptical(image,{recovery});
    Object.assign(event,{width:image.width,height:image.height},diagnostics);
    if(!frame)continue;
    if(frame.depth!==depth||frame.size!==bytes.length||!glyph.equal(frame.id,id)){
      event.stage='foreign';
      continue;
    }
    const offset=frame.index*cap;
    if(!glyph.equal(frame.bytes,bytes.subarray(offset,offset+cap))){
      event.stage='mismatch';
      continue;
    }
    event.index=frame.index;
    event.repairs=frame.repairs;
    if(assembly.parts.has(frame.index)){
      event.stage='duplicate';
      continue;
    }
    const output=await assembly.add(frame);
    event.stage='accepted';
    if(output!==null){
      requireValue(glyph.equal(output,bytes),'Incorrect reconstructed bytes.');
      verified=true;
    }
  }
  const missing=Array.from({length:total},(_,i)=>i).filter(i=>!assembly.parts.has(i));
  requireValue(!verified||!run.timeout,'A completed run cannot be a timeout.');
  return {depth,bytes:bytes.length,total,verified,timeout:run.timeout===true,missing,events,
    elapsedMs,presentations,replayMs:performance.now()-start};
}

function summarise(runs){
  const failures=new Map();
  let accepted=0,recovered=0,duplicates=0,verified=0,verifiedBytes=0,timeouts=0,missing=0;
  for(const r of runs){
    if(r.verified){verified++;verifiedBytes+=r.bytes}
    if(r.timeout)timeouts++;
    missing+=r.missing.length;
    for(const e of r.events){
      if(e.stage==='accepted'){
        accepted++;
        if(e.pass==='recovery'||e.pass==='colour'||e.pass==='aligned'||e.pass==='sharpened')recovered++;
      }
      else if(e.stage==='duplicate')duplicates++;
      else failures.set(e.stage,(failures.get(e.stage)||0)+1);
    }
  }
  const elapsedMs=runs.every(r=>r.elapsedMs!==undefined)?runs.reduce((n,r)=>n+r.elapsedMs,0):null;
  const presentations=runs.every(r=>r.presentations!==undefined)?runs.reduce((n,r)=>n+r.presentations,0):null;
  const ranked=[...failures].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  return {runs:runs.length,verified,failed:runs.length-verified,timeouts,verifiedBytes,accepted,recovered,duplicates,
    missing,failures:Object.fromEntries(ranked),elapsedMs,presentations,
    verifiedBytesPerSecond:elapsedMs===null?null:verifiedBytes*1000/elapsedMs};
}

async function replay(file,{recovery=true}={}){
  const manifest=JSON.parse(load(file,MiB));
  validate(manifest);
  const runs=[];
  for(const run of manifest.runs)runs.push(await runCapture(path.dirname(file),run,recovery));
  const byDepth={};
  for(const depth of [1,2,3]){
    const group=runs.filter(r=>r.depth===depth);
    if(group.length)byDepth[depth]=summarise(group);
  }
  return {version:1,source:manifest.source,recovery,byDepth,overall:summarise(runs),runs};
}
function print(report){
  console.log('CC1 replay ('+report.source+')');
  console.log('Depth | Verified | Failed | Timeout | Unique | Recovered | Duplicates | Missing | Verified B/s | Rejected by stage');
  for(const [depth,s] of [...Object.entries(report.byDepth),['All',report.overall]]){
    const reasons=Object.entries(s.failures).map(([k,n])=>k+' '+n).join(', ');
    console.log([depth,s.verified+'/'+s.runs,s.failed,s.timeouts,s.accepted,s.recovered,s.duplicates,s.missing,
      s.verifiedBytesPerSecond?.toFixed(1)??'—',reasons||'none'].join(' | '));
  }
}
async function main([command,file,...options]){
  if(command==='generate'&&file&&!options.length){
    await generate(file);
    file=path.join(file,'controls.json');
  }else if(command!=='replay'||!file||options.some(o=>!['--json','--standard-only'].includes(o))){
    throw Error('node tools/capture.cjs generate NEW_DIRECTORY\nnode tools/capture.cjs replay MANIFEST [--json] [--standard-only]');
  }
  const report=await replay(file,{recovery:!options.includes('--standard-only')});
  if(options.includes('--json'))console.log(JSON.stringify(report,null,2));
  else print(report);
  if(report.overall.failed||report.overall.failures.mismatch)process.exitCode=2;
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={generate,replay,payloads};
