'use client';
import {inheritedSiteConstraints,type Inheritance} from '../articulation/inheritance';
import {restoreApprovedMiamiClusters} from './approvedMiamiClusters';
import {useEffect,useState} from 'react';
import {emptyLibrary,readLibrary,publishDesign,type DesignReference} from './alternatives';
import {readSiteSelection,selectSiteClusterForm,writeSiteSelection,type OrientationSelection} from './orientationStore';
import {readDisplayMode,setDisplayMode} from './architecturalDisplay';
function useDesignLibrary(){const [library,setLibrary]=useState(emptyLibrary);useEffect(()=>{const update=()=>setLibrary(readLibrary());update();window.addEventListener('polygon-alternatives',update);window.addEventListener('storage',update);return()=>{window.removeEventListener('polygon-alternatives',update);window.removeEventListener('storage',update);};},[]);return library;}
export function DesignPublication({orientationId}:{orientationId:string}){const library=useDesignLibrary(),item=library.designs?.find(d=>d.id===orientationId),[notice,setNotice]=useState('');if(!item)return null;return <div><p>Design alternative: {item.name} · {item.status}</p>{item.error&&<p role='status'>Incomplete architectural design — Rule B failed: {item.error}. Exact Rule A is retained.</p>}<button disabled={item.status!=='complete'} onClick={()=>{try{publishDesign(item.id);setNotice('Published to the existing Site alternative library. Current Site display unchanged; explicitly select it in Site Development.');}catch(e){setNotice(String(e));}}}>Send completed design to Site Development</button><p role='status'>{notice}</p></div>;}
export function DesignSiteSelector({designs,view}:{designs:DesignReference[];view:OrientationSelection}){
  const [notice,setNotice]=useState('');
  const byZone=new Map<string,DesignReference[]>();
  const published=designs.filter(d=>d.publishedAt&&d.status==='complete'&&d.site.origin!=='fixture')
    .sort((a,b)=>(b.createdAt??'').localeCompare(a.createdAt??'')||a.id.localeCompare(b.id));
  for(const design of published){
    const alternatives=byZone.get(design.zoneId)??[];
    alternatives.push(design);
    byZone.set(design.zoneId,alternatives);
  }
  const [restoring,setRestoring]=useState(false);
  const [limits,setLimits]=useState<Inheritance[]>([]);
  useEffect(()=>{let active=true;if(published.length)inheritedSiteConstraints().then(data=>{if(active)setLimits(data.clusters);}).catch(()=>{});return()=>{active=false;};},[published.length]);
  async function restore(){
    setRestoring(true);
    setNotice('');
    try{
      await restoreApprovedMiamiClusters();
      setNotice('Both approved Miami clusters are available.');
    }catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setRestoring(false);}
  }
  function update(item:DesignReference,visible:boolean){
    try{
      const entry={id:item.id,hash:item.orientationHash,zoneId:item.zoneId};
      const current=readSiteSelection();
      const prior=!current.siteGroup?.length&&published.find(d=>d.id===current.id);
      const initial=prior?{...current,siteGroup:[{id:prior.id,hash:prior.orientationHash,zoneId:prior.zoneId}]}:current;
      writeSiteSelection(selectSiteClusterForm(initial,entry,visible));
      if(visible&&readDisplayMode()==='letters')setDisplayMode('architecture');
      setNotice('');
    }catch(e){setNotice(String(e));}
  }
  return <fieldset id="saved-cluster-forms" className="mb-2 flex flex-wrap gap-x-6 gap-y-2 px-2 text-xs">
    <legend className="mb-1 font-semibold">Saved cluster forms</legend>
    <button type="button" disabled={restoring} onClick={restore}>{restoring?'Loading saved geometry…':'Restore approved Miami clusters'}</button>
    {Array.from(byZone,([zoneId,options])=>{
      const entry=view.siteGroup?.find(s=>s.zoneId===zoneId);
      const selected=options.find(d=>d.id===(entry?.id??view.id))??options[0];
      const zone=selected.site.zones.find(z=>z.id===zoneId)?.name??zoneId;
      const visible=view.siteVisible&&(entry?entry.id===selected.id&&!entry.hidden:view.id===selected.id);
      const source=limits.find(s=>s.id===selected.id&&s.zoneId===zoneId&&s.siteFingerprint===selected.site.fingerprint);
      return <div key={zoneId} className="flex flex-wrap items-center gap-2">
        <label><input type="checkbox" checked={visible} onChange={e=>update(selected,e.target.checked)}/> {zone}</label>
        <select aria-label={zone+' saved form'} value={selected.id} className="max-w-64"
          onChange={e=>{const design=options.find(d=>d.id===e.target.value);if(design)update(design,visible);}}>
          {options.map(d=><option key={d.id} value={d.id}>{d.createdAt?new Date(d.createdAt).toLocaleString()+' · ':''}{d.id.slice(0,8)}</option>)}
        </select>
        {source&&<details><summary>Saved polygon constraints</summary><p>Source polygon {source.zoneOrder} · {source.zoneId}</p><p>{source.bands.map(b=>b.role+' '+b.cap+' ft').join(' · ')}</p><a href="/site-development?workspace=articulation#architectural-articulation">Inspect the regional contours in Architectural Articulation</a></details>}
      </div>;
    })}
    {notice&&<p role="status">{notice}</p>}
  </fieldset>;
}

