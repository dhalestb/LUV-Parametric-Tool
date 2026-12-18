import {normal} from './investigation';
import type {Model,Cut} from './AnalysisScene';
// Intersect actual saved triangles with a world plane, limited to a 100-foot section around the locator.
export function sectionLines(models:Model[],cut:Cut) {
  const n=normal(cut.angle),tx=-n[2],tz=n[0],ox=cut.center[0]+cut.clip*n[0],oz=cut.center[2]+cut.clip*n[2];
  const lines:number[]=[];
  for(const {parts,offset} of models){
    const lx=ox-offset[0],lz=oz-offset[2];
    for(const {mesh:{positions:p,indices}} of parts){
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
        const da=(p[a]-lx)*n[0]+(p[a+2]-lz)*n[2],db=(p[b]-lx)*n[0]+(p[b+2]-lz)*n[2],dc=(p[c]-lx)*n[0]+(p[c+2]-lz)*n[2];
        if((da>=0&&db>=0&&dc>=0)||(da<0&&db<0&&dc<0))continue;
        const pts:number[][]=[];
        function edge(u:number,v:number,du:number,dv:number){if((du<0)===(dv<0))return;const t=du/(du-dv);
          pts.push([(p[u]+t*(p[v]-p[u])-lx)*tx+(p[u+2]+t*(p[v+2]-p[u+2])-lz)*tz,p[u+1]+t*(p[v+1]-p[u+1])+offset[1]]);}
        edge(a,b,da,db);edge(b,c,db,dc);edge(c,a,dc,da);
        if(pts.length!==2)continue;
        const [[x,y],[xx,yy]]=pts,dx=xx-x;
        if(Math.min(x,xx)>50||Math.max(x,xx)<-50)continue;
        const t0=dx?Math.max(0,Math.min((-50-x)/dx,(50-x)/dx)):0,t1=dx?Math.min(1,Math.max((-50-x)/dx,(50-x)/dx)):1;
        const sign=cut.reverse?-1:1;
        lines.push((x+t0*dx)*sign,y+t0*(yy-y),(x+t1*dx)*sign,y+t1*(yy-y));
      }
    }
  }
  return lines;
}

