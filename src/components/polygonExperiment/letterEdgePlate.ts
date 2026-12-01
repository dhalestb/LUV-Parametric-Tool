import type {CrossSection,Manifold,ManifoldToplevel} from 'manifold-3d';
import type {Point} from './territories';

type Own=<T extends {delete():void}>(shape:T)=>T;
type Bearing={body:Manifold;at:Point};

// Trace both ends, across the entire width and thickness, into the receiving
// solids. A pointed end with a tiny overlap is not a finished plate joint.
export function letterEdgePlate(api:ManifoldToplevel,a:Bearing,b:Bearing,width:number,
  bottom:number,top:number,domain:CrossSection,own:Own):Manifold|undefined{
  const length=Math.hypot(b.at[0]-a.at[0],b.at[1]-a.at[1]);
  if(length<2)return;
  const axis:Point=[(b.at[0]-a.at[0])/length,(b.at[1]-a.at[1])/length],side:Point=[-axis[1],axis[0]];
  const center:Point=[(a.at[0]+b.at[0])/2,(a.at[1]+b.at[1])/2];
  type V=[number,number,number];
  const rows:V[][]=[];
  const divisions=Math.max(8,Math.ceil(width/.4));
  for(const z of [bottom,(bottom+top)/2,top]){
    const row:V[]=[];
    for(let i=0;i<=divisions;i++){
      const offset=width*(i/divisions-.5);
      const p:V=[center[0]+side[0]*offset,center[1]+side[1]*offset,z];
      for(const [bearing,sign] of [[a,-1],[b,1]] as const){
        const hits=bearing.body.rayCast(p,[p[0]+sign*axis[0]*(length+30),p[1]+sign*axis[1]*(length+30),z]);
        const entry=hits.find(h=>h.normal[0]*axis[0]*sign+h.normal[1]*axis[1]*sign<-.001);
        if(!entry||Math.hypot(entry.position[0]-bearing.at[0],entry.position[1]-bearing.at[1])>Math.max(12,width*2))return;
        const exit=hits.find(h=>h.distance>entry.distance+1e-6);
        if(!exit)return;
        const depth=Math.min(.12,Math.hypot(exit.position[0]-entry.position[0],exit.position[1]-entry.position[1])*.4);
        row.push([entry.position[0]+sign*axis[0]*depth,entry.position[1]+sign*axis[1]*depth,z]);
      }
    }
    rows.push(row);
  }
  const tiles:Manifold[]=[];
  for(let k=1;k<rows.length;k++)for(let i=0;i<divisions;i++)
    tiles.push(own(api.Manifold.hull([...rows[k-1].slice(2*i,2*i+4),...rows[k].slice(2*i,2*i+4)])));
  const plate=own(api.Manifold.union(tiles));
  if(plate.isEmpty()||plate.status()!=='NoError'||own(own(plate.project()).subtract(domain)).area()>1e-5)return;
  if([a,b].some(s=>own(plate.intersect(s.body)).volume()<width*(top-bottom)*.025))return;
  return plate;
}
