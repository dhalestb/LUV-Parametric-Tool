"use client";

import { useEffect, useMemo, useState } from "react";
import { layers, type Sheet } from "./walls";
import type { StoredForm } from "@/components/hybrid/hybrid.worker";
import { sectionBeyond } from "./sectionBeyond";

function drawingMarkup(sheet:Sheet, sections:Sheet[], form: StoredForm) {
  const all=sheet.paths.flatMap(p=>p.rings.flat());
  const beyond = sectionBeyond(sheet, form);
  if (beyond) all.push([beyond.left,beyond.bottom],[beyond.right,beyond.top]);
  if(!all.length)return "";
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const [x,y] of all) {left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);}
  // SVG uses 96 user units per physical inch. Twelve units per model foot
  // therefore print at one eighth inch per foot at actual size.
  const scale=12;
  const visibleLayers = Object.entries(layers).filter(([key]) => sheet.paths.some(path => path.layer === key));
  const legendSpacing = 145;
  const width=Math.max(760,(right-left)*scale+90,48+visibleLayers.length*legendSpacing);
  const height=Math.max(400,(top-bottom)*scale+150);
  const x=(n:number)=>width/2+(n-(left+right)/2)*scale;
  const y=(n:number)=>(height-24)/2-(n-(top+bottom)/2)*scale;
  const paths=sheet.paths.map(p=>{
    const data=p.rings.map(r=>r.map(([a,b],i)=>(i?"L":"M")+x(a).toFixed(2)+" "+y(b).toFixed(2)).join(" ")+"Z").join(" ");
    const color = layers[p.layer].color;
    const style = p.projection === "below" ? ' fill-opacity=".18" stroke="'+color+'" stroke-dasharray="3 2"'
      : p.projection === "above" ? ' fill-opacity=".55" stroke="'+color+'"' : "";
    return '<path fill="'+color+'"'+style+' d="'+data+'" fill-rule="evenodd"/>';
  });
  if (beyond) {
    const canvas = document.createElement("canvas");
    canvas.width = beyond.width;
    canvas.height = beyond.height;
    const context = canvas.getContext("2d");
    if (context) {
      context.putImageData(new ImageData(beyond.pixels,beyond.width,beyond.height),0,0);
      paths.unshift('<image opacity="0.5" preserveAspectRatio="none" x="'+x(beyond.left)+'" y="'+y(beyond.top)+'" width="'+((beyond.right-beyond.left)*scale)+'" height="'+((beyond.top-beyond.bottom)*scale)+'" href="'+canvas.toDataURL("image/png")+'"/>');
    }
  }
  if(sheet.axis==="plan") for(const section of sections.filter(s=>s.axis!=="plan")) {
    const across=section.axis==="x", pos=section.station;
    if(pos<(across?left:bottom)||pos>(across?right:top))continue;
    const x1=across?x(pos):x(left)-8,y1=across?y(top)-8:y(pos);
    const x2=across?x(pos):x(right)+8,y2=across?y(bottom)+8:y(pos);
    const marker = section.title === "Exit stair section C–C" ? "C" : across ? "A" : "B";
    paths.push('<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="#637a76" stroke-dasharray="5 4"/><text x="'+(x1-7)+'" y="'+(y1-2)+'" fill="#37554d">'+marker+'</text>');
  }
  const maximum=Math.min(100,100/scale);
  const power=10**Math.floor(Math.log10(maximum));
  const bar=([5,2,1].find(n=>n*power<=maximum)??1)*power;
  const legend=visibleLayers.map(([,layer],i)=>'<rect x="'+(24+i*legendSpacing)+'" y="'+(height-27)+'" width="10" height="10" fill="'+layer.color+'"/><text x="'+(38+i*legendSpacing)+'" y="'+(height-18)+'">'+layer.label+'</text>').join("");
  if (sheet.paths.some(p=>p.projection)) paths.push('<text x="'+(width-24)+'" y="'+(height-49)+'" text-anchor="end">Stair treads within 4 ft of floor · solid above · dashed below</text>');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" width="'+width/96+'in" height="'+height/96+'in" font-family="Arial,sans-serif" font-size="12" fill="#263238"><rect width="100%" height="100%" fill="#f8f7f2"/><text x="24" y="28" font-size="18" font-weight="bold">'+sheet.title+'</text><text x="'+(width-24)+'" y="28" text-anchor="end">'+sheet.cut+'</text>'+paths.join("")+'<path d="M24 '+(height-50)+'v-4h'+bar*scale+'v4" stroke="#263238" fill="none"/><text x="'+(32+bar*scale)+'" y="'+(height-49)+'">'+Number(bar.toPrecision(3))+' ft · ⅛″ = 1′</text>'+legend+'</svg>';
}

export default function Drawings({ sheets, form }: {sheets:Sheet[]; form:StoredForm}) {
  const filename = form.mesh.filename;
  const [index,setIndex]=useState(0);
  const sheet=sheets[index]??sheets[0];
  const svg=useMemo(()=>drawingMarkup(sheet,sheets,form),[sheet,sheets,form]);
  const [url,setUrl]=useState("");
  useEffect(()=>{
    if(!svg){setUrl("");return;}
    const link=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
    setUrl(link);
    return ()=>URL.revokeObjectURL(link);
  },[svg]);
  return <section className="mt-4 space-y-2 border-t border-[var(--line)] pt-3">
    <h4 className="font-semibold">Floor plans and sections</h4>
    <label className="flex items-center gap-2 text-sm">Drawing <select className="rounded border border-[var(--line)] bg-[var(--panel-soft)] p-1" value={index} onChange={e=>setIndex(Number(e.target.value))}>
      {sheets.map((s,i)=><option key={s.title} value={i}>{s.title}</option>)}
    </select></label>
    {url ? <><img style={{height:"auto"}} className="w-full" src={url} alt={sheet.title+" at "+sheet.cut}/><a className="text-sm underline" href={url} download={filename.replace(/\.obj$/i,"")+"-"+sheet.title+".svg"}>Download drawing as SVG</a><p className="text-xs text-[var(--muted)]">Print at 100% for ⅛ inch = 1 foot.</p></> : <p>No wall intersects this cut.</p>}
  </section>;
}
