// Assignment 4, Descriptor Evaluation.indd. Dimensions and margins are in points.
export const PAGE = { width: 7407, height: 2160 };
export const BOARD_GRID = { left: 20, right: 1584, top: 20, bottom: 446 };
const margins = { top: 2.5 * 72, bottom: 1.25 * 72, side: 72 };
// Include the outside half of the grid stroke in the fitted artwork.
const artwork = { x: BOARD_GRID.left - 1, y: BOARD_GRID.top - 1,
  width: BOARD_GRID.right - BOARD_GRID.left + 2, height: BOARD_GRID.bottom - BOARD_GRID.top + 2 };
function placement(page: typeof PAGE) {
  const availableHeight = page.height - margins.top - margins.bottom;
  const scale = Math.min((page.width - 2 * margins.side) / artwork.width, availableHeight / artwork.height);
  const offsetX = (page.width - artwork.width * scale) / 2 - artwork.x * scale;
  const offsetY = margins.top + (availableHeight - artwork.height * scale) / 2 - artwork.y * scale;
  return {scale,offsetX,offsetY};
}
type Mark =
  | { kind: "gradient"; x: number; y: number; w: number; h: number; from: string; to: string }
  | { kind: "path"; points: [number,number][]; closed: boolean; fill?: string; stroke?: string; weight: number }
  | { kind: "line"; x: number; y: number; x2: number; y2: number }
  | { kind: "text"; x: number; y: number; size: number; color: string; value: string }
  | { kind: "key"; x:number; y:number; color:string; shape:"patch"|"line"|"point"; style:"dotted"|"dashed"|"solid"; point?:"square"|"diamond"|"circle" }
  | { kind: "image"; x: number; y: number; w: number; h: number; image: HTMLCanvasElement };

export type CriteriaSheet = Mark[];
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = (n: number) => Number(n.toFixed(4));
function symbol(m:Extract<Mark,{kind:"key"}>) {
  const paths:number[][][]=[];
  if(m.shape==="patch")paths.push([[0,0],[6,0],[6,3],[0,3]]);
  else if(m.shape==="point"){
    if(m.point==="square")paths.push([[1.5,0],[4.5,0],[4.5,3],[1.5,3]]);
    else {
      const sides=m.point==="diamond"?4:16;
      paths.push(Array.from({length:sides},(_,i)=>[3+1.65*Math.cos(i*2*Math.PI/sides),1.5+1.65*Math.sin(i*2*Math.PI/sides)]));
    }
  }else{
    const dash=m.style==="solid"?6:m.style==="dotted"?.7:2.3;
    for(let x=0;x<6;x+=dash+1)paths.push([[x,1],[Math.min(x+dash,6),1],[Math.min(x+dash,6),2],[x,2]]);
  }
  return paths.map(path=>path.map(([dx,dy])=>[num(m.x+dx),num(m.y+dy)]));
}
export function sheetSvg(marks: CriteriaSheet, page = PAGE) {
  const {scale,offsetX,offsetY}=placement(page);
  const gradients = new Map<string,string>();
  const body = marks.map(m => {
    if (m.kind === "gradient") {
      const id = "scale-" + m.from.slice(1) + "-" + m.to.slice(1);
      gradients.set(id, `<linearGradient id="${id}"><stop stop-color="${m.from}"/><stop offset="1" stop-color="${m.to}"/></linearGradient>`);
      return `<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" fill="url(#${id})"/>`;
    }
    if(m.kind==="path")return `<path d="M ${m.points.map(p=>p.map(num).join(" ")).join(" L ")}${m.closed?" Z":""}" fill="${m.fill??"none"}" stroke="${m.stroke??"none"}" stroke-width="${m.weight}"/>`;
    if (m.kind === "key") return symbol(m).map(points=>`<polygon points="${points.map(p=>p.join(",")).join(" ")}" fill="${m.color}"/>`).join("");
    if (m.kind === "line") return `<line x1="${m.x}" y1="${m.y}" x2="${m.x2}" y2="${m.y2}" stroke="#dedede" stroke-width=".55"/>`;
    if (m.kind === "text") return `<text x="${m.x}" y="${m.y}" font-family="Arial,Helvetica,sans-serif" font-size="${m.size}" fill="${m.color}">${esc(m.value)}</text>`;
    return `<image x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" href="${m.image.toDataURL("image/jpeg", .96)}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(page.width)}" height="${Math.round(page.height)}" viewBox="0 0 ${page.width} ${page.height}"><defs>${[...gradients.values()].join("")}</defs><g transform="translate(${offsetX} ${offsetY}) scale(${scale})"><rect x="${artwork.x}" y="${artwork.y}" width="${artwork.width}" height="${artwork.height}" fill="black"/>${body.join("")}</g></svg>`;
}

// PDF coordinates below are in reference-layout units with a top-left origin.
// Type, rules and page bounds stay vector. Only the isometric views are images.
export function sheetPdf(marks: CriteriaSheet, page = PAGE): Blob {
  const {scale,offsetX,offsetY}=placement(page);
  const enc = new TextEncoder();
  const obj: BlobPart[] = [];
  const add = (part: BlobPart) => obj.push(part);
  const stream = (dict: string, data: Blob) => new Blob([`<< ${dict} /Length ${data.size} >>\nstream\n`, data, "\nendstream"]);
  const refs: string[] = [];
  const shadings = new Map<string,number>();
  const pdfRgb = (hex: string) => [1,3,5].map(i => num(parseInt(hex.slice(i,i+2),16)/255)).join(" ");
  const ops = [`q ${scale} 0 0 -${scale} ${offsetX} ${page.height - offsetY} cm 0 g ${artwork.x} ${artwork.y} ${artwork.width} ${artwork.height} re f`];
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  add(""); // resolved after the image resources are known
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  for (const m of marks) {
    if (m.kind === "image") {
      const bytes = Uint8Array.from(atob(m.image.toDataURL("image/jpeg", .96).split(",")[1]), c => c.charCodeAt(0));
      const id = add(stream(`/Type /XObject /Subtype /Image /Width ${m.image.width} /Height ${m.image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, new Blob([bytes])));
      refs.push(`/I${id} ${id} 0 R`);
      ops.push(`q ${m.w} 0 0 -${m.h} ${m.x} ${m.y + m.h} cm /I${id} Do Q`);
    } else if (m.kind === "gradient") {
      const key = m.from + m.to;
      let id = shadings.get(key);
      if (id === undefined) {
        id = add(`<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [0 0 1 0] /Function << /FunctionType 2 /Domain [0 1] /C0 [${pdfRgb(m.from)}] /C1 [${pdfRgb(m.to)}] /N 1 >> /Extend [true true] >>`);
        shadings.set(key,id);
      }
      ops.push(`q ${m.w} 0 0 ${m.h} ${m.x} ${m.y} cm 0 0 1 1 re W n /G${id} sh Q`);
    } else if (m.kind === "path") {
      ops.push("q", `${m.weight} w`);
      if(m.fill)ops.push(pdfRgb(m.fill)+" rg");
      if(m.stroke)ops.push(pdfRgb(m.stroke)+" RG");
      ops.push(m.points.map(([x,y],i)=>`${num(x)} ${num(y)} ${i?"l":"m"}`).join(" "));
      if(m.closed)ops.push("h");
      ops.push(m.fill ? (m.stroke?"B":"f") : "S", "Q");
    } else if (m.kind === "line") {
      ops.push(`0.87 G 0.55 w ${m.x} ${m.y} m ${m.x2} ${m.y2} l S`);
    } else if(m.kind==="key"){
      const rgb=[1,3,5].map(i=>num(parseInt(m.color.slice(i,i+2),16)/255)).join(" ");
      for(const points of symbol(m))ops.push(rgb+" rg "+points.map((p,i)=>p.join(" ")+(i?" l":" m")).join(" ")+" h f");
    } else {
      const rgb = [1,3,5].map(i => num(parseInt(m.color.slice(i,i+2),16)/255)).join(" ");
      const literal = Array.from(m.value, ch => {
        const code = ch.charCodeAt(0);
        if (code > 126) return code <= 255 ? "\\" + code.toString(8).padStart(3, "0") : "-";
        return /[()\\]/.test(ch) ? "\\" + ch : ch;
      }).join("");
      ops.push(`${rgb} rg BT /F  ${m.size} Tf 1 0 0 -1 ${num(m.x)} ${num(m.y)} Tm (${literal}) Tj ET`);
    }
  }
  const content = add(stream("", new Blob([ops.join("\n"), "\nQ"])));
  const shadingRefs = [...shadings.values()].map(id => `/G${id} ${id} 0 R`).join(" ");
  obj[2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F 4 0 R >> /XObject << ${refs.join(" ")} >> /Shading << ${shadingRefs} >> >> /Contents ${content} 0 R >>`;
  const parts: BlobPart[] = ["%PDF-1.4\n"];
  const offsets = [0];
  let offset = enc.encode("%PDF-1.4\n").length;
  obj.forEach((value, i) => {
    offsets.push(offset);
    const object = new Blob([`${i+1} 0 obj\n`, value, "\nendobj\n"]);
    parts.push(object);
    offset += object.size;
  });
  parts.push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`, ...offsets.slice(1).map(n => String(n).padStart(10,"0")+" 00000 n \n"),
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
