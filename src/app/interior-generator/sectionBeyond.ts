import { fileToSpec, UNIT_TO_FEET } from "@/components/lattice/types";
import type { StoredForm } from "@/components/hybrid/hybrid.worker";
import { layers, type Layer, type Sheet } from "./walls";

// Orthographic hidden-surface rendering. Positive depth is behind the cut.
// Section A has +Y to the right and looks toward -X; B looks toward +Y.
export function sectionBeyond(sheet: Sheet, form: StoredForm) {
  if (sheet.axis === "plan") return;
  const { mesh, up, unit } = form;
  const scale = UNIT_TO_FEET[unit];
  const projected = new Float64Array(mesh.positions.length);
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (let i = 0; i < projected.length; i += 3) {
    const [x,y,z] = fileToSpec(mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2],up);
    const u = (sheet.axis === "x" ? y : x)*scale, v = z*scale;
    projected[i] = u;
    projected[i+1] = v;
    projected[i+2] = sheet.axis === "x" ? sheet.station-x*scale : y*scale-sheet.station;
    left = Math.min(left,u); right = Math.max(right,u);
    bottom = Math.min(bottom,v); top = Math.max(top,v);
  }
  if (!(right > left && top > bottom)) return;
  const resolution = Math.min(40, 1600/Math.max(right-left,top-bottom));
  const width = Math.max(1,Math.ceil((right-left)*resolution));
  const height = Math.max(1,Math.ceil((top-bottom)*resolution));
  for (let i=0; i<projected.length; i+=3) {
    projected[i] = (projected[i]-left)*width/(right-left);
    projected[i+1] = (top-projected[i+1])*height/(top-bottom);
  }
  const depths = new Float32Array(width*height).fill(Infinity);
  const pixels = new Uint8ClampedArray(width*height*4);
  function triangle(a: number, b: number, c: number, color: number) {
    const ax=projected[a], ay=projected[a+1], az=projected[a+2];
    const bx=projected[b], by=projected[b+1], bz=projected[b+2];
    const cx=projected[c], cy=projected[c+1], cz=projected[c+2];
    if (Math.max(az,bz,cz) <= 0) return;
    const area = (bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
    if (Math.abs(area)<1e-8) return;
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)), x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)), y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5));
    for (let row=y0;row<=y1;row++) for (let col=x0;col<=x1;col++) {
      const x=col+.5-ax, y=row+.5-ay;
      const u=(x*(cy-ay)-y*(cx-ax))/area, v=((bx-ax)*y-(by-ay)*x)/area;
      if (u<0 || v<0 || u+v>1) continue;
      const depth=az+u*(bz-az)+v*(cz-az), pixel=row*width+col;
      if (depth<=0 || depth>=depths[pixel]) continue;
      depths[pixel]=depth;
      const offset=pixel*4;
      pixels[offset]=color>>16; pixels[offset+1]=(color>>8)&255;
      pixels[offset+2]=color&255; pixels[offset+3]=255;
    }
  }
  for (const group of mesh.groups) {
    const material = layers[group.name as Layer];
    if (!material) continue;
    const color = parseInt(material.color.slice(1),16);
    for (let i=group.faceStart; i<group.faceStart+group.faceCount; i++) {
      const vertices=mesh.faces[i].vertices;
      for(let j=1;j<vertices.length-1;j++) triangle(vertices[0]*3,vertices[j]*3,vertices[j+1]*3,color);
    }
  }
  return { left, right, top, bottom, width, height, pixels };
}
