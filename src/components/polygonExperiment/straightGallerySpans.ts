import {signedArea,type Point,type Ring} from './territories';

const tolerance=1e-6;
const joint=.05; // Clear distance between independent gallery bays, in feet.
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1];
const delta=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1]];
const at=(p:Point,t:Point,d:number):Point=>[p[0]+t[0]*d,p[1]+t[1]*d];

export type GallerySpan={
  index:number; anchor:Point; tangent:Point; inward:Point; width:number;
  fullLength:number; length:number; stoppedBy?:number; frontage?:number; station?:number;
};
export function spanOutline(span:GallerySpan):Ring{
  const left=at(span.anchor,span.tangent,-span.width/2),right=at(left,span.tangent,span.width);
  return [left,right,at(right,span.inward,span.length),at(left,span.inward,span.length)];
}

// Distance to the first exit anywhere across the physical width. Outer rings
// are CCW and holes CW, so an exit edge always runs backwards across the bay.
function exitDistance(rings:Ring[],anchor:Point,tangent:Point,inward:Point,width:number){
  let limit=Infinity;
  for(const ring of rings)for(let i=0;i<ring.length;i++){
    const a=delta(ring[i],anchor),b=delta(ring[(i+1)%ring.length],anchor);
    const x=dot(a,tangent),dx=dot(b,tangent)-x;
    if(dx>=-tolerance)continue;
    const from=Math.max(0,(width/2-x)/dx),to=Math.min(1,(-width/2-x)/dx);
    if((to-from)*-dx<=tolerance)continue;
    const y=dot(a,inward),dy=dot(b,inward)-y;
    const low=Math.min(y+dy*from,y+dy*to),high=Math.max(y+dy*from,y+dy*to);
    if(high>tolerance)limit=Math.min(limit,Math.max(0,low));
  }
  return Number.isFinite(limit)?limit:0;
}

// Clip an already-accepted rectangle to the incoming bay's width. Looking
// only at the two centerlines misses collisions between their outside faces.
export function stopDistance(span:GallerySpan,blocker:GallerySpan){
  let loop=spanOutline(blocker).map((p):Point=>{
    const offset=delta(p,span.anchor);
    return [dot(offset,span.tangent),dot(offset,span.inward)];
  });
  for(const sign of [-1,1]){
    const clipped:Ring=[];
    for(let i=0;i<loop.length;i++){
      const a=loop[i],b=loop[(i+1)%loop.length];
      const da=span.width/2+joint-sign*a[0],db=span.width/2+joint-sign*b[0];
      if(da>=0)clipped.push(a);
      if((da>=0)!==(db>=0)){
        const t=da/(da-db);
        clipped.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
      }
    }
    loop=clipped;
  }
  if(!loop.length||Math.max(...loop.map(p=>p[1]))<=-joint)return Infinity;
  return Math.max(0,Math.min(...loop.map(p=>p[1]))-joint);
}

export function resolveGalleryCrossings(candidates:GallerySpan[],allowSameSide=false){
  // Parallel frontages on a rectangular island can produce identical
  // opposing chords. Neither has priority by length; meet at midspan
  // with the same clearance used for unequal crossing runs.
  const runs=candidates.map(s=>({...s}));
  for(let i=0;i<runs.length;i++)for(let j=i+1;j<runs.length;j++){
    const a=runs[i],b=runs[j],offset=delta(b.anchor,a.anchor);
    if(Math.abs(a.fullLength-b.fullLength)>tolerance||dot(a.inward,b.inward)>-1+tolerance||
      Math.abs(dot(offset,a.tangent))>=(a.width+b.width)/2+joint)continue;
    const distance=dot(offset,a.inward),half=(distance-joint)/2;
    if(distance<=joint||Math.abs(distance-a.fullLength)>tolerance)continue;
    if(a.length>half){a.length=half;a.stoppedBy=b.index;}
    if(b.length>half){b.length=half;b.stoppedBy=a.index;}
  }
  const accepted:GallerySpan[]=[];
  for(const candidate of runs.sort((a,b)=>a.fullLength-b.fullLength||a.index-b.index)){
    const span={...candidate};
    for(const blocker of accepted){
      if(allowSameSide&&span.frontage===blocker.frontage)continue;
      const distance=stopDistance(span,blocker);
      if(distance<span.length){span.length=distance;span.stoppedBy=blocker.index;}
    }
    if(span.length>tolerance)accepted.push(span);
  }
  return accepted.sort((a,b)=>a.index-b.index);
}

// Unroll the two selected exterior frontages in feet. The pitch includes
// one complete source pair and its U-to-next-L clearance. Any remainder
// goes at the ends of the row, never between its letters.
export function packGalleryFrontages(rings:Ring[],pitch:number){
  const results:GallerySpan[]=[];
  const islands=rings.filter(r=>signedArea(r)>0).sort((a,b)=>signedArea(b)-signedArea(a));
  for(const [island,ring] of islands.entries()){
    const edges=frontage(ring);
    const sides=[sideFrontage(edges,-1,pitch),sideFrontage(edges,1,pitch)];
    const rows=sides.map((side,sideIndex)=>{
      const length=side.reduce((n,e)=>n+e.length,0),count=Math.floor((length+tolerance)/pitch);
      return [.5,0,1,.25,.75].map(phase=>{
        const row:GallerySpan[]=[];
        let edgeIndex=0,start=0;
        for(let i=0;i<count;i++){
          const station=phase*(length-count*pitch)+(i+.5)*pitch;
          while(edgeIndex+1<side.length&&start+side[edgeIndex].length<station)start+=side[edgeIndex++].length;
          const edge=side[edgeIndex],tangent=edge.tangent,inward:Point=[-tangent[1],tangent[0]];
          const anchor=at(edge.p,tangent,station-start),fullLength=exitDistance(rings,anchor,tangent,inward,pitch);
          if(fullLength>=pitch/2)row.push({index:0,anchor,tangent,inward,width:pitch,length:fullLength,fullLength,
            frontage:2*island+sideIndex,station});
        }
        return row;
      });
    });
    let best:GallerySpan[]=[],bestLength=0;
    for(const left of rows[0])for(const right of rows[1]){
      const all=[...left,...right].map((s,i)=>({...s,index:results.length+i}));
      const spans=resolveGalleryCrossings(all,true).filter(s=>s.length>=pitch/2);
      const length=spans.reduce((n,s)=>n+s.length,0);
      if(spans.length>best.length||spans.length===best.length&&length>bestLength){
        best=spans;bestLength=length;
      }
    }
    const indices=new Map(best.map((s,i)=>[s.index,results.length+i]));
    results.push(...best.map(s=>({...s,index:indices.get(s.index)!,stoppedBy:indices.get(s.stoppedBy??-1)})));
  }
  return results;
}

function frontage(ring:Ring){
  return ring.map((p,i)=>{
    const next=ring[(i+1)%ring.length],v=delta(next,p),length=Math.hypot(...v);
    const tangent:Point=[v[0]/length,v[1]/length];
    const back=delta(ring[(i+ring.length-1)%ring.length],p);
    const cross=tangent[0]*back[1]-tangent[1]*back[0];
    const angle=(Math.atan2(cross,dot(tangent,back))+2*Math.PI)%(2*Math.PI);
    return {p,length,tangent,angle};
  });
}

// Only original exterior edges can start a new row. Clip the pocket's
// perimeter to those edges, then separate the two banks at pointed tips.
export function galleryPocketSpans(rings:Ring[],pocket:Ring[],pitch:number,front:number,index:number){
  const outside=rings.filter(r=>signedArea(r)>0).flatMap(frontage);
  const chains:ReturnType<typeof frontage>[]=[],epsilon=1e-5;
  for(const loop of pocket.filter(r=>signedArea(r)>0)){
    const segments=frontage(loop);
    const isExterior=segments.map(e=>{
      // A clipped edge may span several collinear boundary segments.
      // Count their shared length, excluding interior cuts and hole rims.
      let shared=0;
      for(const b of outside){
        if(dot(e.tangent,b.tangent)<1-epsilon)continue;
        const v=delta(e.p,b.p),along=dot(v,b.tangent);
        if(Math.abs(v[0]*b.tangent[1]-v[1]*b.tangent[0])>epsilon)continue;
        shared+=Math.max(0,Math.min(b.length,along+e.length)-Math.max(0,along));
      }
      return shared>=e.length-epsilon;
    });
    const breaks=segments.map((e,i)=>!isExterior[i]||!isExterior[(i+segments.length-1)%segments.length]||
      dot(segments[(i+segments.length-1)%segments.length].tangent,e.tangent)<=0);
    const first=Math.max(0,breaks.indexOf(true));
    let chain:typeof segments=[];
    for(let k=0;k<segments.length;k++){
      const i=(first+k)%segments.length;
      if(breaks[i]&&chain.length){chains.push(chain);chain=[];}
      if(isExterior[i])chain.push(segments[i]);
    }
    if(chain.length)chains.push(chain);
  }
  // The longest bank is the starting frontage. The far bank receives the
  // ends of those same letters, including where the territory tapers.
  const lengthOf=(edges:ReturnType<typeof frontage>)=>edges.reduce((sum,e)=>sum+e.length,0);
  const chain=chains.sort((a,b)=>lengthOf(b)-lengthOf(a))[0];
  if(!chain)return [];
  const length=lengthOf(chain),count=Math.floor((length+epsilon)/pitch);
  const spans:GallerySpan[]=[];
  let edgeIndex=0,start=0;
  for(let i=0;i<count;i++){
    const station=(length-count*pitch)/2+(i+.5)*pitch;
    while(edgeIndex+1<chain.length&&start+chain[edgeIndex].length<station)start+=chain[edgeIndex++].length;
    const e=chain[edgeIndex],t=e.tangent,inward:Point=[-t[1],t[0]],anchor=at(e.p,t,station-start);
    const fullLength=exitDistance(rings,anchor,t,inward,pitch);
    // Reach the far edge of the empty pocket plus half a bay. This lets
    // the adjoining rows meet in plan when their elevations clear in 3D.
    const depth=exitDistance(pocket,anchor,t,inward,epsilon);
    const reach=Math.min(fullLength,depth+pitch/2);
    if(depth>epsilon&&reach>=pitch/2)spans.push({index:index+i,frontage:front,station,anchor,tangent:t,inward,
      width:pitch,fullLength,length:reach});
  }
  return spans;
}

type Edges=ReturnType<typeof frontage>;
// Follow the two outside flanks visible in site plan. Start at an extreme
// of the island, so a re-entrant notch cannot masquerade as its outer side.
// A short bevel may join two side edges, but a long end or a reversal ends
// the frontage. The original segments still determine each letter's turn.
function sideFrontage(edges:Edges,sign:number,width:number){
  const n=edges.length,wrap=(i:number)=>(i+n)%n;
  const normal=(i:number)=>sign*edges[i].tangent[1];
  const tip=edges.reduce((best,e,i)=>sign*(e.p[0]-edges[best].p[0])>tolerance?i:best,0);
  let start=normal(tip)>normal(wrap(tip-1))?tip:wrap(tip-1);
  if(normal(start)<.5){
    // A very acute tip can face across the site on both incident edges.
    // Use the nearest side-facing edge in that case.
    const eligible=edges.map((e,i)=>({i,x:e.p[0]+e.tangent[0]*e.length/2})).filter(e=>normal(e.i)>=.5);
    if(eligible.length)start=eligible.reduce((a,b)=>sign*(b.x-a.x)>0?b:a).i;
  }
  const chain=[start];
  for(const step of [-1,1]){
    let cursor=start,pending:number[]=[],bevel=0;
    for(let k=1;k<n;k++){
      cursor=wrap(cursor+step);
      if(chain.includes(cursor)||normal(cursor)<=0)break;
      pending.push(cursor);
      if(normal(cursor)<.5){
        bevel+=edges[cursor].length;
        if(bevel>width*1.5)break;
      }else{
        if(step<0)chain.unshift(...pending.reverse());else chain.push(...pending);
        pending=[];bevel=0;
      }
    }
  }
  return chain.map(i=>edges[i]);
}

function boundaryStation(edges:Edges,distance:number,width:number){
  let i=0;
  while(i<edges.length-1&&distance>edges[i].length){distance-=edges[i++].length;}
  const next=Math.min(i+1,edges.length-1),previous=Math.max(0,i-1);
  const nearStart=distance<=width/2,nearEnd=edges[i].length-distance<=width/2;
  if(nearStart||nearEnd){
    // At a joint either side can carry the flat end. Prefer the incident
    // side leading to an obtuse interior corner, then the longer usable side.
    const start=nearStart&&(!nearEnd||distance<edges[i].length-distance);
    const before=start?previous:i,after=start?i:next;
    const obtuse=(angle:number)=>angle>Math.PI/2+tolerance&&angle<Math.PI-tolerance;
    const left=Number(obtuse(edges[before].angle)),right=Number(obtuse(edges[after+1]?.angle??0));
    i=left===right?(edges[before].length>=edges[after].length?before:after):(left>right?before:after);
    const inset=Math.min(width/2,edges[i].length/2);
    distance=before===after?(start?inset:edges[i].length-inset):i===before?edges[i].length-inset:inset;
  }
  const {p,tangent}=edges[i];
  return {anchor:at(p,tangent,distance),tangent,inward:[-tangent[1],tangent[0]] as Point};
}

export function layoutGallerySpans(rings:Ring[],widths:number[],distributed:boolean){
  const outlines=rings.filter(r=>signedArea(r)>0).sort((a,b)=>signedArea(b)-signedArea(a));
  // Apportion runs by area across connected islands, giving each a bay when
  // the letter budget allows it. A hole can stop a span but cannot start one.
  const counts=outlines.map((_,i)=>Number(i<widths.length));
  for(let n=counts.reduce((sum,c)=>sum+c,0);n<widths.length;n++){
    let best=0;
    for(let i=1;i<counts.length;i++)if(signedArea(outlines[i])/(counts[i]+1)>signedArea(outlines[best])/(counts[best]+1))best=i;
    counts[best]++;
  }
  const result:GallerySpan[]=[];
  let offset=0;
  for(const [island,ring] of outlines.entries()){
    const count=counts[island];
    if(!count)continue;
    const first=ring.reduce((lo,p,i)=>p[0]<ring[lo][0]||p[0]===ring[lo][0]&&p[1]<ring[lo][1]?i:lo,0);
    const edges=frontage([...ring.slice(first),...ring.slice(0,first)]);
    const maxWidth=Math.max(...widths.slice(offset,offset+count));
    const sides=[sideFrontage(edges,-1,maxWidth),sideFrontage(edges,1,maxWidth)];
    const lengths=sides.map(side=>side.reduce((sum,e)=>sum+e.length,0));
    const leftCount=count===1?Number(lengths[0]>=lengths[1]):
      Math.max(1,Math.min(count-1,Math.round(count*lengths[0]/(lengths[0]+lengths[1]))));
    const stations=Array.from({length:count},(_,i)=>{
      const side=i<leftCount?0:1;
      return {side,position:side?i-leftCount:i,count:side?count-leftCount:leftCount};
    });
    let best:GallerySpan[]=[],bestScore=-Infinity,bestFrontages=false;
    // Slide each row independently on its own frontage. In particular, a
    // head-on conflict on one side must not move the other row in lockstep.
    const phases=[.5,.2,.8,.35,.65,.08,.92];
    for(const spread of (distributed?[1]:[1,.8]))for(const left of phases)for(const right of phases){
      const raw=Array.from({length:count},(_,i)=>{
        const index=offset+i,width=widths[index];
        const station=stations[i],s=station.side;
        const fraction=(station.position+(s?right:left))/station.count;
        const frame=boundaryStation(sides[s],lengths[s]*(.5+(fraction-.5)*spread),width);
        const fullLength=exitDistance(rings,frame.anchor,frame.tangent,frame.inward,width);
        return {...frame,index,width,fullLength,length:fullLength};
      });
      const spans=resolveGalleryCrossings(raw);
      let score=spans.reduce((sum,s)=>sum+Math.log1p(s.length)*s.width,0);
      // Prefer a usable fan over a longer row on one straight edge. Measure
      // divergence at the common built depth, after crossing stops are set.
      for(let i=1;i<spans.length;i++){
        const a=spans[i-1],b=spans[i],apart=delta(b.anchor,a.anchor);
        if(stations[a.index-offset].side!==stations[b.index-offset].side)continue;
        // Reward using successive faces of the same frontage at a bend.
        score+=4*(a.width+b.width)*(1-dot(a.inward,b.inward));
        const gap=Math.hypot(...apart);
        if(gap<=tolerance||gap>2*(a.width+b.width)||dot(a.inward,b.inward)<.35)continue;
        const widening=dot(delta(b.inward,a.inward),apart)/gap*Math.min(a.length,b.length);
        score+=2*Math.min((a.width+b.width)/2,Math.max(0,widening));
      }
      const fronts=spans.every(s=>s.length>=s.width&&Math.abs(s.inward[0])>=.5);
      if(spans.length>best.length||spans.length===best.length&&(fronts!==bestFrontages?fronts:score>bestScore)){
        best=spans;bestScore=score;bestFrontages=fronts;
      }
    }
    // On opposing frontages two heads can line up exactly. If the loser
    // has no length at all, move its anchor and resolve ALL crossings again
    // using their original unobstructed lengths.
    for(let i=0;i<count&&best.length<count;i++){
      const index=offset+i,width=widths[index];
      if(best.some(s=>s.index===index))continue;
      const previous=best.map(s=>({...s,length:s.fullLength,stoppedBy:undefined}));
      let added:GallerySpan[]|undefined,highest=-Infinity;
      const side=stations[i].side,trials=Math.max(32,Math.min(160,Math.ceil(4*lengths[side]/width)));
      for(let j=0;j<trials;j++){
        const frame=boundaryStation(sides[side],(j+.5)*lengths[side]/trials,width);
        const fullLength=exitDistance(rings,frame.anchor,frame.tangent,frame.inward,width);
        const spans=resolveGalleryCrossings([...previous,{...frame,index,width,fullLength,length:fullLength}]);
        if(spans.length!==previous.length+1)continue;
        const score=spans.reduce((sum,s)=>sum+Math.log1p(s.length)*s.width,0);
        if(score>highest){highest=score;added=spans;}
      }
      if(added)best=added;
    }
    result.push(...best.map(s=>({...s,frontage:2*island+stations[s.index-offset].side})));offset+=count;
  }
  return result;
}
