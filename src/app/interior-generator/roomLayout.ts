import type { CrossSection, Vec2 } from "manifold-3d";

export type Rect = { x0:number; y0:number; x1:number; y1:number };
type Interval = [number,number];

function spans(rings: Vec2[][], y:number):Interval[] {
  const xs:number[]=[];
  for(const ring of rings) for(let i=0;i<ring.length;i++) {
    const a=ring[i], b=ring[(i+1)%ring.length];
    if((a[1]>y)!==(b[1]>y)) xs.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));
  }
  xs.sort((a,b)=>a-b);
  return xs.flatMap((x,i)=>i%2?[]:[[x,xs[i+1]] as Interval]);
}
function overlap(a:Interval[],b:Interval[]):Interval[] {
  const result:Interval[]=[];
  let i=0,j=0;
  while(i<a.length&&j<b.length){
    const lo=Math.max(a[i][0],b[j][0]),hi=Math.min(a[i][1],b[j][1]);
    if(hi>lo)result.push([lo,hi]);
    if(a[i][1]<b[j][1])i++;else j++;
  }
  return result;
}

// Sweep horizontal strips at polygon events. Each candidate excludes holes
// and stays inside every story's plan cut.
export function fitRectangle(shape: CrossSection, fits: (width: number, depth: number) => boolean): Rect | undefined {
  const bounds=shape.bounds(), rings=shape.toPolygons();
  const ys=Array.from(new Set(rings.flat().map(p=>p[1]))).sort((a,b)=>a-b);
  const count=48, step=(bounds.max[1]-bounds.min[1])/count;
  let best:Rect|undefined, bestArea=0;
  const bands:Interval[][]=[];
  for(let i=0;i<count;i++){
    const lo=bounds.min[1]+step*i,hi=lo+step;
    const events=[lo,...ys.filter(y=>y>lo&&y<hi),hi];
    let free:Interval[]=[[bounds.min[0],bounds.max[0]]];
    for(let k=1;k<events.length&&free.length;k++){
      const delta=(events[k]-events[k-1])*1e-8;
      free=overlap(free,spans(rings,events[k-1]+delta));
      free=overlap(free,spans(rings,events[k]-delta));
    }
    bands.push(free);
    for(let first=i;first>=0&&free.length;first--){
      if(first!==i)free=overlap(free,bands[first]);
      for(const [x0,x1] of free) {
        const y0=bounds.min[1]+step*first, w=x1-x0,h=hi-y0;
        if(w*h>bestArea && fits(w,h)){
          best={x0,x1,y0,y1:hi};bestArea=w*h;
        }
      }
    }
  }
  return best;
}

export function fitWing(shape: CrossSection, stairs: boolean): Rect {
  const fits = (length: number, depth: number) => stairs ? length >= 19.5 && depth >= 19 : length >= 10 && depth >= 11;
  const best = fitRectangle(shape, (width, depth) => fits(width, depth) || fits(depth, width));
  if(!best)throw Error(stairs
    ?"The shared floor contours cannot fit a stairwell, a 4 ft hall and a two-door room. Check the OBJ units or use a larger volume."
    :"The footprint cannot fit a four-wall room with two doors and a 4 ft clear hallway. Check the OBJ units.");
  return best;
}

export const hall=4, partition=4/12, door=3;
export type Room={u0:number;u1:number;v0:number;v1:number;shaft:boolean};
export function arrange(length:number, depth:number, stairs:boolean, preferredDepth:number) {
  // All dimensions are measured from finished wall faces. The first and
  // last room touch the end walls unless there is space for a return hall.
  const innerLength=length-2,innerDepth=depth-2;
  const ring=innerLength>= (stairs?29:19) && innerDepth>= (stairs?22:17);
  const endHall=ring?hall:0;
  const start=1+endHall, end=length-1-endHall;
  const minRowDepth=stairs?12:6;
  const rows=Math.max(1,Math.floor((innerDepth-(ring?hall:0))/(Math.max(minRowDepth,preferredDepth)+hall)));
  const depthPerRow=(innerDepth-hall*(rows+(ring?1:0)))/rows;
  // Multiple rows need a connecting end passage.
  const nRows=ring?rows:1;
  const rowDepth=ring?depthPerRow:innerDepth-hall;
  const bays=[start];
  while(end-bays[bays.length-1]>=17.5) bays.push(bays[bays.length-1]+10);
  bays.push(end);
  const rooms:Room[]=[];
  for(let row=0;row<nRows;row++){
    const v0=1+hall+row*(rowDepth+hall),v1=v0+rowDepth;
    for(let i=1;i<bays.length;i++){
      rooms.push({u0:bays[i-1],u1:bays[i],v0,v1,shaft:stairs&&row===0&&i===1});
    }
  }
  return {rooms,bays,ring,nRows,rowDepth};
}
