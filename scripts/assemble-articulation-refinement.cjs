const fs=require('node:fs'),path=require('node:path');
const {base,unzip,digest}=require('./articulation-refinement-solids.cjs');
const dirs=process.argv.slice(2);if(!dirs.length)throw Error('Supply the study staging directories.');
const target=process.env.ARTICULATION_REFINEMENT_OUT??path.join(base,'production-2a1/v1'),entries=[],files=new Map();
for(const id of ['N001-forum','N072-studio','S001-fabrication','S015-suite','N018-recovery']){
 const dir=dirs.find(d=>fs.existsSync(path.join(d,id+'.entry.json')));if(!dir)throw Error('Missing '+id);
 const e=JSON.parse(fs.readFileSync(path.join(dir,id+'.entry.json'))),src=path.join(dir,e.file),d=unzip(src);
 if(!e.recommended||e.sha256!==digest(fs.readFileSync(src)))throw Error('Unverified variant '+id);
 if(d.forms.some(f=>f.validation.limits||[...f.validation.checks,...f.validation.treads,...f.validation.air].some(p=>!p.pass)))throw Error('Invalid geometry '+id);
 files.set(e.file,src);if(e.baseline.root==='2a1')files.set(e.baseline.file,path.join(dir,e.baseline.file));
 files.set(e.review.file,path.join(dir,e.review.file));entries.push({...e,scope:d.sourceScope});
}
if(fs.existsSync(target))throw Error('Version already exists.');
const parent=path.dirname(target);fs.mkdirSync(parent,{recursive:true});
const temp=fs.mkdtempSync(path.join(parent,'v1-build-'));
for(const [name,src] of files)fs.copyFileSync(src,path.join(temp,name),fs.constants.COPYFILE_EXCL);
fs.writeFileSync(path.join(temp,'index.json'),JSON.stringify({version:1,checkpoint:'99c7fd1192643738547c9d104dd4285af995d62e',entries}));
fs.writeFileSync(path.join(temp,'reviews.json'),JSON.stringify(Object.fromEntries(entries.map(e=>[e.study.id,e.review]))));
require('./articulation-gathering-proposals.cjs').gathering(temp).then(()=>require('./articulation-studio-section.cjs').studioSection(temp)).then(()=>fs.renameSync(temp,target)).catch(e=>{console.error(e);process.exitCode=1;});
