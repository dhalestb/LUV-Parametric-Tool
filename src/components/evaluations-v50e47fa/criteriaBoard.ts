import type { ComparisonRow } from "./DescriptorComparison";
import type { ArchDescriptorId } from "./objDescriptorAnalysis";
import { VISIBLE_DESCRIPTORS } from "./visibleDescriptors";
import { selectCentralizedReviewPair, selectDescriptorExtremes } from "./comparisonSelection";
import { legendKind, shortLegendName } from "./boardEvidence";
import { comparisonLayers } from "./comparisonLayers";
import type { PresentationOptions } from "./presentEvidence";
import { matchedFrame } from "./analysisViewer";
import { combinedBoundsSpec } from "../lattice/objFidelity";
import { resolvedUp, type ImportedObj, type UpAxisMode } from "../lattice/types";
import { LATTICE_SLOTS, suggestSlot } from "../lattice/slots";
import type { EvidenceLayer } from "./v4/evidence";
import { BOARD_GRID, type CriteriaSheet } from "./criteriaSheet";
import { drawCriteriaDiagram } from "./criteriaDiagram";
import type AnalysisViewport from "./AnalysisViewport";
import type { ComponentProps } from "react";

type LegacyOverlays = Partial<Pick<ComponentProps<typeof AnalysisViewport>,
  "markers" | "evidenceRays" | "fieldAnchor" | "cellFeet" | "guideSegments" | "guideColor" | "dimensionSegments" | "volumeTriangles">>;

const descriptorDefinitions: Record<string,string> = {
  openVolume: "How much usable floor opens into a continuous space with room to move and clear space overhead.",
  visuallyConnected: "How much of a floor people can see from other positions on that level, how far those sightlines reach, and which spaces they connect.",
  circulationActivated: "How well walking routes link entrances, branch at junctions, and reach usable spaces throughout the building.",
  verticallyIntegrated: "How strongly floors connect through shared voids, views between levels, and routes from one level to the next.",
  centralized: "How strongly each floor is organized around a focal space that other areas can reach and several routes approach.",
};
const refinedDefinitions: Partial<Record<ArchDescriptorId,string>> = {
  circulationActivated: "How much covered floor verified local routes serve, which spaces they connect, and which gathering areas they reach.",
  verticallyIntegrated: "How much covered space has at least 16 ft of uninterrupted clear height, and what share of verified floor it serves.",
};
const summaries: Partial<Record<ArchDescriptorId,string>> = {
  openVolume: "The largest covered field scores against 400 ft² at 7 ft height and a sampled 10 ft clear diameter.",
  visuallyConnected: "Scores rise when more views are clear, sightlines reach farther, and more spaces on the same floor can see one another.",
  circulationActivated: "Connected walking routes score higher when they branch and reach more spaces and floors.",
  centralized: "A floor scores higher when more of it can reach a larger focal space through several independent approaches.",
  verticallyIntegrated: "Buildings score higher when shared voids, clear views, and circulation routes connect more of their floors.",
};
type CanvasFactory = (width:number, height:number) => HTMLCanvasElement;
export const criteriaGroups = ["All typologies", "Gathering", "Workspace", "Lobby"] as const;
export type CriteriaGroup = typeof criteriaGroups[number];

export function criteriaGroupRows(rows: ComparisonRow[], group: CriteriaGroup) {
  if (group === "All typologies") return rows;
  const category = group === "Workspace" ? "Office" : group;
  return rows.filter(row => LATTICE_SLOTS.some(slot => slot.id === row.slotId && slot.category === category));
}
// Board keys name the symbol. Model-specific counts belong on the drawing.
const boardLayerNames: Partial<Record<string,string>> = {
  "ov-field": "Continuous floor area",
  "ov-qualifying": "Qualifying floor area",
  "ov-field-volume": "Clear volume",
  "ov-volume": "Clear volume",
  "ov-pockets": "Separate floor areas",
  "ov-void": "Open-to-sky floor area",
  "ov-sheltered-low": "Floor below clearance limits",
  "ov-uncertain": "Uncertain exposure",
  "ov-obstructed": "Obstructed floor",
  "ov-exposed": "Exposed surfaces",
  "vc-best-position": "Best viewpoint",
  "vc-gathering-arrows": "Gathering sightlines",
  "ca-interfaces": "Route connections",
  "ca-junctions": "Route junctions",
  "ca-deadends": "Dead ends",
  "ca-potential": "Potential level connections",
  "ce-gathering": "Gathering destination",
  "ce-approaches": "Verified approaches",
  "ce-proposed-approaches": "Potential approaches",
  "ce-primary": "Primary inferred region",
  "ce-secondary": "Secondary candidate regions",
  "ce-regions": "Other inferred regions",
  "ce-relationships": "Verified connections",
  "ce-centroids": "Geometric centers",
};

function boardLayerName(layer: EvidenceLayer) {
  if (layer.id.startsWith("ce-floor-gathering/")) return "Candidate focal space per floor";
  return boardLayerNames[layer.id] ?? shortLegendName(layer) ?? layer.label;
}

const fmtName=(name:string)=>name.replace(/\.obj$/i,"").replace(/[_]+/g," ");
export function typology(row:ComparisonRow) {
  const filename=fmtName(row.mesh!.filename);
  const lookup=filename.toLowerCase().replace(/-/g," ");
  const aliases:Record<string,string>={"flat deep plate workspace":"O3","void workspace":"O4","stepped":"G1","room in volume":"G4","linear":"G5","void field":"G2"};
  const id=aliases[lookup]??suggestSlot(filename)??row.slotId;
  const slot=LATTICE_SLOTS.find(s=>s.id===id);
  return {id,name:slot?.name??filename};
}

export type CriteriaBoardMetrics = {
  focuses: Partial<Record<ArchDescriptorId, string>>;
  hidden: Record<string, string[]>;
  presentation: PresentationOptions;
  active: ArchDescriptorId;
  pair: readonly [string | undefined, string | undefined];
  refined: boolean;
  display: {
    showAnalysis: boolean; showMesh: boolean; showNumbers: boolean; showFills: boolean; showEdges: boolean;
    opacity: number; arrowOpacity: number; volumeOpacity: number; arrowWidth: number;
  };
  legacy?: { label: string; explanation: string; overlays: (side: number) => LegacyOverlays };
};

export type BoardCapture = {
  section?: Pick<ComponentProps<typeof AnalysisViewport>, "view" | "clip" | "discardedNormal" | "cutSegments">;
  overlays?: LegacyOverlays;
  mesh: ImportedObj; layers: EvidenceLayer[]; frame: ReturnType<typeof matchedFrame>; target: HTMLCanvasElement;
};

export function buildCriteriaBoard(rows:ComparisonRow[], unitScale:number, upMode:UpAxisMode, make:CanvasFactory, metrics:CriteriaBoardMetrics) {
  const marks:CriteriaSheet=[];
  const captures:BoardCapture[]=[];
  const measure=make(1,1).getContext("2d")!;
  const white="#efefef", gold="#d6ad4f";
  function text(value:string,x:number,y:number,size:number,color=white) { marks.push({kind:"text",value,x,y,size,color}); }
  function line(x:number,y:number,x2:number,y2:number){marks.push({kind:"line",x,y,x2,y2});}
  function width(s:string,size:number){measure.font=`${size}px Arial`;return measure.measureText(s).width;}
  function wrap(s:string,limit:number,size:number) {
    const lines:string[]=[];let current="";
    for(const word of s.split(/\s+/)){
      if(current&&width(current+" "+word,size)>limit){lines.push(current);current="";}
      current=current?current+" "+word:word;
    }
    if(current)lines.push(current);return lines;
  }
  function centered(value:string,x:number,y:number,size:number,color=white){text(value,x-width(value,size)/2,y,size,color);}
  const columns=VISIBLE_DESCRIPTORS.length;
  const {left,right,top,bottom}=BOARD_GRID;
  const start=164, cellW=(right-start)/columns;
  const notesTop=bottom-31, legendHeight=32;
  line(left,top,right,top);line(left,bottom,right,bottom);line(left,top,left,bottom);
  line(left,top+17,start,top+17);
  for(let c=0;c<=columns;c++)line(start+c*cellW,top,start+c*cellW,bottom);
  line(start,top+17,right,top+17);
  const isometricRow=top+17;
  const imageHeight=(notesTop-legendHeight-isometricRow-49-23)/2;
  const legendTop=isometricRow+49+imageHeight;
  const secondRow=legendTop+legendHeight;
  line(start,secondRow,right,secondRow);
  line(start,secondRow+17,right,secondRow+17);
  centered(metrics.refined ? "REFINED CANDIDATES" : "PUBLISHED FORMULAS",(left+start)/2,top+12,7);
  const band=(bottom-top-17)/columns;
  VISIBLE_DESCRIPTORS.forEach(({id,name},i)=>{
    const y=top+17+i*band, size=6.5;
    if(i)line(left,y,start,y);
    const title=wrap(name.toUpperCase(),start-left-10,size+.6);
    const definition=(metrics.refined ? refinedDefinitions[id] : undefined) ?? descriptorDefinitions[id];
    const body=wrap(definition,start-left-10,size);
    const first=y+(band-(title.length*(size+1.6)+body.length*(size+1.5)))/2+size;
    title.forEach((s,j)=>text(s,left+5,first+j*(size+1.6),size+.6,gold));
    body.forEach((s,j)=>text(s,left+5,first+title.length*(size+1.6)+2+j*(size+1.5),size));
  });
  const ready=rows.filter(r=>r.mesh && r.result?.status==="ready");
  VISIBLE_DESCRIPTORS.forEach(({id,name},index)=>{
    const summary=summaries[id];if(!summary)return;
    const x=start+index*cellW,y=top;
    centered(name.toUpperCase(),x+cellW/2,y+12,9);
    centered("ISOMETRIC VIEW",x+cellW/2,isometricRow+12,7);
    const focus=metrics?.focuses[id] ?? "all";
    const verticalScores=id==="verticallyIntegrated" && !metrics.refined && (focus==="all" || focus==="Score evidence");
    const clearanceOnly=id==="verticallyIntegrated" && (metrics.refined || focus==="Double-height areas");
    const schematicTitles:Partial<Record<ArchDescriptorId,string>>={
      openVolume:"CONTINUOUS SHELTERED SPACE",visuallyConnected:"SAME-FLOOR SIGHTLINES",
      circulationActivated:"MOVEMENT AND GATHERING",verticallyIntegrated:clearanceOnly?"DOUBLE-HEIGHT CLEARANCE":"CONNECTIONS BETWEEN LEVELS",
      centralized:"SAME-FLOOR ORGANIZATION",
    };
    centered("SCHEMATIC · "+schematicTitles[id],x+cellW/2,secondRow+12,7);
    drawCriteriaDiagram(marks,id,x+(cellW-264)/2,secondRow+23,id==="centralized" && !ready.some(row=>Number.isFinite(row.result?.descriptors.find(d=>d.id===id)?.absoluteScore)),width,clearanceOnly,metrics.refined);
    const entries=ready.flatMap(row=>{
      const d=row.result!.descriptors.find(c=>c.id===id);
      if(!d || d.available===false)return [];
      const score=d.absoluteScore;
      if(typeof score!=="number"||!Number.isFinite(score))return [];
      return [{row,d,score,form:{formId:row.slotId,slotId:row.slotId,meshId:row.mesh!.id,filename:row.mesh!.filename,
        geometryRevision:d.evidence?.sourceHash??row.mesh!.id,absoluteScore:score,eligible:true,circulationFeasible:null}}];
    });
    const pair=selectDescriptorExtremes(id,entries.map(e=>e.form));
    const reviewOnly = id === "centralized" && !entries.length;
    const reviewEntries = reviewOnly ? ready.flatMap(row => {
      const d = row.centralizedReview ?? row.result?.descriptors.find(item => item.id === id);
      if (!d) return [];
      return [{ id: row.slotId, row, d, score: null as number | null,
        proposal: d.floorResults?.some(floor => floor.candidates?.some(candidate => candidate.focalStatus === "proposed" || candidate.focalStatus === "confirmed")) ?? false }];
    }) : [];
    const reviewed = selectCentralizedReviewPair(reviewEntries, metrics.active === id ? [metrics.pair[0] ?? null, metrics.pair[1] ?? null] : [null, null]);
    // A comparison tie pick is valid only if it is also an extreme in this board's group.
    const chosen=reviewOnly ? reviewed : [pair.least,pair.most].map((extreme,i)=>{
      const ties=i===0 ? pair.leastTies : pair.mostTies;
      const picked=metrics.active===id ? ties.find(form=>form.formId===metrics.pair[i]) : undefined;
      return entries.find(e=>e.form.formId===(picked??extreme)?.formId);
    });
    const legacy=metrics.active===id && chosen.every((e,i)=>e?.row.slotId===metrics.pair[i]) ? metrics.legacy : undefined;
    const label=legacy?.label ?? (focus==="all" ? "" : focus);
    let explanation=legacy?.explanation || summary;
    if (metrics.refined) explanation = ({
      openVolume: "50% largest 7 ft covered field against 400 ft² and 50% its share of verified covered floor.",
      visuallyConnected: "Experimental. 40% clear same-floor rays, 30% normalized sightline length, 30% connected distinct region pairs.",
      circulationActivated: "Experimental. 40% verified local coverage, 30% space-to-space coverage, 20% reached gathering area, 10% integrated access.",
      verticallyIntegrated: "50% covered clear volume against 6,400 ft³ and 50% double-height share of verified cover. Minimum 16 ft.",
      centralized: "Floor points: 20% focal capacity, 20% floor share, 40% convergence, 20% reachability. Mean over verified floors, including reviewed zeros.",
    } as Partial<Record<ArchDescriptorId, string>>)[id] ?? summary;
    if (id==="centralized" && chosen.some(e=>e?.d.version==="centralized-graph-v1.0.0")) {
      explanation="The network scores higher when one space links many others and lies on the shortest paths between them.";
    }
    let noteSize=6.5, header:string[], note:string[], leading:number;
    do {
      header=label?wrap(label,cellW-14,noteSize+.35):[];
      note=wrap(explanation,cellW-14,noteSize);
      leading=noteSize+1.35;
      if((header.length+note.length)*leading<=bottom-notesTop-10 || noteSize<=3)break;
      noteSize-=.15;
    } while(true);
    const noteY=notesTop+6+noteSize;
    const columnCenter=x+cellW/2;
    header.forEach((s,j)=>centered(s,columnCenter,noteY+j*leading,noteSize+.35,gold));
    note.forEach((s,j)=>centered(s,columnCenter,noteY+(header.length+j)*leading,noteSize));
    const viewW=cellW/2;
    const layersBySide=chosen.map(e=>e && metrics.display.showAnalysis
      ? comparisonLayers(e.d,null,false,
        {...metrics.presentation,componentFocus:focus},metrics.hidden[id])
      : []);
    // Sampling counts belong to individual models. The shared key describes the drawn symbols.
    const sharedKeys=new Map<string,EvidenceLayer>();
    for(const layer of layersBySide.flat()){
      const key=JSON.stringify([boardLayerName(layer),layer.color,legendKind(layer),layer.lineStyle,layer.pointShape]);
      sharedKeys.set(key,layer);
    }
    const keys=[...sharedKeys.values()];
    centered("LEGEND",columnCenter,legendTop+7,5,"#71beda");
    let font=5.4;
    const legendLines=()=>keys.map(k=>wrap(boardLayerName(k),cellW-22,font));
    let rowsOfText=legendLines();
    while(rowsOfText.reduce((height,row)=>height+row.length*(font+1)+1,0)>legendHeight-10 && font>2.5){
      font-=.2;
      rowsOfText=legendLines();
    }
    let legendY=legendTop+9+font;
    keys.forEach((layer,j)=>{
      const [first,...continuation]=rowsOfText[j];
      const keyX=columnCenter-(9+width(first,font))/2;
      marks.push({kind:"key",x:keyX,y:legendY-2.7,color:layer.color,shape:legendKind(layer),style:layer.lineStyle,point:layer.pointShape});
      text(first,keyX+9,legendY,font);
      legendY+=font+1;
      for(const part of continuation){centered(part,columnCenter,legendY,font);legendY+=font+1;}
      legendY+=1;
    });
    if(!keys.length)centered(metrics.display.showAnalysis ? legacy?.label??"No drawn layers" : "Analysis hidden",columnCenter,legendY,font);
    const frame=matchedFrame(chosen.flatMap(e=>e ? [combinedBoundsSpec(e.row.mesh!,unitScale,resolvedUp(e.row.mesh!.upAxis,upMode)).size] : []));
    chosen.forEach((e,i)=>{
      const bx=x+i*viewW+5;
      const modelCenter=x+(i+.5)*viewW;
      centered(reviewOnly ? (i ? "REVIEW MODEL B" : "REVIEW MODEL A") : i?"HIGHEST":"LOWEST",modelCenter,isometricRow+25,4.7,gold);
      if(!e){centered(id==="centralized"?"Pending verified focal review":"Awaiting eligible results",modelCenter,isometricRow+35,6);return;}
      const modelName=e.row.code+"  /  "+fmtName(e.row.mesh!.filename);
      const labelSize=Math.min(6.35,6.35*(viewW-10)/Math.max(1,width(modelName,6.35)));
      centered(modelName,modelCenter,isometricRow+34,labelSize);
      centered(e.score === null ? "Pending verified focal review" : e.score.toFixed(1)+"  /  100",modelCenter,isometricRow+42,5.7,gold);
      const layers=layersBySide[i];
      const parts=verticalScores ? [
        ["Vertical Void Continuity","Void"],["Vertical Visual Connectivity","Views"],
        ["Vertical Circulation","Routes"],["Integrated-Level Distribution","Floors"],
      ].flatMap(([component,caption])=>{
        const value=e.d.components.find(c=>c.name===component)?.contribution;
        return value==null ? [] : [caption+" "+Number(value.toFixed(1))];
      }) : [];
      if(parts.length)centered(parts.join(" · ")+" pts",modelCenter,isometricRow+49,5.3);
      const inset=parts.length ? 7 : 0;
      const w=viewW-10;
      const overlays=legacy?.overlays(i);
      const target=make(960,Math.round(960*(imageHeight-inset)/w));
      marks.push({kind:"image",x:bx,y:isometricRow+45+inset,w,h:imageHeight-inset,image:target});
      captures.push({mesh:e.row.mesh!,layers,frame,target,overlays});
    });
  });
  return {marks,captures};
}
