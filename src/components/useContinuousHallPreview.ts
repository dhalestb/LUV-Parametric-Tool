'use client';
import {useEffect,useState} from 'react';
import type {AmphitheaterResult} from './amphitheaterInteractiveTypes';
import {continuousHallRevision,type ContinuousHallSettings} from './continuousHallSettings';

export function useContinuousHallPreview(enabled:boolean, settings:ContinuousHallSettings, saved?:{request:{sourceSnapshot?:unknown}}) {
  const key=enabled?JSON.stringify(settings):'';
  const snapshot=saved?.request.sourceSnapshot as {architectureRevision?:string;continuousHallSettings?:ContinuousHallSettings}|undefined;
  const matchesSaved=enabled && snapshot?.architectureRevision===continuousHallRevision
    && JSON.stringify(snapshot.continuousHallSettings)===key;
  const [preview,setPreview]=useState<{key:string;result?:AmphitheaterResult;error?:string}>();
  useEffect(()=>{
    if(!key||matchesSaved)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch('/api/proto-form/lobby-generate/preview',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({continuousHallSettings:JSON.parse(key)}),signal:controller.signal});
        const data=await response.json();
        if(!response.ok)throw Error(data.error??'Preview failed.');
        if(!controller.signal.aborted)setPreview({key,result:data});
      } catch(e) {
        if(!controller.signal.aborted)setPreview({key,error:e instanceof Error?e.message:'Preview failed.'});
      }
    },220);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[key,matchesSaved]);
  if(!enabled||matchesSaved)return {};
  const current=preview?.key===key?preview:undefined;
  return {result:current?.result,error:current?.error,pending:!current};
}
