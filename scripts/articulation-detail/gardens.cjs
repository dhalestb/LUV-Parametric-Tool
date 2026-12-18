const {bounds,keepPaths,r3,read,previous,axes,xy,boundary}=require('./project.cjs');
const {stroke}=require('../articulation-campus/layout.cjs');
const {stations,polygonBox}=require('../articulation-source/plan.cjs');
const {kit}=require('./kit.cjs');
function plant(ctx,items){
  const {f,m,q,t,name,reservations}=ctx;
  const fields=read(previous,name).surfaces.filter(s=>s.category==='open performance terrace');
  const data={terraces:[],views:[],beds:[],shade:[],ramps:[]};
  const emit=(id,label,material,p,y,h)=>{
    if(p.area()<.01||h<.001)return;
    items.push({space:id,id:id+' / '+label,role:'reconstructed',material,mesh:f.mesh(f.prism(p,y,h))});
  };
  const reject=fn=>{for(let i=items.length-1;i>=0;i--)if(fn(items[i]))items.splice(i,1);};
  const deck=m.gardens[0];
  const lowWalk=keepPaths(f,reservations.filter(p=>!p.name.includes('upper garden promenade')),m.datum,10,5.35);
  const highWalk=keepPaths(f,reservations,deck.level,8,5.35);
  const climbers=f.join(t.terraces.map(v=>stroke(f,[v.tiers[3].walk],5.65)));
  const noPlant=f.join([lowWalk,climbers]);
  function garden(id,plan,y,walk,depth,upper){
    const inset=f.inset(plan,-.32);
    let n=0;
    const components=inset.decompose().map(f.own).sort((a,b)=>b.area()-a.area());
    for(const soil of components){
      if(soil.area()<9)continue;
      const rows=stations(f.contours(soil),1.15).flat().sort((a,b)=>b.w-a.w);
      const centers=[];
      for(const row of rows){
        for(const u of [.5,.2,.8]){
          const pt=row.point(u);
          if(centers.some(p=>Math.hypot(p[0]-pt[0],p[1]-pt[1])<3.7))continue;
          if(f.clip(walk,f.rings([[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>[pt[0]+x,pt[1]+z])])).area()>.01)continue;
          centers.push(pt);if(centers.length>soil.area()/18)break;
        }
        if(centers.length>soil.area()/18)break;
      }
      data.beds.push({id,area:r3(soil.area()),depth,centers:centers.length,rings:f.contours(soil)});
      for(const [i,pt] of centers.entries()){
        const {post,place}=kit(items,id,pt,0,y,'coastal planting '+n++);
        const tall=soil.area()>47&&i%5===0, h=tall?4.8:.38,rad=tall?2.72:1.44;
        post('stem','timber',0,0,-.12,tall?.18:.077,h+.14);
        const verts=[],indices=[];
        for(let j=0;j<11;j++){
          const a=j*2.4+i*.58,dx=Math.cos(a),dz=Math.sin(a),start=verts.length/3;
          for(let k=0;k<=6;k++){
            const u=k/6,w=.012+.34*Math.sin(u*Math.PI),len=u*rad*(1-.11*(j%3));
            for(const b of [-1,0,1]){
              verts.push(pt[0]+dx*len-dz*w*b,y+h+rad*(u*(1.3+j%3*.26)-u*u)+.09*Math.abs(b),pt[1]+dz*len+dx*w*b);
              const v=verts.length/3-1;
              if(k&&b>-1)indices.push(v-4,v-3,v,v-4,v,v-1);
            }
          }
        }
        place('folded palm leaves','frond',{positions:verts,indices});
      }
    }
  }
  function belvedere(id,area,y,mask){
    const rows=stations(f.contours(area),1.6).flat().sort((a,b)=>b.w-a.w);
    for(const [w,d] of [[11,6.4],[7.4,4.6],[5.6,3.5]]){
      for(const row of rows)for(const u of [.5,.22,.78]){
        if(row.w<d)continue;
        const x=row.point(u), p=polygonBox(f,row.ax,row.u,row.lo+u*row.w,w,d);
        if(f.cut(p,area).area()>.004||f.clip(mask,p).area()>.005)continue;
        const {box,post,rod}=kit(items,id,x,row.angle,y,'shaded overlook');
        for(const i of [-1,1])for(const j of [-1,1]){
          const a=i*(w/2-.28),b=j*(d/2-.28);
          post('anchor shoe','steel',a,b,0,.176,.24);
          post('column','graphite',a,b,.22,.099,7.6);
          rod('brace','steel',[a,b,6.52],[a-i,b,7.78],.053);
        }
        for(const i of [-1,1])box('edge beam','teak',0,i*(d/2-.28),7.78,w,.19,.24);
        for(let a=-w/2+.15;a<w/2;a+=.48)box('shade fin','teak',a,0,8.02,.29,d,.21,.055);
        box('woven sun screen','sand',0,0,7.96,w-.4,d-.62,.043);
        for(const i of [-1,1])box('bench bracket','graphite',i*(w/2-1.12),d/2-1.13,0,.19,1.34,1.34);
        for(let j=0;j<5;j++)box('slat','teak',0,d/2-1.78+j*.32,1.32,w-1.72,.28,.15,.048);
        if(d>=4.6){post('table pedestal','graphite',0,-.55,0,.14,2.27);post('cafe top','limestone',0,-.55,2.26,1.08,.15);}
        data.shade.push({id,center:x,area:r3(p.area()),level:y,plan:f.contours(p)});return p;
      }
    }
    return f.join([]);
  }
  reject(e=>e.space==='G01'||(/-T[1-4]$/.test(e.space)&&/canopy|shrubs/.test(e.id)));
  for(const field of t.terraces){
    const top=field.tiers[3],id=top.id,level=top.level;
    const historic=fields.filter(s=>s.source.startsWith(field.field+'/'));
    const pieces=items.filter(e=>e.space===id&&/continuous promenade/.test(e.id));
    const terminal=pieces.filter(e=>bounds(e.mesh).hi[1]<level-.02);
    const foot=e=>f.project(f.solid(e.mesh));
    const ends=f.join(terminal.map(foot));
    const path=stroke(f,[top.walk],5);
    const all=f.join(historic.map(s=>f.rings(s.rings)));
    const beds=f.join(field.tiers.flatMap(v=>v.beds.map(b=>f.rings(b.rings))));
    const edge=f.join(field.tiers.flatMap(v=>v.seats.map(a=>f.rings(a))));
    const more=f.cut(f.clip(f.inset(path,3.25),all),f.join([f.inset(beds,.2),edge,lowWalk,f.inset(ends,.18)]));
    // One exposed topping follows the crown bank, the old fragmented lane and the
    // widened shoulders. Each seat supplies its own bearing height below the topping.
    const core=f.join(pieces.filter(e=>!terminal.includes(e)).map(foot));
    const old=items.filter(e=>e.space===id&&/waterproof structural topping/.test(e.id));
    const newTop=f.cut(f.join([core,...old.map(foot),more]),ends);
    reject(e=>e.space===id&&/continuous promenade|promenade guard|guard post|bearing infill|waterproof structural topping|pedestrian paving/.test(e.id));
    let done=f.join([]);
    for(const bank of historic.slice().sort((a,b)=>b.level-a.level)){
      const bearing=f.cut(f.clip(newTop,f.rings(bank.rings)),done);
      emit(id,'bank infill '+bank.source,'wall',bearing,bank.level-.012,level-.84-bank.level+.012);
      done=f.join([done,bearing]);
    }
    emit(id,'continuous crown terrace','limestone',newTop,level-.86,.86);
    if(terminal.length){
      const flights=f.union(terminal.map(e=>f.solid(e.mesh)));
      items.push({space:id,role:'reconstructed',material:'limestone',id:id+' / integrated terminal steps',mesh:f.mesh(flights)});
    }
    const walk=field.tiers[0],plaza=f.cut(f.rings(walk.rings),f.join([beds,newTop,edge,ends]));
    belvedere(walk.id,plaza,walk.level,noPlant);
    for(const tier of field.tiers){
      const bed=f.join(tier.beds.map(b=>f.rings(b.rings)));
      if(bed.area()>0)garden(tier.id,bed,tier.level-.19,noPlant,.55,false);
    }
    const ramps=require('./grades.cjs').approaches(ctx,items,field,f.join([beds,newTop,edge,ends,noPlant,...data.shade.map(b=>f.rings(b.plan))]));
    data.ramps.push(...ramps);
    const terraceInfo={id,field:field.field,original:historic.map(s=>[s.source,s.level]),levels:field.tiers.map(s=>s.level),
      topArea:r3(newTop.area()),addedShoulders:r3(f.cut(newTop,f.rings(top.rings)).area()),unsupported:r3(f.cut(newTop,done).area()),
      walk:top.walk,rings:f.contours(newTop),terminalUnits:terminal.length};
    data.terraces.push(terraceInfo);
  }
  const surface=f.rings(t.gallery.deck);
  const clipped=f.cut(f.inset(surface,-.83),f.join([highWalk,...t.gallery.scopes.map(s=>f.inset(f.rings(s.inside),2.1))]));
  const free=f.cut(clipped,f.join(deck.beds.map(b=>f.rings(b.rings))));
  const shade=belvedere(deck.id,free,deck.level,highWalk);
  const reserve=f.inset(shade,2);
  const base=f.join(deck.beds.map(b=>f.rings(b.rings)));
  const bed=f.cut(f.clip(clipped,f.inset(f.inset(base,3.2),-1.88)),reserve);
  const plan=f.join(bed.decompose().map(f.own).filter(c=>c.area()>16));
  const soil=f.inset(plan,-.3),y=deck.level;
  emit(deck.id,'waterproofing and root barrier','membrane',plan,y+.01,.09);
  emit(deck.id,'drainage aggregate','clay',soil,y+.1,.23);
  emit(deck.id,'protected planting substrate','soil',soil,y+.33,1.18);
  emit(deck.id,'precast retaining edge','limestone',f.cut(plan,soil),y+.1,1.62);
  emit(deck.id,'teak seat cap','teak',f.cut(plan,soil),y+1.72,.105);
  garden(deck.id,soil,y+1.5,highWalk,1.18,true);
  data.deck={area:t.gallery.deckFt2,beds:r3(plan.area()),largest:r3(Math.max(0,...plan.decompose().map(f.own).map(a=>a.area())))};
  data.views=q.gardens.map(g=>({id:g.id,title:g.title,level:g.level,camera:g.camera}));
  console.log('Terraces',data.terraces.map(t=>[t.addedShoulders,t.unsupported]),data.deck,'shade',data.shade.map(a=>a.id));
  return data;
}
module.exports={plant};
