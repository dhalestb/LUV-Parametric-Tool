"use client";

import { useEffect, useRef, useState } from "react";
import { useLatticeSource } from "@/components/lattice/latticeSource";
import { parseObj } from "@/components/lattice/parseObj";
import { resolvedUp } from "@/components/lattice/types";
import { generatedHybridSources, type RepositoryForm } from "@/components/hybrid/repositorySources";
import AppNav from "@/components/AppNav";
import HybridViewer from "@/components/hybrid/HybridViewer";
import HybridRulesetLibrary from "@/components/hybrid/HybridRulesetLibrary";
import { UNIT_TO_FEET, type UnitName, type UpAxisMode } from "@/components/lattice/types";
import { pngPercentageFits, shownPercent } from "@/components/hybrid/pngPercentages";
import { gatheringOne } from "@/components/hybrid/gatheringReference";

import type { HybridRequest, HybridReply, StoredForm } from "@/components/hybrid/hybrid.worker";

import { openHybridLibrary as openLibrary } from "@/components/hybrid/generationStorage";
import { initializePublishedLibrary } from "@/components/hybrid/publishedLibrary";
import { families, proofSlots, slots } from "@/components/hybrid/hybridSlots";
import { notifyPresentationUpdated } from "@/components/presentationGraphics";

const control = "rounded border border-[var(--line)] bg-[var(--panel-soft)] px-3 py-1.5 text-sm";
const selectedSlotKey = "hybrid-generation:selected-slot";

export default function HybridGeneration() {
  const lattice = useLatticeSource();
  const [repository, setRepository] = useState<Record<string, StoredForm>>({});
  const [generated, setGenerated] = useState<RepositoryForm[]>([]);
  const [selected,setSelected] = useState(slots[0]);
  const [forms,setForms] = useState<Record<string,StoredForm>>({});
  const [unit,setUnit] = useState<UnitName>("feet");
  const [axis,setAxis] = useState<UpAxisMode>("auto");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [ready,setReady] = useState(false);
  const [drag,setDrag] = useState(false);
  const worker = useRef<Worker|null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pngInput = useRef<HTMLInputElement>(null);
  const [pngPreviews, setPngPreviews] = useState<Record<string, { url: string }[]>>({});
  const form = forms[selected.id];
  async function addToProofBoard() {
    if (!form) return;
    setBusy(true);
    setMessage("Rendering hybrid proof…");
    try {
      const { sendHybridProof } = await import("@/components/hybrid/hybridProof");
      await sendHybridProof(selected.id, form);
      setMessage(selected.label + " saved to Hybrid Graphic Rules in Presentation.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the hybrid proof.");
    } finally { setBusy(false); }
  }
  const fromPng = form?.fits?.some(fit => fit.evidence.some(line => line.startsWith("Uploaded PNG:")));

  useEffect(()=>{
    let active = true;
    let lastSlot: string | null = null;
    try { lastSlot = localStorage.getItem(selectedSlotKey); } catch { /* slot selection is optional */ }
    const linked = slots.find(slot => slot.id === new URLSearchParams(location.search).get("slot"));
    const preferred = linked ?? slots.find(slot => slot.id === lastSlot);
    if (preferred) setSelected(preferred);
    void (async()=>{
      const db = await openLibrary();
      try {
        if (!active) return;
        await initializePublishedLibrary(db).catch(() => {
          if (active) setMessage("Could not load the published hybrids. Reload to try again.");
        });
        const request = db.transaction("forms").objectStore("forms").openCursor();
        const records:Record<string,StoredForm> = {};
        await new Promise<void>((resolve,reject)=>{
          request.onsuccess = ()=>{
            const cursor = request.result;
            if (!cursor) {resolve();return;}
            records[String(cursor.key)] = cursor.value;
            cursor.continue();
          };
          request.onerror = ()=>reject(request.error);
        });
        if (!active) return;
        setForms(records);
        if (!preferred) setSelected(slots.find(slot => records[slot.id]) ?? slots[0]);
        const library: Record<string, StoredForm> = {};
        const repositoryRequest = db.transaction("repository").objectStore("repository").openCursor();
        await new Promise<void>((resolve, reject) => {
          repositoryRequest.onsuccess = () => {
            const cursor = repositoryRequest.result;
            if (!cursor) { resolve(); return; }
            library[String(cursor.key)] = cursor.value;
            cursor.continue();
          };
          repositoryRequest.onerror = () => reject(repositoryRequest.error);
        });
        // Keep a saved ruleset with the repository form. Slot records are the source when the repository copy was stored without one.
        if (!active) return;
        const missing: StoredForm[] = [];
        for (const form of Object.values(records)) {
          const saved = library[form.mesh.id];
          if (!saved || (form.ruleset && !saved.ruleset && !form.reference)) {
            library[form.mesh.id] = form.reference
              ? { mesh: form.mesh, up: form.up, unit: form.unit, fits: null }
              : { ...saved, ...form };
            missing.push(library[form.mesh.id]);
          }
        }
        setRepository(library);
        if (!missing.length) return;
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction("repository", "readwrite");
          for (const form of missing) tx.objectStore("repository").put(form, form.mesh.id);
          tx.oncomplete = () => resolve();
          tx.onabort = tx.onerror = () => reject(tx.error);
        });
      } finally {db.close();}
    })().catch(()=>{if(active)setMessage("Saved forms could not be loaded.");})
      .finally(()=>{if(active)setReady(true);});
    return ()=>{active=false;worker.current?.terminate();};
  },[]);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(selectedSlotKey, selected.id); } catch { /* geometry is saved in IndexedDB */ }
  }, [ready, selected.id]);

  useEffect(() => {
    let active = true;
    function refresh() {
      void generatedHybridSources().then(items => {
        if (active) setGenerated(items);
      }).catch(() => { if (active) setMessage("The generated form repository could not be loaded."); });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, []);

  const choices = [
    ...Object.values(repository).map(form => ({ key: form.mesh.id, form, group: "Uploaded OBJs" })),
    ...lattice.meshes.map(mesh => ({
      key: mesh.id,
      form: { mesh, fits: null, unit: lattice.unit, up: resolvedUp(mesh.upAxis, lattice.upAxisMode) },
      group: "Lattice repository"
    })),
    ...generated.map(item => ({ ...item, group: "Generated form repository" }))
  ].filter((choice, index, list) => list.findIndex(item => item.form.mesh.id === choice.form.mesh.id) === index);

  async function persist(slotId: string, result: StoredForm | null) {
    setForms(current => {
      const next = { ...current };
      if (result) next[slotId] = result;
      else delete next[slotId];
      return next;
    });
    if (result && !result.reference) setRepository(current => ({ ...current, [result.mesh.id]: result }));
    const db = await openLibrary();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["forms", "repository"], "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = tx.onerror = () => reject(tx.error);
        const slotStore = tx.objectStore("forms");
        if (result) {
          slotStore.put(result, slotId);
          if (!result.reference) tx.objectStore("repository").put(result, result.mesh.id);
        } else slotStore.delete(slotId);
      });
      if (proofSlots.some(slot => slot.id === slotId)) notifyPresentationUpdated();
    } finally { db.close(); }
  }

  async function chooseSource(slot: typeof selected, key: string) {
    if (busy || !ready) return;
    const choice = choices.find(item => item.key === key);
    setSelected(slot);
    setBusy(true);
    setMessage("");
    try {
      await persist(slot.id, choice ? choice.form : null);
    } catch { setMessage("Loaded for this session. Browser storage could not save this form."); }
    finally { setBusy(false); }
  }

  function run(request: HybridRequest) {
    if (worker.current) return;
    const slotId = selected.id;
    setMessage("");
    const task = new Worker(new URL("../../components/hybrid/hybrid.worker.ts", import.meta.url));
    worker.current = task;
    setBusy(true);
    setMessage(request.action === "store" ? "Storing OBJ…" : "Analyzing form…");

    function finish() {
      task.terminate();
      worker.current = null;
      setBusy(false);
    }
    task.onerror = () => { setMessage("Could not process the OBJ."); finish(); };
    task.onmessage = async ({ data }: MessageEvent<HybridReply>) => {
      try {
        if ("error" in data) { setMessage(data.error); return; }
        const pngFits = request.action === "analyze" && !request.form.reference && request.form.fits?.some(fit => fit.evidence.some(line => line.startsWith("Uploaded PNG:")))
          ? request.form.fits : null;
        const result = "stored" in data ? data.stored
          : request.action === "analyze" ? { ...request.form, fits: pngFits ?? data.fits, ruleset: data.ruleset } : null;
        if (!result) throw Error("Unexpected worker reply");
        await persist(slotId, result);
        setMessage("");
      } catch { setMessage("Available for this session. Browser storage could not save this form."); }
      finally { finish(); }
    };
    task.postMessage(request);
  }

  async function loadObjFiles(files: FileList | File[] | null) {
    if (!ready || busy) return;
    const list = [...(files ?? [])].filter(file => /\.obj$/i.test(file.name));
    if (!list.length) {
      setMessage("Choose one or more OBJ files.");
      return;
    }
    const start = Math.max(0, slots.findIndex(slot => slot.id === selected.id));
    const targets = slots.slice(start).concat(slots.slice(0, start)).slice(0, list.length);
    setBusy(true);
    setMessage(list.length === 1 ? "Loading OBJ…" : "Loading OBJs…");
    const loaded: { slotId: string; form: StoredForm }[] = [];
    const errors: string[] = [];
    try {
      for (let index = 0; index < targets.length; index += 1) {
        const file = list[index];
        try {
          const mesh = parseObj(await file.text(), file.name);
          loaded.push({
            slotId: targets[index].id,
            form: { mesh, fits: null, unit, up: resolvedUp(mesh.upAxis, axis) },
          });
        } catch (error) {
          errors.push(error instanceof Error ? error.message : file.name);
        }
      }
      if (!loaded.length) {
        setMessage(errors[0] ?? "Could not read the OBJ.");
        return;
      }
      try {
        const db = await openLibrary();
        try {
          await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(["forms", "repository"], "readwrite", { durability: "strict" });
            tx.oncomplete = () => resolve();
            tx.onabort = tx.onerror = () => reject(tx.error);
            for (const item of loaded) {
              tx.objectStore("forms").put(item.form, item.slotId);
              tx.objectStore("repository").put(item.form, item.form.mesh.id);
            }
          });
          if (loaded.some(item => proofSlots.some(slot => slot.id === item.slotId))) notifyPresentationUpdated();
        } finally { db.close(); }
      } catch { errors.push("Available for this session only. Browser storage could not save the import."); }
      setForms(current => {
        const next = { ...current };
        for (const item of loaded) next[item.slotId] = item.form;
        return next;
      });
      setRepository(current => {
        const next = { ...current };
        for (const item of loaded) next[item.form.mesh.id] = item.form;
        return next;
      });
      const names = loaded.map(item => item.form.mesh.filename).join(", ");
      setMessage(errors.length ? names + " loaded. " + errors.join(" ") : names + " saved in this browser. Select Analyze Form.");
    } finally { setBusy(false); }
  }

  async function loadPngPercentages(files: FileList | null) {
    const pngs = [...(files ?? [])].filter(file => file.type === "image/png" || /\.png$/i.test(file.name));
    if (!form) {
      setMessage("Load an OBJ, then upload PNG percentages for this slot.");
      return;
    }
    if (!pngs.length) {
      setMessage("Choose a PNG that shows typology percentages, such as Vertical Void Lobby 25%.");
      return;
    }
    setBusy(true);
    setMessage(pngs.length === 1 ? "Reading percentages shown in the PNG…" : "Reading percentages shown in the PNGs…");
    try {
      const sources: { filename: string; text: string }[] = [];
      for (const file of pngs) {
        const body = new FormData();
        body.set("image", file);
        const response = await fetch("/api/png-percentages", { method: "POST", body });
        const payload = await response.json() as { text?: string; error?: string };
        if (!response.ok) throw Error(payload.error || "Could not read " + file.name);
        sources.push({ filename: file.name, text: payload.text ?? "" });
      }
      const read = pngPercentageFits(sources, selected.family);
      const previews = pngs.map(file => ({ url: URL.createObjectURL(file) }));
      setPngPreviews(current => {
        for (const preview of current[selected.id] ?? []) URL.revokeObjectURL(preview.url);
        return { ...current, [selected.id]: previews };
      });
      await persist(selected.id, { ...form, reference: undefined, fits: read.fits });
      setMessage(read.warnings[0]
        ? "Typology mix replaced with the percentages shown in the PNG. " + read.warnings[0]
        : "Typology mix replaced with the percentages shown in the PNG.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read the PNG percentages.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen space-y-4 p-4" style={{color:"var(--ink)",background:"var(--app-background)"}}
    onDragOver={event => { event.preventDefault(); setDrag(true); }}
    onDragLeave={() => setDrag(false)}
    onDrop={event => { event.preventDefault(); setDrag(false); void loadObjFiles(event.dataTransfer.files); }}>
    <header className="flex flex-wrap items-center gap-4"><h1 className="text-xl font-semibold">Hybrid Generation</h1><AppNav/><a href="#hybrid-rulesets" className={control}>Hybrid Rulesets</a></header>
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_320px]">
      <aside aria-label="Hybrid slots">{families.map(f=><section key={f} className="mb-4">
        <h2 className="mb-1 text-sm font-semibold">{f === "Hybrid" ? "Workspace" : f}</h2>
        {slots.filter(s=>s.family===f).map(slot=><div key={slot.id} className="mb-3">
          <button disabled={busy || !ready} aria-pressed={selected.id===slot.id}
            className={control+" mb-1 block w-full text-left"}
            style={{borderColor:selected.id===slot.id?"var(--accent)":undefined}}
            onClick={()=>{setSelected(slot);setMessage("");}}>{slot.label}</button>
          <label className="block text-xs">
            <span className="sr-only">{slot.label} repository</span>
            <select aria-label={slot.label+" repository"} className={control+" w-full min-w-0"}
              disabled={busy || !ready || !lattice.hydrated}
              value={choices.find(item=>item.form.mesh.id===forms[slot.id]?.mesh.id)?.key ?? ""}
              onChange={event=>void chooseSource(slot,event.target.value)}>
              <option value="">Choose from repository</option>
              {["Uploaded OBJs","Lattice repository","Generated form repository"].map(group=>
                <optgroup key={group} label={group}>
                  {choices.filter(item=>item.group===group).map(item=>
                    <option key={item.key} value={item.key}>{item.form.mesh.filename}</option>)}
                </optgroup>)}
            </select>
          </label>
        </div>)}
      </section>)}</aside>
      <section className={"rounded border-2 border-dashed p-4 "+(drag?"border-amber-400":"border-[var(--line)]")}>
        <h2 className="mb-3 font-semibold">{selected.label}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label>Units <select className={control} value={unit} onChange={e=>setUnit(e.target.value as UnitName)}>{Object.keys(UNIT_TO_FEET).map(u=><option key={u}>{u}</option>)}</select></label>
          <label>Up axis <select className={control} value={axis} onChange={e=>setAxis(e.target.value as UpAxisMode)}>{["auto","y","z"].map(a=><option key={a}>{a}</option>)}</select></label>
          <label className={control + (busy || !ready ? " pointer-events-none opacity-50" : " cursor-pointer")}>
            {form ? "Replace OBJ" : "Load OBJ"}
            <input ref={fileInput} className="sr-only" type="file" accept=".obj" multiple disabled={busy || !ready}
              onChange={event => { void loadObjFiles(event.target.files); event.target.value = ""; }} />
          </label>
          <label className={control + (busy || !form ? " pointer-events-none opacity-50" : " cursor-pointer")}>
            Upload PNG percentages
            <input ref={pngInput} className="sr-only" type="file" accept="image/png,.png" multiple disabled={busy || !form}
              onChange={event => { void loadPngPercentages(event.target.files); event.target.value = ""; }} />
          </label>
          <button disabled={busy || !form} className={control} onClick={()=>form && run({action:"analyze", form, family:selected.family})}>Analyze Form</button>
          {selected.id === "Gathering-1" && form && !form.reference &&
            <button disabled={busy} className={control} onClick={() => run({
              action: "analyze", form: { ...form, reference: gatheringOne }, family: selected.family,
            })}>Apply Hybrid stats.jpeg</button>}
          {proofSlots.some(slot => slot.id === selected.id) && <button type="button" disabled={busy || !form} className={control} onClick={() => void addToProofBoard()}>Send to Hybrid Graphic Rules</button>}
        </div>
        <p role="status" className="my-3 text-sm">{message || (form ? (form.fits ? (form.ruleset ? "Analysis complete." : "Analyze Form again to generate a hybrid ruleset.") : "OBJ loaded. Select Analyze Form to see its typology mix.") : "Drop OBJ files here, or use Load OBJ. The first file fills this slot. Extra files fill the following slots.")}</p>
        {form && <><p className="text-sm">{form.mesh.filename} · {form.unit} · {form.up.toUpperCase()} up</p>
          <HybridViewer key={selected.id + ":" + form.mesh.id} form={form} /></>}
      </section>
      <section className="space-y-4">
        {form?.reference && <section aria-label="Generation reference" className="space-y-3 rounded border border-[var(--line)] bg-[var(--panel-soft)] p-4 text-sm">
          <h2 className="font-semibold text-[var(--accent-gold)]">{selected.label} · {form.reference.source}</h2>
          <h3 className="text-xs uppercase tracking-wider text-[var(--muted)]">Input share</h3>
          <dl>{form.reference.shares.map(([code, label, value]) =>
            <div key={code} className="flex justify-between"><dt>{label}</dt><dd>{value}%</dd></div>)}</dl>
          <h3 className="text-xs uppercase tracking-wider text-[var(--muted)]">Criteria</h3>
          <dl>{Object.entries(form.reference.criteria).map(([name, value]) =>
            <div key={name} className="flex justify-between"><dt>{name}</dt><dd>{value}%</dd></div>)}</dl>
          <h3 className="text-xs uppercase tracking-wider text-[var(--muted)]">Generation</h3>
          <div>Cell size {form.reference.cellSize} · Map {form.reference.map}</div>
        </section>}
        <HybridRulesetLibrary label={selected.label} form={form} ready={ready} /><h2 className="font-semibold">Typology mix</h2>
        <p className="my-2 text-xs text-[var(--muted)]">{form?.reference
          ? "Input shares from " + form.reference.source + ". The rules above use measurements from the OBJ."
          : fromPng
          ? "These percentages are the ones shown in the uploaded PNG."
          : <>Relative matches to {selected.family==="Hybrid"?"all 15":selected.family.toLowerCase()} typologies. Upload a PNG to replace this mix with the percentages shown in the image.</>}</p>
      {fromPng && pngPreviews[selected.id]?.map(preview => <img key={preview.url} src={preview.url} alt="Uploaded percentage PNG" className="max-h-48 rounded border border-[var(--line)]" />)}
      {form?.fits && !form.fits.some(f=>f.percent>0) && <p>No measurable match in this group.</p>}
      {form?.fits?.map(f=><details key={f.name} className="border-b border-[var(--line)] py-2 text-sm"><summary className="cursor-pointer">{f.name} <strong>{shownPercent(f.percent)}%</strong></summary>
        <ul className="pl-4 text-xs">{f.evidence.map(line=><li key={line}>{line}</li>)}</ul></details>)}
      </section>
    </div>
  </main>;
}
