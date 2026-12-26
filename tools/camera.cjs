// Build a portable camera test with all three full-size controls embedded.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const glyph=require('..'),png=require('../png.cjs'),{payloads}=require('./capture.cjs');
const root=path.resolve(__dirname,'..');
const load=name=>fs.readFileSync(path.join(root,name),'utf8');
const targets=[1,2,3].map(depth=>{
  const bytes=payloads(depth).full;
  const hash=createHash('sha256').update(bytes).digest();
  const pixels=glyph.raster(glyph.optical(bytes,depth,0,hash));
  return {depth,size:bytes.length,sha256:hash.toString('hex'),
    src:'data:image/png;base64,'+png.encode(pixels).toString('base64')};
});
const bundle=[load('cauliglyph.js'),'const targets='+JSON.stringify(targets)+';',load('web/camera.js')].join('\n');
const html=load('web/camera.html').replace('/*BUNDLE*/',()=>bundle.replace(/<\/script/gi,'<\\/script'));
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
fs.writeFileSync(path.join(root,'dist','CauliGlyph-Camera-Test.html'),html);
