import type { ComparisonRow } from "./DescriptorComparison";
import { combinedBoundsSpec } from "../lattice/objFidelity";
import { resolvedUp, type UpAxisMode } from "../lattice/types";
import { planeFromOrientation, sectionSegments, specTriangles } from "./meshSection";
import { matchedFrame, worldClippingPlane } from "./analysisViewer";
import { criteriaGroupRows, typology, type BoardCapture, type CriteriaGroup } from "./criteriaBoard";
import { BOARD_GRID, type CriteriaSheet } from "./criteriaSheet";
import { comparisonLayers } from "./comparisonLayers";
import type { ArchDescriptorId } from "./objDescriptorAnalysis";
import { assignComparativeRanks } from "./descriptorRank";
import { VISIBLE_DESCRIPTORS } from "./visibleDescriptors";

export type BoardGroup = Exclude<CriteriaGroup, "All typologies">;

export const TYPOLOGY_PAGE = { width: 7407.36, height: 2160 };

export function buildTypologyBoard(rows: ComparisonRow[], unitScale: number, upMode: UpAxisMode,
  make: (w: number, h: number) => HTMLCanvasElement, rankAcrossGroups = true, group: BoardGroup = "Workspace", descriptorId: ArchDescriptorId = "openVolume", refined = false) {
  const forms = criteriaGroupRows(rows, group).filter(row => row.mesh)
    .map(row => {
      const identified = typology(row);
      const type = identified.id[0] === row.slotId[0] ? identified : { id: row.slotId, name: row.name };
      return { row, type };
    })
    .sort((a,b) => a.type.id.localeCompare(b.type.id) || a.row.code.localeCompare(b.row.code));
  if (!forms.length) throw new Error("Assign a " + group.toLowerCase() + " OBJ in Evaluations to show this board.");
  const marks: CriteriaSheet = [], captures: BoardCapture[] = [];
  const ctx = make(1,1).getContext("2d")!;
  const {left,right,top,bottom} = BOARD_GRID;
  const headerEnd = top + 25, chartTop = top + 271;
  const column = (right - left) / forms.length;
  const cyan = "#1293c2", white = "#f0f0ef", muted = "#b3bdc1";
  function text(value: string, x: number, y: number, size: number, color = white) {
    marks.push({kind:"text",value,x,y,size,color});
  }
  function measure(value: string, size: number) { ctx.font = size + "px Arial"; return ctx.measureText(value).width; }
  function center(value: string, x: number, y: number, size: number, color = white) {
    const fitted = Math.min(size, size * (column - 16) / Math.max(1, measure(value,size)));
    text(value,x-measure(value,fitted)/2,y,fitted,color);
  }
  function panelHeading(label: string, centerX: number, panelTop: number) {
    center(label,centerX,panelTop+12,7,"#efefef");
  }
  function line(x: number,y: number,x2: number,y2: number) { marks.push({kind:"line",x,y,x2,y2}); }
  function bar(x: number,y: number,w: number,h: number,fill: string) {
    marks.push({kind:"path",points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],closed:true,fill,weight:0});
  }
  line(left,top,right,top); line(left,headerEnd,right,headerEnd); line(left,bottom,right,bottom);
  line(right,top,right,bottom); line(left,chartTop,right,chartTop);
  const cohort=(rankAcrossGroups ? rows.filter(row=>row.mesh && /^[GOL][1-5]$/.test(row.slotId)) : forms.map(({row})=>row))
    .filter(row=>row.result?.status==="ready");
  // Rank copies so switching the board scope cannot change the session's evaluations.
  const ranks = new Map(VISIBLE_DESCRIPTORS.map(({id}) => {
    const forms = cohort.flatMap(row => {
      const d = row.result?.descriptors.find(item => item.id === id);
      if (!d || d.available === false || !Number.isFinite(d.absoluteScore)) return [];
      return [{ formId: row.slotId, descriptors: [{...d}] }];
    });
    assignComparativeRanks(forms);
    return [id, new Map(forms.map(form => [form.formId,form.descriptors[0]]))] as const;
  }));
  forms.forEach(({row,type},i) => {
    const mesh=row.mesh!;
    const x=left+i*column, mid=x+column/2;
    line(x,top,x,bottom);
    center(type.name.toUpperCase(),mid,top+17,10);
    function viewPanel(label:string,centerX:number,panelWidth:number,panelTop:number,panelBottom:number) {
      const topY=panelTop+18;
      const h=panelBottom-topY-6, w=Math.min(panelWidth-12,h*3);
      const target=make(1024,Math.round(1024*h/w));
      marks.push({kind:"image",x:centerX-w/2,y:topY,w,h,image:target});
      panelHeading(label,centerX,panelTop);
      return target;
    }
    const up=resolvedUp(mesh.upAxis,upMode);
    const bounds=combinedBoundsSpec(mesh,unitScale,up);
    const view=bounds.size[0]>=bounds.size[1] ? "section-y" : "section-x";
    const plane=planeFromOrientation(view,bounds.center);
    const cutSegments=sectionSegments(specTriangles(mesh,unitScale,up),plane);
    const frame=matchedFrame([bounds.size]);
    const evidence = comparisonLayers(row.result?.descriptors.find(d => d.id === descriptorId), null, false, {});
    captures.push({mesh,target:viewPanel("ISOMETRIC VIEW",mid,column,headerEnd,chartTop),layers:evidence,frame});
    captures.push({mesh,target:viewPanel("SECTION VIEW",x+column/4,column/2,chartTop,bottom),layers:evidence,frame,section:{
      view,clip:worldClippingPlane(plane,bounds.anchor,view),discardedNormal:plane.normal,cutSegments,
    }});
    const rankLeft=mid+8, rankRight=x+column-8;
    panelHeading(refined && descriptorId === "centralized" ? "CENTRALIZED · VERIFIED FLOOR MEAN" : refined ? "REFINED CANDIDATE RANKINGS" : "PUBLISHED RANKINGS",(rankLeft+rankRight)/2,chartTop);
    const rowHeight=(bottom-chartTop-18)/VISIBLE_DESCRIPTORS.length;
    VISIBLE_DESCRIPTORS.forEach(({id,name},j)=>{
      const y=chartTop+18+j*rowHeight;
      const ranked=ranks.get(id)?.get(row.slotId);
      const rank=ranked?.comparativeRank, count=ranked?.cohortSize;
      text(name.toUpperCase(),rankLeft,y+6,6.5,muted);
      if(!rank || !count) {
        const status=id==="centralized" ? "PENDING" : "HELD / N/A";
        text(status,rankRight-measure(status,8),y+6,8);
      }
      const maxRank=rankAcrossGroups ? count : 5;
      const endpointSpace=measure(String(maxRank ?? 1),8)+4;
      const trackX=rankLeft+endpointSpace, trackY=y+10, trackWidth=rankRight-rankLeft-2*endpointSpace, trackHeight=5;
      const labelY=trackY+trackHeight+10;
      if(maxRank) center("1",trackX,labelY,8);
      if(maxRank && maxRank>1) center(String(maxRank),trackX+trackWidth,labelY,8);
      bar(trackX-.45,trackY-.45,trackWidth+.9,trackHeight+.9,"#748188");
      marks.push({kind:"gradient",x:trackX,y:trackY,w:trackWidth,h:trackHeight,from:cyan,to:"#101518"});
      if(rank && count && maxRank) {
        const position=(place:number) => trackX+(place-1)*trackWidth/Math.max(1,maxRank-1);
        for(let place=1;place<=maxRank;place++) bar(position(place)-.35,trackY+trackHeight+.5,.7,1.7,muted);
        bar(position(rank)-1.25,trackY-2,2.5,trackHeight+4,"#ffffff");
      }
    });
  });
  return {marks,captures};
}
