'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublishedHybridProof } from '../presentationGraphics';
import { parseObj } from '../lattice/parseObj';
import { loadLinkedHybridProofs, withProofRules } from './linkedHybridProofs';
import { drawHybridRules, exportRulesPng, rulesPngWidth } from './drawHybridRules';
import { readSlot } from './generationStorage';
import type { StoredForm } from './hybrid.worker';
import { proofSlots as slots } from './hybridSlots';

const control = 'rounded border border-[var(--line)] bg-black px-3 py-1 text-xs';

export default function HybridProofBoard({ presenting, zoom, published }: { published?: PublishedHybridProof[]; presenting: boolean; zoom: number }) {
  const [slot, setSlot] = useState(slots[0].id);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const rulesHost = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const revision = ++sequence.current;
    try {
      const proofs = await loadLinkedHybridProofs(published);
      if (revision !== sequence.current) return;
      const svg = await drawHybridRules(proofs);
      if (revision !== sequence.current || !rulesHost.current) return;
      rulesHost.current.replaceChildren(svg);
      setReady(true);
    } catch (error) {
      if (revision === sequence.current && rulesHost.current) setMessage(error instanceof Error ? error.message : 'Could not load Hybrid Graphic Rules.');
    }
  }, [published]);
  useEffect(() => {
    void refresh();
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('composition-presentation') : null;
    if (channel) channel.onmessage = () => void refresh();
    window.addEventListener('focus', refresh);
    return () => { channel?.close(); window.removeEventListener('focus', refresh); };
  }, [refresh]);

  async function importForm(file?: File) {
    setBusy(true);
    setMessage('');
    try {
      let form: StoredForm | undefined;
      if (file) {
        const obj = await file.text();
        const mesh = parseObj(obj, file.name);
        const units = /^# Units: (feet|inches|meters|millimeters)\b/im.exec(obj)?.[1] as StoredForm['unit'] | undefined;
        form = { mesh, up: mesh.upAxis, unit: units ?? 'feet', fits: null };
      } else {
        form = await readSlot<StoredForm>(slot, 'hybrid');
      }
      if (!form) throw new Error('This Hybrid Generation slot is empty. Choose a populated slot or upload an OBJ.');
      const { sendHybridProof } = await import('./hybridProof');
      const target = slots.find(item => item.id === slot)!;
      await sendHybridProof(slot, await withProofRules(form, target), Boolean(file));
      await refresh();
      setMessage('Saved ' + form.mesh.filename + ' to ' + slots.find(item => item.id === slot)?.label + '.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not add this form.'); }
    finally { setBusy(false); }
  }
  async function exportPng() {
    try {
      const svg = rulesHost.current?.querySelector('svg');
      const blob = svg && await exportRulesPng(svg);
      if (!blob) { setMessage('Could not export the proof board.'); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'hybrid-graphic-rules-' + rulesPngWidth + '.png'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setMessage('Could not export the proof board.'); }
  }
  const size = { width: zoom + '%', height: zoom + '%' };
  const panInViewport = presenting && zoom > 100;
  return <section className="flex min-h-0 min-w-0 w-full flex-col" aria-label="Hybrid Graphic Rules"
    style={panInViewport ? { ...size, flex: 'none' } : undefined}>
    {!presenting && <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
      <label>Board slot <select className={control} value={slot} disabled={busy} onChange={e => setSlot(e.target.value)}>
        {slots.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      <button className={control} disabled={busy} onClick={() => void importForm()}>Use Hybrid Generation form</button>
      <label className={control + ' cursor-pointer focus-within:outline'}>Upload OBJ
        <input className="sr-only" type="file" accept=".obj" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void importForm(file); }}/>
      </label>
      <button className={control} disabled={!ready || busy} onClick={exportPng}>Export PNG · {rulesPngWidth} px</button>
      <span role="status">{busy ? 'Rendering proof…' : message}</span>
    </div>}
    {presenting && message && <p role="status">{message}</p>}
    <div className={`relative min-h-0 flex-1 ${panInViewport ? 'overflow-hidden' : 'overflow-auto'}`}>
      <div ref={rulesHost} className="mx-auto h-full w-full" style={panInViewport ? undefined : size}/>
    </div>
  </section>;
}
