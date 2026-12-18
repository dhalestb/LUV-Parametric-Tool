import type { HybridProof } from '../presentationGraphics';
import { proofSlots } from './hybridSlots';
import { hybridRuleDiagram } from './hybridRuleDiagram';

const boardWidth = 1200;
export const rulesPngWidth = 7407;
const gold = '#D6AD4F', white = '#F7F6F5', muted = '#CFD0CF';

function element<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function imageData(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function drawHybridRules(proofs: HybridProof[]) {
  // The Lobby Proofs sheet is 4096 × 1182, with its title set at 1.05% of the sheet width.
  const height = boardWidth * 1182 / 4096;
  const column = boardWidth / proofSlots.length, inset = 9, content = column - 2 * inset;
  const svg = element('svg', { width: '100%', height: '100%', display: 'block', viewBox: '0 0 ' + boardWidth + ' ' + height,
    'font-family': 'Arial, sans-serif', role: 'group', 'aria-label': 'Hybrid Graphic Rules' });
  svg.append(element('rect', { width: boardWidth, height, fill: '#000' }));
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('Could not measure the rule text.');
  function label(parent: SVGElement, value: string, x: number, y: number, size: number, fill: string, weight = 400) {
    const text = element('text', { x, y, 'font-size': size, fill, 'font-weight': weight });
    text.textContent = value;
    parent.append(text);
    return text;
  }
  function wrapped(parent: SVGElement, value: string, x: number, y: number, size: number, width: number, fill: string, weight = 400) {
    measure!.font = weight + ' ' + size + 'px Arial';
    let row = '';
    for (const word of value.split(/\s+/)) {
      const next = row ? row + ' ' + word : word;
      if (row && measure!.measureText(next).width > width) {
        label(parent, row, x, y, size, fill, weight);
        y += size * 1.23;
        row = word;
      } else row = next;
    }
    if (row) label(parent, row, x, y, size, fill, weight);
    return y + size * 1.23;
  }
  const title = label(svg, 'HYBRID ', inset, 17, boardWidth * .0105, gold, 700);
  title.setAttribute('letter-spacing', '.08em');
  const subtitle = element('tspan', { fill: white });
  subtitle.textContent = 'GRAPHIC RULES';
  title.append(subtitle);
  for (const [index, slot] of proofSlots.entries()) {
    const left = column * index, x = left + inset;
    if (index) svg.append(element('rect', { x: left, y: 24, width: .65, height: height - 24, fill: '#858585' }));
    label(svg, slot.label.toUpperCase(), x, 39, 10.2, white);
    svg.append(element('rect', { x, y: 45, width: content, height: .6, fill: '#858585' }));
    const proof = proofs.find(item => item.slot === slot.id);
    if (!proof) { label(svg, 'No saved form in this slot', x, 61, 6, muted); continue; }
    label(svg, 'ARCHITECTURAL FORM', x, 54, 4.3, gold);
    const isoHeight = 98, isoWidth = isoHeight * 5 / 3;
    const iso = element('svg', { x: x + (content - isoWidth) / 2, y: 54, width: isoWidth, height: isoHeight,
      viewBox: '0 0 500 300', overflow: 'hidden' });
    iso.append(element('image', { href: await imageData(proof.image), width: 1000, height: 300 }));
    svg.append(iso);
    label(svg, proof.name, x, 155, 4.5, muted);
    label(svg, 'GENERATION RULE DIAGRAMS', x, 166, 4.3, gold);
    const rules = proof.ruleset?.rules ?? [];
    if (!rules.length) label(svg, 'No saved rules available.', x, 179, 6, muted);
    const cellWidth = content / 2, top = 170;
    const rowHeight = (height - top - 5) / Math.max(4, Math.ceil(rules.length / 2));
    for (const [i, rule] of rules.entries()) {
      const cell = element('svg', { x: x + (i % 2) * cellWidth, y: top + Math.floor(i / 2) * rowHeight,
        width: cellWidth - 2, height: rowHeight - 1, preserveAspectRatio: 'xMinYMid meet' });
      const glyph = hybridRuleDiagram(rule, 0, 0);
      glyph.setAttribute('width', '44');
      glyph.setAttribute('height', '40');
      cell.append(glyph);
      const tx = 45, tw = cellWidth - tx - 3;
      const captionY = wrapped(cell, rule.label, tx, 8, 5.5, tw, '#a5d7e5', 600);
      const bottom = wrapped(cell, rule.sources.join(' · '), tx, captionY + 1, 6.4, tw, white);
      cell.setAttribute('viewBox', '0 0 ' + (cellWidth - 2) + ' ' + Math.max(40, rowHeight - 1, bottom));
      svg.append(cell);
    }
  }
  return svg;
}

export async function exportRulesPng(svg: SVGSVGElement) {
  const canvas = document.createElement('canvas');
  canvas.width = rulesPngWidth;
  canvas.height = 2160;
  const source = svg.cloneNode(true) as SVGSVGElement;
  source.setAttribute('width', String(canvas.width));
  source.setAttribute('height', String(canvas.height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(source)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not export Hybrid Rules.');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
  } finally { URL.revokeObjectURL(url); }
}
