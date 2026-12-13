const {out,read,meshes,save,bounds,surveyMesh,xy,r3,prior}=require('./project.cjs');
const {sheet,perspective}=require('../articulation-interiors/views.cjs');
const fs=require('node:fs'),path=require('node:path');
const name=process.argv[2],m=read(out,name),q=read(out,name+'-measure'),items=meshes(out,m.file);
const scene=surveyMesh(items),files=[];
function render(id,label,camera,w=620){
  if(!camera)return;
  const file=id+'.png';
  if(!fs.existsSync(path.join(out,file))||process.argv.includes('--refresh'))perspective(scene,camera,file,w,false,out);
  files.push({building:name,file,caption:label,camera});
  console.log(file);
}
const checks=read(out,'Site-checks');q.checks=checks.bands.filter(b=>b.name===name);
if(name==='Northern'){
  const {oldStart,hit}=q.access.entrance;
  render('Northern-entry','Uncut Northern arrival',{eye:oldStart,at:[hit[0],hit[1]+2.9,hit[2]]},880);
}
const viewpoints=[];
for(const r of q.gardens){
  const top=r.id.endsWith('T4'),deck=r.id==='G01';
  const candidate=q.routes.filter(a=>top?a.name.includes('upper garden')&&a.name.split('/')[1]===r.id.split('-')[1]:deck&&a.name.includes('landscaped gallery')).sort((a,b)=>b.length-a.length)[0];
  if(candidate){
    const p=candidate.points,eye=p[Math.floor(p.length*.2)],end=p[Math.floor(p.length*.82)];
    r.camera={eye,at:[end[0],eye[1]-Math.hypot(end[0]-eye[0],end[2]-eye[2])*.085,end[2]]};
    viewpoints.push(r);
  }else if(r.camera){
    const {eye:e}=r.camera,check=scene.floor(e[0],e[2],e[1]-5.2);
    if(check.foot==null||check.height<6.7||[0,1,2,3].some(i=>scene.view(e,[Math.cos(i*1.57),0,Math.sin(i*1.57)],.74)))delete r.camera;
  }
}
save(name+'-measure',q);
for(const r of viewpoints)render(name+'-'+r.id,r.id+' · '+r.title,r.camera,720);
for(const r of q.regions.sort((a,b)=>b.bays-a.bays)){
  if(!r.camera)continue;
  for(const [suffix,axis] of [['plan',1],['section',2]]){
    const file=r.id+'-'+suffix+'.svg';
    sheet(items,r,axis,file,out);
    files.push({building:name,file,caption:r.id+' · '+r.title+' · '+suffix});
  }
  render(r.id,r.id+' · '+r.title,r.camera,r.bays>=2?680:540);
}
save(name+'-views',files);
