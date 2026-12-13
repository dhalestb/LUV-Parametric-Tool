const T=require('three');
const {axes}=require('./project.cjs');
// The same closed profiles supply editable Rhino extrusions and triangulated preview solids.
function extrude(loop,y,h){
  const points=loop.map(p=>new T.Vector2(...p)), n=loop.length;
  if(T.ShapeUtils.isClockWise(points))return extrude(loop.slice().reverse(),y,h);
  const positions=[],indices=[];
  for(const dy of [0,h])for(const [x,z] of loop)positions.push(x,y+dy,z);
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(points,[]))indices.push(a,b,c,a+n,c+n,b+n);
  for(let i=0;i<n;i++){const j=(i+1)%n;indices.push(i,i+n,j,j,i+n,j+n);}
  return {positions,indices};
}
function kit(output,space,origin,angle,y,group){
  const ax=axes(...origin,angle);
  const place=(name,material,mesh,native)=>output.push({id:space+' / '+group+' / '+name+' '+output.length,role:'added',material,space,mesh,native});
  function shape(name,material,plan,b,h){
    const loop=plan.map(v=>ax.world(...v));
    place(name,material,extrude(loop,y+b,h),{loop,y:y+b,h});
  }
  function box(name,mat,x,z,b,w,d,h,r=0){
    r=Math.min(r,w*.49,d*.49);
    const loop=[];
    for(const [i,j,k] of [[1,1,0],[-1,1,1],[-1,-1,2],[1,-1,3]]){
      for(let a=0;a<=(r?3:0);a++){
        const u=(k+a/3)*Math.PI/2;
        loop.push([x+i*(w/2-r)+r*Math.cos(u),z+j*(d/2-r)+r*Math.sin(u)]);
      }
    }
    shape(name,mat,loop,b,h);
  }
  function post(name,mat,x,z,b,r,h){
    shape(name,mat,Array.from({length:16},(_,i)=>[x+r*Math.cos(i*Math.PI/8),z+r*Math.sin(i*Math.PI/8)]),b,h);
  }
  // Components with a nonvertical axis remain indexed meshes in the Rhino model.
  function rod(name,mat,start,end,r){
    const xyz=([x,z,b])=>{const [a,c]=ax.world(x,z);return new T.Vector3(a,b+y,c);};
    const a=xyz(start), b=xyz(end), dir=b.clone().sub(a);
    if(dir.length()<.001)return;
    const g=new T.CylinderGeometry(r,r,dir.length(),12).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())).translate(...a.lerp(b,.5).toArray());
    place(name,mat,{positions:Array.from(g.attributes.position.array),indices:Array.from(g.index.array)});g.dispose();
  }
  return {ax,box,shape,post,rod,place};
}
function furniture(arr,r,bay,index){
  const {point,angle,w,d,kind}=bay, {box:B,post:P,rod:R}=kit(arr,r.id,point,angle,r.level+.035,kind+' '+(index+1));
  const accent={biotech:'jade',finance:'indigo',design:'coral',technology:'ice',manufacturing:'coral',shared:'teak'}[r.sector];
  const H=Math.min(9.5,r.clearHeight-.22), half=w/2;
  function chair(x,z,s){
    B('moulded seat',accent,x,z,1.42,1.44,1.41,.23,.23);
    B('lumbar pad',accent,x,z+s*.66,1.75,1.34,.18,1.16,.085);
    for(const j of [-1,1]){
      R('backstay','graphite',[x+.51*j,z+.45*s,1.39],[x+.51*j,z+.66*s,2.64],.051);
      for(const l of [-1,1])R('splayed leg','graphite',[x+j*.61,z+l*.59,0],[x+j*.49,z+l*.46,1.44],.052);
    }
  }
  function table(x,z,l,d,mat='ash',ht=2.48){
    B('radiused work surface',mat,x,z,ht,l,d,.145,.21);
    B('wire trough','graphite',x,z,ht-.24,l-.63,.31,.24,.05);
    for(const j of [-1,1]){
      const a=x+j*(l/2-.39);
      B('trestle foot','steel',a,z,0,.24,d-.31,.095,.04);
      B('upright','graphite',a,z,.09,.19,.37,ht-.08,.04);
      B('head plate','steel',a,z,ht-.11,.24,d-.42,.11,.03);
    }
  }
  function monitor(x,z,h){
    B('stand','steel',x,z,h,.99,.52,.05,.08);
    P('monitor arm','steel',x,z,h,.065,.83);
    B('display frame','graphite',x,z,h+.39,2.06,.14,1.21,.065);
    B('screen','screen',x,z-.075,h+.46,1.94,.022,1.07);
    B('keyboard','graphite',x,z-.79,h,1.29,.48,.05,.05);
  }
  function casework(x,z,l,mat){
    B('recessed plinth','graphite',x,z,0,l-.25,1.04,.27);
    B('storage carcass',mat,x,z,.27,l,1.31,2.44,.05);
    for(let j=0;j<3;j++){
      const a=x+(j-1)*l/3;
      B('inset front','partition',a,z-.67,.32,l/3-.045,.062,2.33);
      B('pull','steel',a,z-.74,2.31,.52,.08,.065);
    }
    B('service surface',mat,x,z,2.71,l+.09,1.42,.13,.055);
  }
  function screen(closed){
    const x=-half+.12, z=d/2-.12;
    B('acoustic spine',closed?'acoustic':'partition',0,z,0,w-.12,.22,closed?H:4.45);
    if(!closed)return;
    // The pocket leaf slides behind the return and leaves a 3.4 ft approach.
    const len=d-3.62;
    for(const s of [-1,1]){
      B('return',accent,x*-s,z-len/2,0,.19,len,H);
      B('jamb','steel',x*-s,z-len,0,.26,.14,H);
      B('jamb','steel',x*-s,-z,0,.26,.14,H);
      B('head track','steel',x*-s,-z+1.7,7.05,.25,3.55,.28);
      B('pocket leaf','ash',s*(half-.3),z-len+1.67,0,.11,3.32,7);
      B('lever','brass',s*(half-.43),z-len+.32,3.31,.17,.46,.07);
    }
  }
  if(kind==='perch'){
    table(0,.27,Math.min(3.5,w-.3),1.3); chair(0,-.99,-1);
    if(r.sector==='biotech'){B('diagnostic console',accent,.7,.29,2.625,1.02,.91,.65,.1);B('control panel','screen',.7,-.18,2.75,.79,.05,.36);}
    if(r.sector==='design')for(let j=-2;j<=2;j++)B('finish samples',j%2?'ash':'coral',j*.55,.37,2.625,.48,.62,.09);
  }else if(kind==='forum'||r.sector==='finance'||r.sector==='shared'){
    if(kind!=='forum'&&d>=10)screen(true);
    table(0,0,w*.57,2.76,'ash');
    for(const j of [-1,1])for(const s of [-1,1])chair(j*w*.165,s*2.32,s);
    if(d>=10){
      B('presentation plane','screen',0,d/2-.3,3.44,4.84,.17,2.82,.07);
      casework(0,d/2-1.02,5.45,'teak');
    }
  }else if(r.sector==='biotech'){
    screen(true);casework(0,d/2-1.02,w-1.36,'resin');
    table(0,-.55,w-.99,2.55,'resin',2.85);
    B('utility raceway','jade',0,.41,3,w-1.45,.24,.36,.08);
    for(const j of [-1,1]){
      P('stool pedestal','steel',j*1.88,-2.44,0,.118,1.85);
      P('foot disc','graphite',j*1.88,-2.44,0,.57,.09);
      P('stool cushion','jade',j*1.88,-2.44,1.85,.59,.18);
    }
    B('instrument shell','partition',1.87,-.55,3,1.68,1.34,.94,.2);
    B('instrument face','screen',1.87,-1.24,3.19,1.32,.08,.49);
    monitor(-1.73,-.34,3);
  }else if(r.sector==='manufacturing'){
    table(0,0,w-.94,3.44,'graphite',2.92);
    for(const j of [-1,1])for(const s of [-1,1])P('fixture socket','steel',j*2.89,s*1.15,3.06,.13,.06);
    P('test jig base','steel',-1,0,3.06,.72,.38);
    const nodes=[[-1,0,3.38],[-1,0,4.52],[.41,.1,5.91],[1.92,0,4.57],[1.92,0,3.98]];
    nodes.forEach((a,i)=>{if(i)R('robotics display arm',accent,nodes[i-1],a,.19);R('articulation','steel',[a[0],-.34,a[2]],[a[0],.34,a[2]],.24);});
    B('tool rack','graphite',0,d/2-.4,0,w-.72,.64,4.22,.13);
    for(let j=-3;j<=3;j++)B('tool tray',j%2?'steel':accent,j*1.18,d/2-.78,3.11,1.08,.48,.54,.04);
  }else if(r.sector==='technology'){
    table(0,0,w-.47,3.34,'ash');for(const j of [-1,1]){monitor(j*1.96,.37,2.625);chair(j*1.96,-2.38,-1);}
    B('video rail','indigo',0,d/2-.29,0,w-.76,.31,3.88,.08);
    B('conference monitor','screen',0,d/2-.31,3.7,4.52,.18,2.12,.09);
    P('room sensor','steel',0,d/2-.31,5.82,.09,.15);
  }else{
    screen(false);table(0,-.25,w-.87,2.95);
    for(const j of [-1,1])chair(j*1.88,-2.25,-1);
    for(let j=-3;j<=3;j++)B('sample panel',['teak','brass','ash','coral','ice','limestone','jade'][j+3],j*1.09,d/2-.34,1.13,.91,.19,2.86,.065);
    for(let j=0;j<4;j++)B('massing study','partition',j*.74-1.2,.1,2.625,.55,.89,.4+.21*j,.045);
  }
  // Suspended task lighting with a channel, lens and cable drops.
  const len=Math.min(6,w*.7);
  B('light channel','graphite',0,0,H-.29,len,.34,.16,.06);
  B('diffuser','light',0,0,H-.35,len-.13,.28,.075,.04);
  for(const x of [-len*.41,len*.41])P('hanger','steel',x,0,H-.14,.024,Math.min(r.clearHeight,r.cap??Infinity)-H+.11);
}
module.exports={kit,furniture,extrude};
