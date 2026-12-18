'use client';
import {useEffect,useState} from 'react';
import {Group,Mesh,type Material} from 'three';
import {loadSiteFromArrayBuffer} from '../siteDevelopment/siteImport';
/** View the repository reference at the archive scale without importing into the live project. */
export default function ReferenceSite({scale,onError}:{scale:number;onError:(s:string)=>void}){
 const [root,setRoot]=useState<Group|null>(null);
 useEffect(()=>{
   const controller=new AbortController();let loaded:Group|undefined;
   function dispose(group:Group){const materials=new Set<Material>();group.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});materials.forEach(m=>m.dispose());}
   (async()=>{const response=await fetch('/samples/miami-waterfront.glb',{signal:controller.signal});if(!response.ok)throw Error('Miami reference model unavailable.');
     const result=await loadSiteFromArrayBuffer(await response.arrayBuffer(),'miami-waterfront.glb');
     if(controller.signal.aborted){dispose(result.root);return;}loaded=result.root;setRoot(loaded);
   })().catch(e=>{if(!controller.signal.aborted)onError(String(e));});
   return()=>{controller.abort();if(loaded)dispose(loaded);};
 },[onError]);
 return root?<primitive object={root} scale={scale} dispose={null}/>:null;
}

