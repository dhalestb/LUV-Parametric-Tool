"use client";

import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { resolvedUp, type UpAxisMode } from "../lattice/types";
import AnalysisViewport, { createCameraBus } from "./AnalysisViewport";
import type { ComparisonRow } from "./DescriptorComparison";
import { buildCriteriaBoard, criteriaGroups, criteriaGroupRows, type CriteriaBoardMetrics, type CriteriaGroup } from "./criteriaBoard";
import { buildTypologyBoard, TYPOLOGY_PAGE, type BoardGroup } from "./typologyBoard";
import { PAGE, sheetPdf, sheetSvg } from "./criteriaSheet";

class CaptureBoundary extends Component<{children:ReactNode; onError:(message:string)=>void},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error:Error){this.props.onError(error.message);}
  render(){return this.state.failed ? null : this.props.children;}
}
function capturePixels(source:HTMLCanvasElement) {
  const canvas=document.createElement("canvas");
  canvas.width=source.width;canvas.height=source.height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true})!;
  ctx.drawImage(source,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let left=canvas.width,top=canvas.height,right=-1,bottom=-1;
  for(let y=0,i=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++,i+=4){
    if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<=6)continue;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  return {canvas,left,top,width:Math.max(0,right-left+1),height:Math.max(0,bottom-top+1)};
}
type BoardRenderRequest = {
  rows: ComparisonRow[];
  unitScale: number;
  upAxisMode: UpAxisMode;
  metrics: CriteriaBoardMetrics;
  group: BoardGroup | null;
  rankAcrossGroups: boolean;
  criteriaLayout: typeof buildCriteriaBoard;
  typologyLayout: typeof buildTypologyBoard;
};
type CaptureBatch = ReturnType<typeof buildCriteriaBoard> & {request:BoardRenderRequest; index:number; frames:ReturnType<typeof capturePixels>[]};

function fitComparisons(batch:CaptureBatch, typologies:boolean) {
  batch.captures.forEach(({target},index)=>{
    const frame=batch.frames[index];
    const ctx=target.getContext("2d")!;
    ctx.fillStyle="#000";ctx.fillRect(0,0,target.width,target.height);
    if(!frame.width || !frame.height)return;
    // Give the visible drawing the same longest dimension in every panel.
    const drawingSize=.94*Math.min(target.width,target.height);
    const scale=typologies ? .94*Math.min(target.width/frame.width,target.height/frame.height) : drawingSize/Math.max(frame.width,frame.height);
    const w=frame.width*scale,h=frame.height*scale;
    ctx.drawImage(frame.canvas,frame.left,frame.top,frame.width,frame.height,(target.width-w)/2,(target.height-h)/2,w,h);
  });
}

export default function CriteriaBoardPanel({rows:sourceRows,unitScale,upAxisMode,metrics,typologies=false,rankAcrossGroups,onRankAcrossGroups,onShowNumbersChange}:{
  rows:ComparisonRow[]; unitScale:number; upAxisMode:UpAxisMode;
  metrics:CriteriaBoardMetrics; onShowNumbersChange?:(enabled:boolean)=>void; typologies?:boolean; rankAcrossGroups:boolean; onRankAcrossGroups?:(enabled:boolean)=>void;
}) {
  const showNumbers=!typologies && metrics.display.showNumbers;
  const page=typologies ? TYPOLOGY_PAGE : PAGE;
  // An open board is a rendered snapshot. Redraw it when Fast Refresh replaces its layout.
  const typologyLayout=buildTypologyBoard;
  const criteriaLayout=buildCriteriaBoard;
  const boardName=typologies ? "typology comparison board" : "criteria board";
  const [typologyGroup,setTypologyGroup]=useState<BoardGroup>("Workspace");
  const [criteriaGroup,setCriteriaGroup]=useState<CriteriaGroup>("All typologies");
  const rows=useMemo(()=>typologies ? sourceRows : criteriaGroupRows(sourceRows,criteriaGroup),[sourceRows,typologies,criteriaGroup]);
  const group=typologies ? typologyGroup : null;
  const showPreview=group ? criteriaGroupRows(rows,group).some(row=>row.mesh) : criteriaGroup==="All typologies" || rows.some(row=>row.mesh && row.result?.status==="ready");
  const [visibility,setVisibility]=useState<"open"|"closed"|null>(null);
  const open=visibility==="open";
  const request=useMemo<BoardRenderRequest>(()=>({
    rows,unitScale,upAxisMode,metrics,group,rankAcrossGroups,criteriaLayout,typologyLayout,
  }),[rows,unitScale,upAxisMode,metrics,group,rankAcrossGroups,criteriaLayout,typologyLayout]);
  const [urls,setUrls]=useState<{svg:string;pdf:string;request:BoardRenderRequest}|null>(null);
  const [error,setError]=useState("");
  const [batch,setBatch]=useState<CaptureBatch|null>(null);
  const bus=useMemo(createCameraBus,[]);
  useEffect(()=>{
    setError("");setBatch(null);
    if(!open || !showPreview){setUrls(null);return;}
    const timer=window.setTimeout(()=>{
      try {
        const make=(w:number,h:number)=>{
          const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;return canvas;
        };
        const {group,rows,unitScale,upAxisMode,rankAcrossGroups,metrics,typologyLayout,criteriaLayout}=request;
        const sheet=group ? typologyLayout(rows,unitScale,upAxisMode,make,rankAcrossGroups,group,metrics.active,metrics.refined)
          : criteriaLayout(rows,unitScale,upAxisMode,make,metrics);
        setBatch({...sheet,request,index:0,frames:[]});
      } catch(e){setUrls(null);setError(e instanceof Error?e.message:"Could not draw the criteria board.");}
    },0);
    return ()=>clearTimeout(timer);
  },[open,request,showPreview]);
  const capture=batch?.request===request ? batch.captures[batch.index] : undefined;
  const ready=useCallback((source:HTMLCanvasElement)=>{
    if(!batch || !capture)return;
    try{
      const frame=capturePixels(source);
      setBatch(current=>current===batch ? {...current,index:current.index+1,frames:[...current.frames,frame]} : current);
    }catch(e){setError(e instanceof Error?e.message:"Could not capture the comparison view.");}
  },[batch,capture]);
  useEffect(()=>{
    if(!open || !batch || batch.request!==request || batch.index!==batch.captures.length)return;
    const generated:string[]=[];
    try{
      fitComparisons(batch,typologies);
      const svg=URL.createObjectURL(new Blob([sheetSvg(batch.marks,page)],{type:"image/svg+xml"}));
      generated.push(svg);
      const pdf=URL.createObjectURL(sheetPdf(batch.marks,page));generated.push(pdf);
      setUrls({svg,pdf,request});
    }catch(e){setError(e instanceof Error?e.message:"Could not export the board.");}
    if(generated.length!==2)generated.forEach(url=>URL.revokeObjectURL(url));
  },[open,batch,page,typologies,request]);
  // Keep the previous preview mounted while the replacement is being drawn.
  // Removing it here would also jump the scroll position on a long page.
  useEffect(()=>()=>{if(urls){
    URL.revokeObjectURL(urls.svg);
    URL.revokeObjectURL(urls.pdf);
  }},[urls]);
  const currentUrls=urls?.request===request ? urls : null;
  const [pngNote,setPngNote]=useState("");
  const currentSvg=useRef<string | null>(null);
  useEffect(() => { currentSvg.current=currentUrls?.svg ?? null; setPngNote(""); }, [currentUrls]);
  const filename = (typologies ? typologyGroup.toLowerCase()+"-typology-comparison" :
    criteriaGroup==="All typologies" ? "descriptor-criteria-board" : criteriaGroup.toLowerCase()+"-criteria-board")
    + (metrics.refined ? "-refined" : "-published");
  async function exportPng() {
    if (!currentUrls) return;
    const svg=currentUrls.svg;
    try {
      const image=new window.Image();
      image.src=svg;
      await image.decode();
      const canvas=document.createElement("canvas");
      canvas.width=Math.round(page.width); canvas.height=Math.round(page.height);
      const drawing=canvas.getContext("2d");
      if (!drawing) throw new Error("PNG canvas is unavailable.");
      drawing.fillStyle="#000"; drawing.fillRect(0,0,canvas.width,canvas.height);
      drawing.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));
      if (currentSvg.current!==svg) return;
      if (!blob) throw new Error("PNG encoding failed.");
      const url=URL.createObjectURL(blob);
      const anchor=document.createElement("a");
      anchor.href=url;anchor.download=filename+".png";anchor.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setPngNote("Saved "+canvas.width+" × "+canvas.height+" PNG.");
    } catch (error) {
      if (currentSvg.current===svg) setPngNote(String(error));
    }
  }
  const display=metrics.display;
  return <div className="mt-4 border-t pt-3" style={{borderColor:"var(--line)"}}>
    {open && capture && !error && <div aria-hidden="true" inert style={{position:"fixed",left:-2000,top:0,width:960,height:570,pointerEvents:"none"}}>
      <CaptureBoundary onError={setError}>
        <AnalysisViewport orthographicIsometric shadedMassing={typologies} mesh={capture.mesh} unitScale={unitScale} upAxisMode={upAxisMode}
          up={resolvedUp(capture.mesh.upAxis,upAxisMode)} view={capture.section?.view ?? "isometric"} fit={capture.frame.span*1.4}
          aimY={capture.frame.aimY} span={capture.frame.span} resetKey={batch!.index} sync={false}
          panelId={typologies ? "typology-board" : "criteria-board"} bus={bus} label="Criteria board comparison capture"
          showMesh={typologies || display.showMesh} showFills={typologies || display.showFills} showEdges={typologies || display.showEdges}
          showMeasurementText={showNumbers} opacity={display.opacity} arrowOpacity={display.arrowOpacity}
          volumeOpacity={display.volumeOpacity} arrowWidth={display.arrowWidth} layers={capture.layers}
          clip={capture.section?.clip ?? null} discardedNormal={capture.section?.discardedNormal ?? null} cutSegments={capture.section?.cutSegments ?? []} markers={[]} evidenceRays={[]} fieldCells={null}
          fieldAnchor={null} fieldOpacity={null} shellCells={null} contextCells={null} cellFeet={2} {...capture.overlays} onFrameReady={ready}/>
      </CaptureBoundary>
    </div>}
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <button type="button" aria-expanded={open} className="rounded border px-3 py-1.5" onClick={()=>setVisibility(open?"closed":"open")}>{open?"Hide":"Show"} {boardName}</button>
      {open && !typologies && <label className="flex items-center gap-2">
        Criteria board typology
        <select className="rounded border bg-black px-2 py-1.5 text-white" value={criteriaGroup} onChange={e=>setCriteriaGroup(e.target.value as CriteriaGroup)}>
          {criteriaGroups.map(option=><option key={option}>{option}</option>)}
        </select>
      </label>}
      {open && !typologies && <label className="flex items-center gap-2">
        <input type="checkbox" checked={showNumbers} onChange={e=>onShowNumbersChange?.(e.target.checked)} />
        Show measurement labels on all descriptors
      </label>}
      {open && typologies && <label className="flex items-center gap-2">
        Typology group
        <select className="rounded border bg-black px-2 py-1.5 text-white" value={typologyGroup} onChange={e=>setTypologyGroup(e.target.value as BoardGroup)}>
          <option>Gathering</option>
          <option>Workspace</option>
          <option>Lobby</option>
        </select>
      </label>}
      {open && typologies && <label className="flex items-center gap-2">
        <input type="checkbox" checked={rankAcrossGroups} onChange={e=>onRankAcrossGroups?.(e.target.checked)} />
        Rank across all typologies
      </label>}
      {open && showPreview && currentUrls && !error && <>
        <a className="rounded border px-3 py-1.5" href={currentUrls.pdf} download={filename+".pdf"}>Download {boardName} PDF</a>
        <a className="rounded border px-3 py-1.5" href={currentUrls.svg} download={filename+".svg"}>Download {boardName} SVG</a>
        <button type="button" className="rounded border px-3 py-1.5" onClick={() => void exportPng()}>Download {boardName} PNG</button>
        <span role="status">{pngNote}</span>
      </>}
    </div>
    {open&&!showPreview&&<p className="mt-3 text-xs" role="status">{typologies ? "No "+typologyGroup.toLowerCase()+" typologies on this board yet." : "No analyzed "+criteriaGroup.toLowerCase()+" forms in this session."}</p>}
    {open&&showPreview&&(currentUrls&&!error?<Image unoptimized width={page.width} height={page.height} className="mt-3 h-auto w-full" src={currentUrls.svg} alt={typologies ? typologyGroup+" typology comparison. Each form has a shaded isometric above, a section at bottom left, and five descriptor rankings at bottom right." : "Five isometric comparison pairs with shared model legends. Below, each schematic has its own diagram legend for sheltered clearance, same-floor sightlines, movement and gathering, vertical integration, or focal spaces."}/>:
      <p className="mt-2 text-xs" role="status">{error||"Drawing the "+boardName+"…"}</p>)}
  </div>;
}
