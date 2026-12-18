import init from 'manifold-3d';
import p from '../../articulation-31/base.cjs';
const m=await init();m.setup();const C=m.CrossSection;
const dir='public/architectural-articulation/production-3.2/v1/b1';
const data=p.read(dir,'Floors'),result={};
for(const id of ['S015','N072','N008']){
 const q=p.read(p.out,id).study,frame=new C([q.outline],'EvenOdd'),field=C.union(q.field.map(a=>new C([a],'EvenOdd')));
 result[id]=Object.fromEntries(['A','B'].map(k=>{
  let cells=0,area=0,net=0;
  for(const f of data.filter(f=>f.name[0]===id[0]&&q.levels.includes(f.level))){
   const boxes=C.union(f.options[k].pods.map(v=>new C([v.ring],'EvenOdd')));
   const inside=frame.intersect(boxes);
   area+=inside.area();cells+=boxes.intersect(field).area();net+=inside.intersect(new C(f.program,'EvenOdd')).area()
  }
  return [k,{cells,area,net}];
 }))
}
p.fs.writeFileSync(dir+'/Study-impact.json',JSON.stringify(result))
console.log(result)
