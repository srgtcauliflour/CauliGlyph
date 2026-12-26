const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const load=file=>fs.readFileSync(path.join(root,file),'utf8');
const codec=load('cauliglyph.js');
const worker=codec+'\nself.onmessage=e=>self.postMessage(CauliGlyph.inspectOptical(e.data));';
const scripts=[codec,'const opticalWorkerSource='+JSON.stringify(worker)+';',load('web/live.js'),load('web/ui.js')].join('\n');
const html=load('web/template.html').replace('/*BUNDLE*/',()=>scripts.replace(/<\/script/gi,'<\\/script'));
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
fs.writeFileSync(path.join(root,'dist','CauliGlyph.html'),html);
