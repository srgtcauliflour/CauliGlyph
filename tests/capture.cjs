'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {generate,replay}=require('../tools/capture.cjs'),glyph=require('..'),png=require('../png.cjs');

async function test(){
  const golden=(await glyph.encode(Buffer.from('Cauli'))).frame(0);
  assert.equal(createHash('sha256').update(golden.data).digest('hex'),
    '4fb1807bf3cfbab270bfa2b50c66e21064f867b9c7179a2ccf5ed33d2d34a454');
  const {frame,diagnostics:d}=glyph.inspectOptical(golden);
  assert.deepEqual(frame,glyph.readOptical(golden));
  assert.equal(d.pixelsPerCell,8);
  assert(d.markers.every(m=>m.candidates>=1&&m.score>=0));
  assert(d.attempts[0].separation>100);
  assert.deepEqual(d.attempts[0].blockRepairs,Array(12).fill(0));
  assert(d.elapsedMs>=0);
  assert.equal(glyph.inspectOptical({width:1,height:1,data:[]}).diagnostics.stage,'input');
  const target=Buffer.from('private'),grid=glyph.optical(target,2,0,await glyph.sha(target));
  for(let y=30;y<42;y++)for(let x=26;x<38;x++)grid[y*112+x]^=3;
  const repaired=glyph.inspectOptical(glyph.raster(grid,4));
  assert.equal(repaired.frame.repairs,48);
  assert.equal(repaired.diagnostics.attempts.at(-1).blockRepairs.reduce((s,n)=>s+n),48);
  for(const y of [9,100])for(let j=0;j<3;j++)grid.fill(8,(y+j)*112+16,(y+j)*112+96);
  assert.equal(glyph.inspectOptical(glyph.raster(grid,4)).diagnostics.stage,'calibration');
  // Simulate a lifted video black level without using private captures.
  const raised=golden.data.slice();
  for(let i=0;i<raised.length;i+=4){
    if(raised[i]===0)raised[i]=raised[i+1]=raised[i+2]=96;
  }
  const bright={...golden,data:raised};
  assert.equal(glyph.inspectOptical(bright,{recovery:false}).diagnostics.stage,'markers');
  const retry=glyph.inspectOptical(bright);
  assert.equal(retry.diagnostics.markerThreshold,115);
  assert.deepEqual(retry.frame,frame);
  // A single washed-out corner must trigger the final marker pass.
  for(let y=98*8;y<112*8;y++)for(let x=98*8;x<112*8;x++){
    const p=(y*golden.width+x)*4;
    if(raised[p]===96)raised[p]=raised[p+1]=raised[p+2]=140;
  }
  const lifted=glyph.inspectOptical(bright);
  assert.equal(lifted.diagnostics.markerThreshold,160);
  assert.deepEqual(lifted.frame,frame);
  golden.data.fill(255);
  const blank=glyph.inspectOptical(golden);
  assert.equal(blank.frame,null);
  assert.equal(blank.diagnostics.stage,'markers');
  assert(blank.diagnostics.markers.every(m=>m.candidates===0&&m.score===null));

  const root=fs.mkdtempSync(path.join(os.tmpdir(),'glyph-')),dir=path.join(root,'session');
  const file=name=>path.join(dir,name);
  try{
    await generate(dir);
    await assert.rejects(generate(dir),{code:'EEXIST'});
    const controls=await replay(file('controls.json'));
    assert.equal(controls.overall.verified,21);
    assert.equal(controls.overall.accepted,36);
    assert.equal(controls.overall.verifiedBytesPerSecond,null);
    assert.deepEqual(controls.overall.failures,{});
    const {runs}=JSON.parse(fs.readFileSync(file('controls.json')));
    const over=runs.find(r=>r.expected==='d3-over.bin'),[a,b]=over.captures;
    const empty=runs.find(r=>r.expected==='d3-empty.bin');
    const manifest=file('stress.json');
    const run=(...runs)=>{
      fs.writeFileSync(manifest,JSON.stringify({version:1,source:'synthetic',runs}));
      return replay(manifest);
    };
    fs.writeFileSync(file('blank.png'),png.encode(golden));
    fs.writeFileSync(file('bad.png'),'invalid');
    const wrong=Buffer.from(fs.readFileSync(file(over.expected)));
    wrong[0]^=1;
    const grid=glyph.optical(wrong,3,0,Buffer.from(over.sha256,'hex'));
    fs.writeFileSync(file('wrong.png'),png.encode(glyph.raster(grid,4)));
    const report=await run(
      {...over,captures:[b,b,'blank.png','bad.png','missing.png',...empty.captures,'wrong.png',a],elapsedMs:1000},
      {...over,captures:[a],timeout:true,elapsedMs:2000}
    );
    assert.deepEqual(report.overall.failures,{markers:1,png:1,file:1,foreign:1,mismatch:1});
    assert.equal(report.overall.duplicates,1);
    assert.equal(report.overall.timeouts,1);
    assert.equal(report.overall.verified,1);
    assert.equal(report.overall.verifiedBytesPerSecond,2261/3);
    assert.deepEqual(report.runs[1].missing,[1]);
    assert(!JSON.stringify(report).includes('blank.png'));
    assert(!JSON.stringify(report).includes(over.sha256));
    assert.equal((await run({...empty,captures:[],timeout:true})).overall.failed,1);
    await assert.rejects(run({...over,captures:['../escape.png']}),/sibling/);
    await assert.rejects(run({...over,elapsedMs:0}),/elapsedMs/);
    await assert.rejects(run({...over,sha256:'0'.repeat(64)}),/SHA-256/);
  }finally{fs.rmSync(root,{recursive:true,force:true})}
  console.log('PASS diagnostics, CC1 raster, 21 controls and mixed capture replay');
}
test().catch(e=>{console.error(e);process.exitCode=1});
