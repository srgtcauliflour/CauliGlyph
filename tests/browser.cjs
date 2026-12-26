// Run on the hosted Linux runner with its installed Chrome and an empty profile.
// The generated test page supplies its own three PNGs through the photo input.
'use strict';
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
if(!process.env.CHROME_BIN&&!(process.env.GITHUB_ACTIONS&&process.platform==='linux'))process.exit(0);
require('../tools/camera.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'glyph-browser-'));
try{
  const html=fs.readFileSync('dist/CauliGlyph-Camera-Test.html','utf8');
  const test=path.join(dir,'test.html');
  fs.writeFileSync(test,html.replace('</html>',`
<script>
(async()=>{
  for(let d=1;d<=3;d++){
    document.getElementById('d'+d).click();
    const img=document.getElementById('target');
    await img.decode();
    const bytes=Uint8Array.from(atob(img.src.split(',')[1]),c=>c.charCodeAt(0));
    const transfer=new DataTransfer();
    transfer.items.add(new File([bytes],'capture.png',{type:'image/png'}));
    const input=document.getElementById('photo');
    input.files=transfer.files;
    await input.onchange();
    const output=document.getElementById('result');
    if(output.dataset.ok!=='true')throw Error(output.textContent);
  }
  document.body.textContent='PASS three Chrome photo imports';
})().catch(e=>{document.body.textContent='FAIL '+e.message});
</script></html>`));
  const run=spawnSync(process.env.CHROME_BIN||'google-chrome',[
    '--headless','--disable-gpu','--disable-background-networking','--no-first-run',
    '--user-data-dir='+path.join(dir,'profile'),'--virtual-time-budget=15000','--dump-dom',pathToFileURL(test).href
  ],{encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});
  if(run.error)throw run.error;
  assert.equal(run.status,0,run.stderr.slice(-1500));
  const body=run.stdout.match(/<body[^>]*>([\s\S]*?)<\/body>/)?.[1]??'';
  assert(body.trim()==='PASS three Chrome photo imports',body.slice(0,300)||run.stderr.slice(-500));
  console.log(body.trim());
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
