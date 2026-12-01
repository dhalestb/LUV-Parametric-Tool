import { loadHybridProofs, type HybridProof, type PublishedHybridProof } from '../presentationGraphics';
import { parseObj } from '../lattice/parseObj';
import { readSlot } from './generationStorage';
import type { HybridReply, StoredForm } from './hybrid.worker';
import type { Family, HybridAnalysis } from './analyzeHybrid';
import { proofSlots } from './hybridSlots';

const savedExports = new Map<string, Promise<StoredForm | null>>();
function archivedForm(slot: string) {
  let pending = savedExports.get(slot);
  if (!pending) {
    pending = fetch('/api/hybrid-proof-sources/' + slot).then(async response => {
      if (!response.ok) throw new Error('Could not load the saved source for ' + slot + '.');
      const data = await response.json();
      if (!data) return null;
      const mesh = parseObj(data.obj, data.source);
      return { mesh, up: data.upAxis, unit: data.units, fits: data.typologyMix, ruleset: data.ruleset };
    }).catch(error => { savedExports.delete(slot); throw error; });
    savedExports.set(slot, pending);
  }
  return pending;
}

const previews = new Map<string, { key: string; image: Promise<Blob> }>();
const measurements = new Map<string, { key: string; result: Promise<HybridAnalysis | null> }>();
export async function withProofRules(form: StoredForm, slot: { id: string; family: Family }): Promise<StoredForm> {
  if (form.ruleset) return form;
  const key = [form.mesh.id, form.up, form.unit].join('/');
  let cached = measurements.get(slot.id);
  if (cached?.key !== key) {
    const result = new Promise<HybridAnalysis | null>(resolve => {
      const worker = new Worker(new URL('./hybrid.worker.ts', import.meta.url));
      worker.onmessage = ({ data }: MessageEvent<HybridReply>) => {
        worker.terminate();
        resolve('ruleset' in data ? data : null);
      };
      worker.onerror = () => { worker.terminate(); resolve(null); };
      worker.postMessage({ action: 'analyze', form, family: slot.family });
    });
    cached = { key, result };
    measurements.set(slot.id, cached);
  }
  const analysis = await cached.result;
  return analysis ? { ...form, fits: form.fits ?? analysis.fits, ruleset: analysis.ruleset } : form;
}
export async function loadLinkedHybridProofs(published?: PublishedHybridProof[]) {
  const saved = await loadHybridProofs();
  const proofs: HybridProof[] = [];
  for (const slot of proofSlots) {
    const snapshot = saved.find(item => item.slot === slot.id);
    const live = await readSlot<StoredForm>(slot.id, 'hybrid');
    if (snapshot && (snapshot.uploaded || (!live && snapshot.ruleset))) {
      proofs.push(snapshot);
      continue;
    }
    if (!live && !snapshot && published) {
      const entry = published.find(item => item.slot === slot.id);
      if (entry) {
        const {url, ...proof} = entry;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Could not load the published proof for ' + slot.id + '.');
        proofs.push({ ...proof, image: await response.blob() });
      }
      continue;
    }
    const form = live ?? await archivedForm(slot.id);
    if (!form || (!live && snapshot && snapshot.name !== form.mesh.filename)) {
      if (snapshot) proofs.push(snapshot);
      continue;
    }
    const key = form.mesh.id + '/' + form.up;
    let cached = previews.get(slot.id);
    if (cached?.key !== key) {
      const { renderHybridProof } = await import('./hybridProof');
      cached = { key, image: renderHybridProof(form) };
      previews.set(slot.id, cached);
    }
    try {
      const [image, measured] = await Promise.all([cached.image, withProofRules(form, slot)]);
      proofs.push({ slot: slot.id, name: form.mesh.filename, image, fits: measured.fits, ruleset: measured.ruleset });
    } catch (error) { previews.delete(slot.id); throw error; }
  }
  return proofs;
}
