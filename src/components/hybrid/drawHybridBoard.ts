import type { HybridProof } from '../presentationGraphics';
import { proofSlots } from './hybridSlots';

const gold = '#D6AD4F', white = '#F7F6F5', muted = '#B8BBB9';
export async function drawHybridBoard(proofs: HybridProof[]) {
  const sheet = document.createElement('canvas');
  sheet.width = 4096;
  const count = Math.max(0, ...proofs.map(proof => proof.fits?.filter(f => f.percent > 0).length ?? 0));
  sheet.height = Math.max(1182, 785 + 41 * count);
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Could not draw the hybrid board.');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  function text(value: string, x: number, y: number, size: number, color: string, maxWidth: number, bold = false) {
    ctx!.fillStyle = color;
    ctx!.font = (bold ? '600 ' : '400 ') + size + 'px Arial';
    ctx!.fillText(value, x, y, maxWidth);
  }
  text('HYBRID', 32, 75, 47, gold, 400, true);
  text('PROTO-FORMS', 38 + ctx.measureText('HYBRID').width, 75, 47, white, 900, true);
  const column = sheet.width / proofSlots.length;
  for (const [i, slot] of proofSlots.entries()) {
    const edge = Math.round(i * column), x = edge + 33, w = column - 66;
    if (i) { ctx.fillStyle = '#DDD'; ctx.fillRect(edge, 114, 2, sheet.height - 114); }
    text(slot.label.toUpperCase(), x, 180, 49, white, w);
    ctx.fillStyle = '#888'; ctx.fillRect(x, 207, w, 2);
    const proof = proofs.find(p => p.slot === slot.id);
    if (!proof) { text('No saved form in this slot', x, 282, 31, muted, w); continue; }
    const bitmap = await createImageBitmap(proof.image);
    try {
      const half = bitmap.width / 2;
      const view = (src: number, dx: number, y: number, dw: number) =>
        ctx.drawImage(bitmap, src, 0, half, bitmap.height, dx, y, dw, dw * bitmap.height / half);
      text('PLAN', x, 282, 28, gold, w / 2);
      text('ARCHITECTURAL FORM', x + w / 2, 282, 28, gold, w / 2);
      view(half, x, 320, w / 2); view(0, x + w / 2, 320, w / 2);
      text(proof.name, x, 612, 28, muted, w);
      ctx.fillStyle = '#666'; ctx.fillRect(x, 654, w, 2);
      text('TYPOLOGY MIX', x, 719, 28, gold, w);
      const fits = proof.fits?.filter(fit => fit.percent > 0) ?? [];
      if (!fits.length) text('No saved mix', x, 777, 28, muted, w);
      fits.forEach((fit, index) => {
        const y = 778 + index * 41;
        text(fit.name, x, y, 32, white, w - 115);
        text(Number(fit.percent.toFixed(1)) + '%', x + w - 92, y, 31, gold, 90);
      });
    } finally { bitmap.close(); }
  }
  return sheet;
}
