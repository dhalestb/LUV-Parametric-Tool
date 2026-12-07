import {useEffect,useState} from 'react';
import {importSite} from '../polygonExperiment/model';
import {readSiteRules} from '../polygonExperiment/SiteRulePanel';
import {pointInPolygon} from '../siteDevelopment/geometry';
import type {SiteDevelopmentProject} from '../siteDevelopment/types';
import type {Model} from './AnalysisScene';

export function LiveSiteComparison({project,models}:{project:SiteDevelopmentProject;models:Model[]}){
 const [open,setOpen]=useState(false),[rows,setRows]=useState<string[]>([]);
 useEffect(()=>{if(!open)return;let live=true;
   async function compare(){
     const site=await importSite(JSON.stringify(project),'file').catch(()=>null);
     return models.map(m=>{
       const zone=project.zones.find(z=>z.id===m.c.zoneId),rules=site&&zone?readSiteRules(site,zone.id):null;
       const cap=Math.min(project.constraints.heightLimitFeet,zone?.maxHeightFeet??Infinity);
       let n=0,above=0,outside=0,excluded=0,mapped=0,aboveImported=0;
       for(const {mesh} of m.parts){const pos=mesh.positions,stride=3*Math.max(1,Math.ceil(pos.length/36));
         for(let i=0;i<pos.length;i+=stride){const point:[number,number]=[pos[i]+m.offset[0],pos[i+2]+m.offset[2]],h=pos[i+1]-m.c.datum;n++;
           if(h>cap+.02)above++;
           const inside=(ring:number[][])=>pointInPolygon(point,ring as [number,number][])||ring.some(([x,z],j)=>{const [u,v]=ring[(j+1)%ring.length],dx=u-x,dz=v-z,t=Math.max(0,Math.min(1,((point[0]-x)*dx+(point[1]-z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(point[0]-x-t*dx,point[1]-z-t*dz)<.02;});
           if(zone&&!inside(zone.polygon))outside++;
           if(project.exclusions.some(r=>r.enabled&&inside(r.polygon)))excluded++;
           const mappedBands=rules?.regions.filter(r=>(r.contours??[r.polygon]).reduce((within,ring)=>inside(ring)?!within:within,false));
           if(mappedBands?.length){mapped++;if(h>Math.max(...mappedBands.map(b=>b.heightFeet))+.02)aboveImported++;}
         }
       }
       return m.c.name+' · '+n+' component samples · '+above+' above the live '+cap+' ft cap. '+(zone?outside+' outside the active zone. ':'No matching live zone. ')+excluded+' inside live exclusions. '+(rules?mapped+' samples in imported live regions, '+aboveImported+' above their caps.':'No matching imported live height record.');
     });
   }
   compare().then(v=>{if(live)setRows(v);}).catch(e=>{if(live)setRows([String(e)]);});return()=>{live=false;};
 },[open,project,models]);
 return <details open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>Compare the current site settings</summary><p>This separate comparison uses the active site configuration and placed component samples. The original regional validation above uses the complete saved finish mesh.</p>{rows.map(r=><p key={r}>{r}</p>)}</details>;
}
