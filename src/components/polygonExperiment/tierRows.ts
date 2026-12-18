import type {CrossSection} from 'manifold-3d';
import type {Point, Ring} from './territories';
import type {FieldPlacement} from './flatDeepPacking';

type Cell = FieldPlacement & {width:number; depth:number};
type Span = [number,number];

// Between consecutive vertex elevations each boundary moves linearly. Take
// the more restrictive endpoint of each edge, then intersect the spans across
// all such slices. A re-entrant corner or interior hole splits a row.
function spans(rings:Ring[], levels:number[], bottom:number, top:number) {
  const cuts=[bottom,...levels.filter(y=>y>bottom && y<top),top];
  let open:Span[]=[[-Infinity,Infinity]];
  for(let i=1;i<cuts.length && open.length;i++){
    const a=cuts[i-1], b=cuts[i], mid=(a+b)/2;
    const edges:Span[]=[];
    for(const ring of rings){
      for(let j=0;j<ring.length;j++){
        const [x,y]=ring[j], [u,v]=ring[(j+1)%ring.length];
        if((y>mid)===(v>mid))continue;
        const slope=(u-x)/(v-y);
        edges.push([x+(a-y)*slope,x+(b-y)*slope]);
      }
    }
    edges.sort((p,q)=>p[0]+p[1]-q[0]-q[1]);
    const next:Span[]=[];
    for(let j=1;j<edges.length;j+=2){
      for(const [left,right] of open){
        const lo=Math.max(left,...edges[j-1]), hi=Math.min(right,...edges[j]);
        if(hi-lo>=20-1e-7)next.push([lo,hi]);
      }
    }
    open=next;
  }
  return open;
}

// One dynamic program per heading. Rows may change depth and bay count
// independently. Folded requires square fields. Cascaded can use longer runs.
export function tierRows(domain:CrossSection,cascade:boolean) {
  const edges=domain.toPolygons().flatMap(r=>r.map(([x,y],i)=>{
    const [u,v]=r[(i+1)%r.length];
    return {length:Math.hypot(u-x,v-y),angle:Math.atan2(v-y,u-x)*180/Math.PI};
  })).sort((a,b)=>b.length-a.length);
  const headings=new Set([0,90]);
  for(const edge of edges.slice(0,8)){
    const angle=(edge.angle+360)%90;
    headings.add(angle);headings.add(angle+90);
  }
  // Compare deeper courses with shallow rows that fit full-length terrace
  // runs. A more compact field can have a larger usable projection.
  const courses=cascade ? [[20,24,25,26],[20,28,30,35,40,50,60]]
    : [[20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,38,40,45,50,60]];
  const trials=[];
  for(const depths of courses)for(const angle of headings){
    const local=domain.rotate(-angle);
    const rings=local.toPolygons(), {min,max}=local.bounds();
    local.delete();
    const levels=[...new Set(rings.flat().map(p=>p[1]))].sort((a,b)=>a-b);
    const radians=angle*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
    const span=max[1]-min[1], step=Math.max(.5,Math.ceil(span/500)/2);
    const rows=[{area:0,cells:[] as Cell[]}];
    for(let i=1;i<=Math.floor((span+1e-7)/step);i++){
      let best=rows[i-1];
      const top=min[1]+i*step;
      for(const depth of depths){
        const previous=rows[i-Math.ceil(depth/step)];
        if(!previous)continue;
        const row:Cell[]=[];
        let area=previous.area;
        for(const [lo,hi] of spans(rings,levels,top-depth,top)){
          const available=hi-lo;
          // Reserve whole bays. The native solver gets dimensions before
          // generating any letters, slabs or walls.
          const count=cascade?Math.ceil(available/100):Math.floor((available+1e-7)/depth);
          const width=cascade?Math.floor((available+1e-7)/count):depth;
          if(width<20)continue;
          const add=(x:number,w:number,d:number)=>{
            const y=top-depth/2;
            row.push({center:[x*c-y*s,x*s+y*c] as Point,angle,width:w,depth:d});
            area+=w*d;
          };
          const tail=cascade?0:Math.floor(available-count*width+1e-7);
          const start=(lo+hi-count*width-(tail>=20?tail:0))/2;
          for(let n=0;n<count;n++)add(start+(n+.5)*width,width,depth);
          if(tail>=20)add(start+count*width+tail/2,tail,tail);
        }
        if(area>best.area || (area===best.area && previous.cells.length+row.length<best.cells.length))
          best={area,cells:[...previous.cells,...row]};
      }
      rows.push(best);
    }
    trials.push(rows[rows.length-1]);
  }
  return trials.sort((a,b)=>b.area-a.area || a.cells.length-b.cells.length);
}
