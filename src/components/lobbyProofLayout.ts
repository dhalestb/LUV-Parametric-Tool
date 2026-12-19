/** Fit complete paragraphs to the space between a diagram and the footer. */
export function drawLobbyNotes(
  ctx: CanvasRenderingContext2D, paragraphs: string[],
  x: number, top: number, width: number, bottom: number,
) {
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F7F6F5';
  // Measure at the export resolution. Preview and print use the same proportions.
  for (let size = width * .033; size >= 1; size *= .96) {
    ctx.font = size + 'px Arial, sans-serif';
    const rows: { text: string; y: number }[] = [];
    let y = top;
    for (const paragraph of paragraphs) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (line && ctx.measureText(next).width > width) {
          rows.push({ text: line, y });
          y += size * 1.27;
          line = word;
        } else line = next;
      }
      rows.push({ text: line, y });
      y += size * 1.6;
    }
    if (y - size * .33 > bottom) continue;
    for (const row of rows) ctx.fillText(row.text, x, row.y, width);
    ctx.restore();
    return;
  }
  ctx.restore();
  throw new Error('The lobby notes do not fit at this resolution.');
}
