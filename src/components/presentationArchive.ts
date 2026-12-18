import { loadZip } from './browserZip';
import { lightenBoardFile } from './boardRaster';
import {
  loadPresentationGraphics, loadPresentationPdfs, loadHybridProofs, workspaceProofSlots, stripStorageKey, TEMP_GROUP,
  type PdfBoard, type PublishedPresentation,
} from './presentationGraphics';

// Build a repository overlay. Unedited assets remain at their original URLs.
// Never write to the browser database, the running site or a GitHub branch.
export async function presentationArchive(
  published: PublishedPresentation, boards: PdfBoard[], tabGroups: string[][], hiddenPublished: string[],
) {
  const Zip = await loadZip();
  const zip = new Zip();
  async function addImage(source: Blob) {
    const bytes = new Uint8Array(await (await lightenBoardFile(source)).arrayBuffer());
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    const url = '/presentation-assets/board-' + hash + '.webp';
    zip.file('public' + url, bytes);
    return url;
  }

  const wanted = new Set([...boards.map(board => board.id), ...workspaceProofSlots]);
  const existing = published.pdfs.map(item => item.id).filter(id => wanted.delete(id));
  const ids = [...existing, ...wanted];
  const files = await loadPresentationPdfs(ids);
  const pdfs: PublishedPresentation['pdfs'] = [];
  for (const id of ids) {
    const file = files.get(id);
    const url = file ? await addImage(file) : published.pdfs.find(item => item.id === id)?.url;
    if (url) pdfs.push({ id, url });
  }

  const catalog: PublishedPresentation = {
    ...published, boards, pdfs, tabGroups, tabOrder: tabGroups.flat(), hiddenPublished,
  };
  const chapterTitles = Array.from({ length: TEMP_GROUP }, (_, i) => 'group-title:' + i);
  const stripColors: Record<string, string> = {};
  for (const id of [...tabGroups.flat(), ...chapterTitles]) {
    if (hiddenPublished.includes(id)) continue;
    const saved = localStorage.getItem(stripStorageKey(id)) ?? published.stripColors?.[id];
    if (saved) stripColors[id] = saved;
  }
  if (Object.keys(stripColors).length || published.stripColors) catalog.stripColors = stripColors;

  for (const [key, store] of [
    ['geometry', 'geometry'], ['rules', 'rules'], ['lobbyProofs', 'lobby-proofs'], ['lobbyIsos', 'lobby-isos'],
  ] as const) {
    const edits = await loadPresentationGraphics(store);
    if (!edits.length) continue;
    // Multiple published graphics can share a typology. Keep every untouched entry.
    const records = (published[key] ?? []).filter(item => !edits.some(edit => edit.typology === item.typology));
    for (const { image, typology, name } of edits) {
      records.push({ typology, name, url: await addImage(image) });
    }
    catalog[key] = records;
  }
  const proofs = new Map(published.hybridProofs?.map(item => [item.slot, item]));
  for (const { image, ...proof } of await loadHybridProofs()) {
    proofs.set(proof.slot, { ...proof, url: await addImage(image) });
  }
  catalog.hybridProofs = [...proofs.values()];
  zip.file('public/presentation-assets/index.json', JSON.stringify(catalog));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}
