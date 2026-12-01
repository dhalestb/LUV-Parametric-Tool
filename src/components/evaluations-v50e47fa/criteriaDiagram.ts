import type { ArchDescriptorId } from "./objDescriptorAnalysis";
import type { CriteriaSheet } from "./criteriaSheet";

type Point = [number, number];
const cyan="#1293c2", gold="#d6ad4f", wall="#dedede", floor="#464a4d";
const surroundingFloor="#26576a";
type LegendEntry = [symbol:"area"|"point"|"arrow"|"dimension", color:string, caption:string];

// All five schematics use the same 264-unit drawing grid.
export function drawCriteriaDiagram(sheet:CriteriaSheet, descriptor:ArchDescriptorId, x:number, y:number, provisional:boolean, textWidth:(s:string,size:number)=>number, clearanceOnly=false, refined=false) {
  function path(points:Point[], stroke?:string, fill?:string, weight=1.5) {
    sheet.push({kind:"path",points:points.map(([dx,dy])=>[x+dx,y+dy]),closed:!!fill,fill,stroke,weight});
  }
  function box(left:number,top:number,w:number,h:number,fill:string,stroke?:string) {
    path([[left,top],[left+w,top],[left+w,top+h],[left,top+h]],stroke,fill);
  }
  function dot(cx:number,cy:number,r:number,color:string) {
    path(Array.from({length:24},(_,i)=>[cx+r*Math.cos(i*Math.PI/12),cy+r*Math.sin(i*Math.PI/12)]),undefined,color);
  }
  function label(value:string,dx:number,dy:number,color=wall,size=7) {
    sheet.push({kind:"text",value,x:x+dx,y:y+dy,size,color});
  }
  function arrow(from:Point,to:Point,color:string) {
    path([from,to],color);
    const a=Math.atan2(to[1]-from[1],to[0]-from[0]);
    const wing=(turn:number):Point=>[to[0]-6*Math.cos(a+turn),to[1]-6*Math.sin(a+turn)];
    path([to,wing(.45),wing(-.45)],undefined,color);
  }
  function legend(...entries:LegendEntry[]) {
    const size=6, gap=10, baseline=135;
    const widths=entries.map(([, , caption])=>14+textWidth(caption,size));
    const total=widths.reduce((sum,w)=>sum+w,0)+gap*(entries.length-1);
    let left=(264-total)/2;
    const heading="DIAGRAM LEGEND";
    label(heading,(264-textWidth(heading,5))/2,125,"#71beda",5);
    entries.forEach(([symbol,color,caption],i)=>{
      const cy=baseline-2;
      if(symbol==="area")box(left,cy-2.5,10,5,color);
      if(symbol==="point")dot(left+5,cy,2.8,color);
      if(symbol==="arrow")arrow([left,cy],[left+10,cy],color);
      if(symbol==="dimension"){
        path([[left,cy],[left+10,cy]],color,undefined,1);
        for(const dx of [left,left+10])path([[dx,cy-2],[dx,cy+2]],color,undefined,1);
      }
      label(caption,left+14,baseline,wall,size);
      left+=widths[i]+gap;
    });
  }
  switch(descriptor){
    case "openVolume":
      box(9,18,112,79,floor,wall);
      box(15,24,71,67,cyan);
      path([[92,18],[92,61]],wall);
      path([[92,78],[92,97]],wall);
      label("10 ft clear",30,53);
      path([[19,60],[82,60]],wall,undefined,1);
      for(const dx of [19,82])path([[dx,57],[dx,63]],wall);
      box(143,18,112,79,"#141719",wall);
      box(145,55,72,40,cyan);
      path([[218,47],[255,47]],wall,undefined,3);
      path([[226,55],[226,95]],gold,undefined,1);
      for(const dy of [55,95])path([[223,dy],[229,dy]],gold);
      label("7 ft",231,78,gold);
      label("PLAN",54,110); label("SECTION",183,110);
      legend(["area",cyan,"Qualifying field"],["dimension",gold,"Clear height"]);
      break;
    case "visuallyConnected":
      box(14,16,236,85,floor,wall);
      box(89,17,85,83,cyan);
      for(const dx of [88,175]){
        path([[dx,16],[dx,49]],wall,undefined,2);
        path([[dx,75],[dx,101]],wall,undefined,2);
      }
      label("Strongest region",104,32);
      arrow([132,62],[51,62],gold); arrow([132,62],[214,62],gold);
      dot(132,62,3.5,gold);
      label("Viewpoint",115,77);
      label("Gathering",22,51); label("Gathering",204,51);
      legend(["area",cyan,"Strongest region"],["point",gold,"Viewpoint"],["arrow",gold,"Sightline"]);
      break;
    case "circulationActivated":
      path([[11,45],[60,45],[60,19],[117,19],[117,45],[155,45],[155,24],[249,24],[249,103],[11,103]],wall,floor);
      if (refined) {
        box(189,34,53,58,gold);
        path([[23,78],[91,78],[135,61]],cyan);
        arrow([135,61],[206,61],cyan);
        arrow([174,90],[215,77],cyan);
        label("Gathering with verified access",132,15,cyan);
        legend(["area",gold,"Reached gathering"],["arrow",cyan,"Source-checked local approach"]);
        break;
      }
      path([[22,78],[83,78],[124,61],[190,61]],gold);
      arrow([190,61],[238,90],gold);
      for(const [cx,cy] of [[84,38],[145,85],[206,39]] as Point[])dot(cx,cy,6,cyan);
      label("Gathering spot",161,14,cyan); label("Movement spine",26,92,gold);
      legend(["arrow",gold,"Movement spine"],["point",cyan,"Potential gathering spot"]);
      break;
    case "verticallyIntegrated":
      if(!clearanceOnly){
        box(18,14,228,90,"#151819",wall);
        for(const yFloor of [56,99]){
          box(19,yFloor,64,4,surroundingFloor,wall);
          box(173,yFloor,72,4,surroundingFloor,wall);
        }
        box(84,99,88,4,cyan);
        arrow([68,46],[184,91],gold);
        path([[183,99],[183,90],[194,90],[194,81],[205,81],[205,72],[216,72],[216,63],[227,63],[227,56]],cyan,undefined,2);
        label("Joined floors",26,30);
        label("Shared void",100,39);
        label("SECTION",18,117);
        legend(["area",cyan,"Void footprint"],["arrow",gold,"Sightline"],["area",surroundingFloor,"Joined floors"]);
        label("Level route",198,43,cyan);
        break;
      }
      box(18,14,228,90,"#151819",wall);
      box(99,15,76,88,cyan);
      path([[18,59],[99,59]],wall,undefined,3);
      path([[175,59],[246,59]],wall,undefined,3);
      path([[131,19],[131,99]],gold,undefined,1);
      for(const dy of [19,99])path([[127,dy],[135,dy]],gold);
      label("16 ft",138,58); label("or more",138,68);
      label("Clear air",103,117); label("SECTION",18,117);
      legend(["area",cyan,"Double-height space"],["dimension",gold,"Clear height"]);
      break;
    case "centralized":
      box(13,17,238,83,floor,wall);
      box(20,24,54,69,surroundingFloor); box(190,24,54,69,surroundingFloor);
      for(const dx of [78,186]){
        path([[dx,17],[dx,48]],wall,undefined,2);
        path([[dx,71],[dx,100]],wall,undefined,2);
      }
      box(98,37,68,46,provisional ? cyan : gold);
      label("Focal space",112,62,"#171717",8);
      if (provisional) {
        for (const x of [42,52,62,72,82,177,187,197,207,217]) path([[x,59],[x+5,59]],cyan);
      } else {
        arrow([42,59],[95,59],cyan); arrow([224,59],[169,59],cyan);
      }
      label(provisional?"Proposed footprint · review required":"Verified same-floor approaches to the focal space",46,115);
      legend(["area",provisional ? cyan : gold,provisional ? "Proposed footprint" : "Confirmed focal space"],["arrow",cyan,provisional ? "Potential approach" : "Verified approach"],["area",surroundingFloor,"Surrounding floor"]);
      break;
  }
}
