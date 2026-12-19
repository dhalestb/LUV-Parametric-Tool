'use client';

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {isLobbyTypology,newAssignment,officePlacement,automaticLetterTarget,maxLetterTarget,type MethodDrafts,type Typology,type Assignment,type SiteInput,type Zone,type Experiment,type Registry} from './model';
import {isWorkspaceArea,prepareWorkspacePreview,workspaceFitInput,workspacePlans} from './continuousDesign';
import {readSiteRules,SITE_RULE_KEY} from './SiteRulePanel';
import {categoryByTypology,type SpaceCategory} from './typologyCategories';
import {currentTerritoryResult,compositionControls,hallControls,generateTerritories,geometryKernel,type Result,type Controls,type Ring} from './territories';
import {useArchitecture} from './ArchitectureLayer';
import type {OrientationResult} from './orientationStore';
import styles from './workflow.module.css';

import {territoryColor,territoryInk} from './territoryPalette';
const path=(rings:Ring[])=>rings.map(r=>'M'+r.map(([x,z])=>x+','+(-z)).join('L')+'Z').join('');
function bounds(ring:Ring){
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  const x=Math.min(...xs),y=-Math.max(...zs);
  return {x,y,w:Math.max(...xs)-x,h:-Math.min(...zs)-y};
}


export function useSiteRulesRevision(){
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const refresh=()=>setRevision(r=>r+1);
    const storage=(e:StorageEvent)=>{if(e.key===SITE_RULE_KEY||e.key===null)refresh();};
    window.addEventListener('luv-site-rules',refresh);
    window.addEventListener('storage',storage);
    return ()=>{window.removeEventListener('luv-site-rules',refresh);window.removeEventListener('storage',storage);};
  },[]);
  return revision;
}

export function currentPreparedArea(state:Experiment,site:SiteInput,zone:Zone){
  const stored=state.territoryByZone[zone.id],area=stored?.results.area;
  if(!area)return false;
  const draft=state.generation?.zones[JSON.stringify([site.fingerprint,zone.id])],assignment=state.assignments[zone.id]??newAssignment();
  const controls=hallControls(stored.controls,officePlacement(draft,'open-hall-workspace')==='boundary');
  if(!currentTerritoryResult(site,zone,assignment,controls,area))return false;
  if(!isWorkspaceArea(area))return true;
  try{
    return area.workspaceFit?.input===workspaceFitInput({site,zone,assignment,controls,draft,rules:readSiteRules(site,zone.id)},area);
  }catch{return false;} // The preview reports invalid site rules without losing the saved study.
}

type DistributionProps={saved?:Result;site:SiteInput;zone:Zone;assignment:Assignment;controls:Controls;registry:Registry;
  category:SpaceCategory|'all';children:ReactNode;disabled:boolean;draft:MethodDrafts;revision:number;onLetterTarget:(type:Typology,count?:number)=>void};
export function CompositionDistribution({saved,site,zone,assignment,controls,registry,category,children,disabled,draft,revision,onLetterTarget}:DistributionProps){
  const [view,setView]=useState<{key:string;plan?:Result;error?:string}>();
  const [choices,setChoices]=useState<{key:string;plan:Result}>();
  const settings=JSON.stringify({controls:compositionControls(controls),draft,assignment});
  const key=JSON.stringify([site.fingerprint,site.revision,zone.id,settings,saved?.signature,saved?.workspaceFit?.input,revision]);
  const choiceKey=JSON.stringify([site.fingerprint,site.revision,zone.id,controls,assignment,{...draft,letterTargets:undefined},revision]);
  const plan=view?.key===key?view.plan:undefined,error=view?.key===key?view.error:undefined;
  useEffect(()=>{
    let active=true;
    let worker:Worker|undefined;
    function show(plan?:Result,error?:string){
      if(!active)return;
      setView({key,plan,error});
      if(plan?.workspaceFit)setChoices({key:choiceKey,plan});
    }
    const timer=setTimeout(async()=>{
      try{
        const api=await geometryKernel();
        if(!active)return;
        const options=JSON.parse(settings) as {controls:Controls;draft:MethodDrafts;assignment:Assignment};
        const initial=generateTerritories(api,site,zone,options.assignment,options.controls,'area',registry,saved);
        if(!initial.metrics.valid)throw Error('Allocation failed its area check.');
        if(!isWorkspaceArea(initial)){show(initial);return;}
        const inputs={site,zone,...options,rules:readSiteRules(site,zone.id)};
        if(initial.workspaceFit?.input===workspaceFitInput(inputs,initial)){show(initial);return;}
        if(disabled)return;
        if(typeof Worker==='undefined'){
          const plan=await prepareWorkspacePreview(inputs,registry,initial);
          show(plan);
          return;
        }
        worker=new Worker(new URL('./workspacePreview.worker.ts',import.meta.url),{type:'module'});
        worker.onmessage=({data})=>{
          worker?.terminate();
          show(data.plan,data.error);
        };
        worker.onerror=()=>{
          worker?.terminate();
          show(undefined,'Preview unavailable. Use Prepare site territories to check the layout.');
        };
        worker.postMessage({inputs,initial});
      }catch(e){show(undefined,e instanceof Error?e.message:String(e));}
    },300);
    return()=>{active=false;clearTimeout(timer);worker?.terminate();};
  },[site,zone,settings,key,choiceKey,registry,saved,disabled]);
  const {x,y,w,h}=bounds(zone.polygon),pad=.04*Math.max(w,h);
  // Keep the control mounted during a drag. Only a verified current fit can draw the map.
  const controlsPlan=plan??(choices?.key===choiceKey?choices.plan:undefined);
  const visibleTerritories=controlsPlan?.territories.filter(t=>category==='all'||categoryByTypology[t.typology]===category)??[];
  return <><div className={styles.distribution}>{children}<figure className={styles.allocationPreview}>
    <figcaption>Allocation preview · {zone.name}</figcaption>
    {!plan?<small role="status">{error||'Checking the allocation and building fit…'}</small>:<svg viewBox={[x-pad,y-pad,w+2*pad,h+2*pad].join(' ')} role="img" aria-label={'Allocation preview for '+zone.name}>
      <path d={path([zone.polygon,...zone.holes])} fill="#233e44" fillRule="evenodd"/>
      {plan?.territories.map(t=><path key={t.id} data-preview-type={t.typology} d={path(t.contours)} fill={territoryColor(t.typology)} stroke={territoryInk(territoryColor(t.typology))} vectorEffect="non-scaling-stroke"><title>{registry.items.find(r=>r.id===t.typology)?.name} · {t.achievedPercent.toFixed(1)}%</title></path>)}
    </svg>}
  </figure></div>
    {error&&!controlsPlan&&registry.items.filter(t=>assignment.shares[t.id]>0&&draft.letterTargets?.[t.id]!==undefined).map(t=>
      <button type="button" key={t.id} disabled={disabled} className={styles.textButton} onClick={()=>onLetterTarget(t.id)}>Use auto for {t.name}</button>)}
    {visibleTerritories.length>0&&<fieldset className={styles.inputs} disabled={disabled}>
      <legend>Letter density · {zone.name}</legend>
      <p className={styles.densityHint}>Workspace counts apply to the fitted area plan. For a geometry-informed region, check the counts beside Generation region in Step 3. Manual targets keep complete formations, plates and supports.</p>
      <div className={styles.densityFields}>{visibleTerritories.map(t=>{
        const id='letter-target-'+t.typology;
        const name=registry.items.find(item=>item.id===t.typology)!.name;
        const workspace=categoryByTypology[t.typology]==='Workspaces';
        const custom=draft.letterTargets?.[t.typology];
        const fit=controlsPlan?.workspaceFit?.density[t.typology];
        if(fit){
          const counts=fit.counts;
          const selected=custom??fit.placed;
          const fixed=!counts.length||(counts.length===1&&counts[0]===fit.placed);
          const continuous=t.typology==='flat-deep-plan-plate'&&(draft.flatDeepMode==='boundary'||draft.flatDeepMode==='proportional');
          return <div key={id}>
            <label htmlFor={id}>{name}</label>
            <output htmlFor={id}>{custom===undefined?'Automatic':custom+' requested'} · {plan?fit.placed+' placed':error?'Check settings':'Checking fit…'}</output>
            {fixed?<small>{counts.length?'One verified count for this territory':'Automatic placement only'}</small>:continuous?
              <input type="range" id={id} min={counts[0]} max={counts[counts.length-1]} step={1}
                value={Math.max(counts[0],Math.min(counts[counts.length-1],selected))}
                onChange={e=>onLetterTarget(t.typology,Number(e.target.value))}/>:
              <select id={id} value={!plan&&counts.includes(selected)?selected:fit.placed} onChange={e=>onLetterTarget(t.typology,Number(e.target.value))}>
                {!counts.includes(fit.placed)&&<option disabled value={fit.placed}>{fit.placed} placed{custom===undefined?' · Automatic':''}</option>}
                {counts.map(n=><option key={n} value={n}>{n} letters</option>)}
              </select>}
            {custom!==undefined&&<button type="button" className={styles.textButton} onClick={()=>onLetterTarget(t.typology)}>Use auto</button>}
          </div>;
        }
        const auto=automaticLetterTarget(t.area,t.typology), count=custom??Math.min(auto,maxLetterTarget);
        const automaticLabel=workspace?'Automatic · by Workspace rules':
          t.typology==='linear-edge-gallery'?'Automatic · fit both perimeters':
          t.typology==='room-within-volume'?'Automatic · fit perimeter lofts':
          t.typology==='void-field'?'Automatic · fit exterior wall segments and atriums':auto+' letters · Automatic';
        return <div key={id}>
          <label htmlFor={id}>{name}</label>
          <output htmlFor={id}>{custom===undefined?automaticLabel:count+' letters · Manual target'+(t.typology==='linear-edge-gallery'?' · complete perimeter courses take priority':'')}</output>
          <input id={id} type="range" min={isLobbyTypology(t.typology)?2:1} max={maxLetterTarget} step={1} value={count}
            aria-valuetext={custom===undefined?'Automatic':count+' source letters'} onChange={e=>onLetterTarget(t.typology,Number(e.currentTarget.value))}/>
          {custom===undefined&&<button type="button" className={styles.textButton} aria-label={'Set manual count for '+name} onClick={()=>onLetterTarget(t.typology,count)}>Set manual target</button>}
          {custom!==undefined&&<button type="button" className={styles.textButton} aria-label={'Use automatic count for '+name}
            onClick={()=>onLetterTarget(t.typology)}>Use auto</button>}
        </div>;
      })}</div>
    </fieldset>}
  </>;
}

// Project the saved world mesh using the same X/Z coordinates as the site.
function ArchitecturePlan({zone,record}:{zone:Zone;record:OrientationResult}){
  const {result,error}=useArchitecture(record);
  const canvas=useRef<HTMLCanvasElement>(null);
  const {x,y,w,h}=bounds(zone.polygon);
  useEffect(()=>{
    const el=canvas.current,ctx=el?.getContext('2d');
    if(!el||!ctx||!result)return;
    const scale=768/Math.max(w,h);
    el.width=Math.max(1,Math.ceil(w*scale));el.height=Math.max(1,Math.ceil(h*scale));
    ctx.scale(el.width/w,el.height/h);ctx.translate(-x,-y);
    if(result.planLayers){
      ctx.lineWidth=Math.max(w/el.width,h/el.height)*1.4;
      ctx.lineJoin='round';
      for(const layer of [...result.planLayers].sort((a,b)=>a.top-b.top)){
        const fill=territoryColor(layer.typology);
        ctx.beginPath();
        for(const ring of layer.contours){
          if(!ring.length)continue;
          ctx.moveTo(ring[0][0],-ring[0][1]);
          for(const [px,pz] of ring.slice(1))ctx.lineTo(px,-pz);
          ctx.closePath();
        }
        ctx.fillStyle=fill;ctx.fill('evenodd');
        ctx.strokeStyle=territoryInk(fill);ctx.stroke();
      }
      return;
    }
    const {positions,indices}=result.architecture;
    ctx.fillStyle='#F7F6F5';ctx.shadowColor='#073C52';ctx.shadowBlur=2;ctx.beginPath();
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const ax=positions[a],ay=-positions[a+2],bx=positions[b],by=-positions[b+2],cx=positions[c],cy=-positions[c+2];
      const cross=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if(cross===0)continue;
      ctx.moveTo(ax,ay);
      if(cross>0){ctx.lineTo(bx,by);ctx.lineTo(cx,cy);}else{ctx.lineTo(cx,cy);ctx.lineTo(bx,by);}
      ctx.closePath();
    }
    ctx.fill();
  },[result,x,y,w,h]);
  return result?<foreignObject x={x} y={y} width={w} height={h} pointerEvents="none" data-architecture-zone={zone.id}><canvas ref={canvas} style={{display:'block',width:'100%',height:'100%'}} aria-label={zone.name+' architectural footprint'}/></foreignObject>:
    <text x={x+w/2} y={y+h/2} textAnchor="middle" fontSize={Math.min(w,h)*.07} fill="white">{error?'Geometry unavailable':'Loading geometry…'}</text>;
}

export default function SitePlan({state,site,focusZone,records,registry}:{registry?:Registry;state:Experiment;site:SiteInput;focusZone?:(zone:string)=>void;records?:Record<string,OrientationResult|undefined>}){
  useSiteRulesRevision();
  if(!site.zones.length)return null;
  const {x,y,w,h}=bounds(site.zones.flatMap(z=>z.polygon)),pad=Math.max(w,h)*.05;
  const shownTypes=new Set<string>();
  const independentZones=records&&state.territoriesOnly?site.zones.filter(zone=>{
    const area=state.territoryByZone[zone.id]?.results.area;
    return area?.workspaceIssue&&workspacePlans(state,zone).plans.includes(area);
  }):[];
  return <><svg className={records?styles.combinedPlan:styles.zonePlan} viewBox={[x-pad,y-pad,w+2*pad,h+2*pad].join(' ')} role={focusZone?'group':'img'} aria-label={records?'Combined polygon results':'Site polygon boundaries'}>
    {site.zones.map(z=>{
      const stored=state.territoryByZone[z.id],area=stored?.results.area;
      const current=!!records&&area&&(state.territoriesOnly&&isWorkspaceArea(area)?independentZones.includes(z)||currentPreparedArea(state,site,z):
        currentTerritoryResult(site,z,state.assignments[z.id]??newAssignment(),stored.controls,area));
      if(current)for(const t of area.territories)shownTypes.add(t.typology);
      const outline=path([z.polygon,...(z.holes??[])]);
      return <g key={z.id}><path d={outline} fill="#233e44" fillRule="evenodd"/>
        {current&&area.territories.map(t=><path key={t.id} data-territory={t.id} d={path(t.contours)} fill={territoryColor(t.typology)} stroke={territoryInk(territoryColor(t.typology))} strokeWidth="0.7" vectorEffect="non-scaling-stroke" fillRule="nonzero"><title>{z.name} · {t.typology} · {t.achievedPercent.toFixed(1)}%</title></path>)}
        {records?.[z.id]&&<ArchitecturePlan zone={z} record={records[z.id]!}/>}
        <path d={outline} fill="transparent" fillRule="evenodd" pointerEvents={focusZone?'visiblePainted':'none'} stroke={state.focus===z.id?'#F7F6F5':'#B9BEC6'} strokeWidth={state.focus===z.id?2.5:1.5} vectorEffect="non-scaling-stroke"
          role={focusZone?'button':undefined} tabIndex={focusZone?0:undefined} aria-label={focusZone?'Edit '+z.name:undefined} aria-pressed={focusZone?state.focus===z.id:undefined}
          onClick={focusZone?()=>focusZone(z.id):undefined} onKeyDown={e=>{if(focusZone&&(e.key==='Enter'||e.key===' ')){e.preventDefault();focusZone(z.id);}}}><title>{z.name}</title></path>
      </g>;
    })}
  </svg>{registry&&shownTypes.size>0&&<div className={styles.planKey} aria-label="Territory colors">{registry.items.filter(t=>shownTypes.has(t.id)).map(t=><span key={t.id}><i style={{background:territoryColor(t.id)}}/>{t.name}</span>)}</div>}
  {independentZones.map(z=><p key={z.id}>{z.name} · Independent territories only. Prepare again after resolving the full design conflict.</p>)}</>;
}
