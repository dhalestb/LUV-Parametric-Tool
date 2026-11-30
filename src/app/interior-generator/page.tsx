"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { readSlot, saveInteriorSlot } from "@/components/hybrid/generationStorage";
import { formatRuleTarget, type HybridRuleset } from "@/components/hybrid/analyzeHybrid";
import AppNav from "@/components/AppNav";
import { families, slots } from "@/components/hybrid/hybridSlots";
import type { StoredForm } from "@/components/hybrid/hybrid.worker";
import { CATEGORY_COLORS, LATTICE_SLOTS } from "@/components/lattice/slots";
import { UNIT_TO_FEET, type UnitName, type UpAxis } from "@/components/lattice/types";
import { embeddedMix, readMix, type Mix } from "./generate";
import Drawings from "./Drawings";
import { layers, type Sheet } from "./walls";

const Viewer = dynamic(() => import("@/components/hybrid/HybridViewer"), { ssr: false });
const control = "rounded border border-[var(--line)] bg-[var(--panel-soft)] px-2 py-1.5 text-sm";
type Slot = typeof slots[number];
type SavedResult = { form: StoredForm; source: StoredForm["mesh"]; sheets: Sheet[]; blob: Blob; estimated: boolean; mix: Mix; ruleset?: HybridRuleset; explanation?: string[] };
type Result = SavedResult & { url: string };
const materialColors = Object.fromEntries(Object.entries(layers).map(([key,value])=>[key,value.color]));
const ghostColors = { ...materialColors, exterior: "#9db7c7", elevator: "#83c6e2" };
const ghostOpacity = { exterior: 0.08, floor: 0.22, elevator: 0.52 };

function InteriorSlot({ slot, viewing, show }: { slot: Slot; viewing: boolean; show: () => void }) {
  const [file, setFile] = useState<File | StoredForm["mesh"] | null>(null);
  const [hybrid, setHybrid] = useState<StoredForm>();
  const [ruleset, setRuleset] = useState<HybridRuleset>();
  const [ready, setReady] = useState(false);
  const [up, setUp] = useState<UpAxis>("y");
  const [unit, setUnit] = useState<UnitName>("feet");
  const [mix, setMix] = useState<Mix>({});
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [ghost, setGhost] = useState(true);
  const [seeThrough, setSeeThrough] = useState(true);
  const worker = useRef<Worker | null>(null);
  const total = Object.values(mix).reduce((sum, value) => sum + value, 0);
  const hasMix = Object.keys(mix).length > 0;
  const valid = !hasMix || Math.abs(total - 100) <= 0.51;

  useEffect(() => () => worker.current?.terminate(), []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  useEffect(() => {
    let active = true;
    Promise.all([readSlot<StoredForm>(slot.id, "hybrid"), readSlot<SavedResult>(slot.id, "interior")])
      .then(([hybridForm, saved]) => {
        if (!active) return;
        setHybrid(hybridForm);
        if (!saved) return;
        setResult({ ...saved, url: URL.createObjectURL(saved.blob) });
        setFile(saved.source);
        setMix(saved.mix);
        setRuleset(saved.ruleset);
        setUp(saved.form.up);
        setUnit(saved.form.unit);
      })
      .catch(() => { if (active) setStatus("Saved forms could not be loaded."); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [slot.id]);

  function useHybrid() {
    if (!hybrid) return;
    clearResult();
    setFile(hybrid.mesh);
    setMix(readMix(hybrid.fits ?? []));
    setRuleset(hybrid.ruleset);
    setUp(hybrid.up);
    setUnit(hybrid.unit);
    setStatus("Loaded " + hybrid.mesh.filename + " from Hybrid Generation.");
  }

  function clearResult() {
    setResult(null);
    setStatus("");
  }

  async function load(input: File, rules: boolean) {
    setBusy(true);
    clearResult();
    try {
      if (!rules) { setFile(null); setMix({}); setRuleset(undefined); }
      const text = await input.text();
      if (rules) {
        const data = JSON.parse(text);
        if (!Array.isArray(data.typologyMix)) throw Error("Choose a hybrid ruleset JSON containing typologyMix.");
        setMix(readMix(data.typologyMix));
        setRuleset(data.ruleset?.rules?.every((rule: HybridRuleset["rules"][number])=>typeof rule.label==="string" && Number.isFinite(rule.min)) ? data.ruleset : undefined);
        if (data.upAxis === "y" || data.upAxis === "z") setUp(data.upAxis);
        if (Object.hasOwn(UNIT_TO_FEET, data.units)) setUnit(data.units);
        setStatus("Loaded percentages from " + input.name + ".");
      } else {
        if (!/\.obj$/i.test(input.name)) throw Error("Choose an OBJ file.");
        const weights = embeddedMix(text);
        setMix(weights);
        setUp(/^#.*\bz-up\b/im.test(text) ? "z" : "y");
        const units = text.match(/^#\s*Units:\s*(\w+)/im)?.[1]?.toLowerCase();
        setUnit(units && Object.hasOwn(UNIT_TO_FEET, units) ? units as UnitName : "feet");
        setFile(input);
        setStatus(Object.keys(weights).length ? "Using percentages saved in the OBJ." : "Generate will estimate the mix from the mesh.");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not load this file.");
    } finally { setBusy(false); }
  }

  function generate() {
    if (!file || busy || !valid) return;
    clearResult();
    setBusy(true);
    setStatus("Generating interior…");
    show();
    function finish() {
      worker.current?.terminate();
      worker.current = null;
      setBusy(false);
    }
    try {
      const task = new Worker(new URL("./interior.worker.ts", import.meta.url));
      worker.current = task;
      task.onmessage = ({ data }) => {
        finish();
        if (data.error) { setStatus(data.error); return; }
        const saved: SavedResult = {
          form: { mesh: data.mesh, up, unit, fits: null }, source: data.source, sheets: data.sheets,
          blob: data.blob, mix: data.mix, ruleset: data.ruleset, estimated: data.estimated, explanation: data.explanation,
        };
        setResult({ ...saved, url: URL.createObjectURL(saved.blob) });
        void saveInteriorSlot(slot.id, saved).catch(() => {
          setStatus(status => status + " Browser storage could not save this interior.");
        });
        setStatus(["Interior generated.", ...(data.warnings ?? [])].join(" "));
      };
      task.onerror = () => { finish(); setStatus("Generation stopped. Check the mesh or try a smaller OBJ."); };
      task.postMessage({ source: file, up, unit, mix, ruleset, family: slot.family, elevator: slot.id === "Lobby-1" });
    } catch (error) {
      finish();
      setStatus(error instanceof Error ? error.message : "Could not start the generator.");
    }
  }

  const visibleRuleset = result?.ruleset ?? ruleset ?? hybrid?.ruleset;
  const activeMix = result?.mix ?? mix;
  return <article aria-label={slot.label} className="min-w-0 rounded border border-[var(--line)] bg-[var(--panel)] p-3">
    <h3 className="mb-2 font-semibold">{slot.label}</h3>
    <fieldset className="space-y-2" disabled={busy || !ready}>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" aria-label={slot.label + " OBJ"} accept=".obj" className={control + " min-w-0 flex-1 basis-40"}
          onChange={event => { const f = event.target.files?.[0]; if (f) void load(f, false); }} />
        <button className={control + " disabled:opacity-40"} disabled={!file || !valid} onClick={generate}>Generate</button>
      </div>
      {hybrid && <button type="button" className={control} onClick={useHybrid}>Use saved hybrid</button>}
      <details><summary className="cursor-pointer text-xs text-[var(--muted)]">Mix settings</summary>
        <div className="mt-2 space-y-2">
          <label className="block text-xs">Ruleset JSON<input aria-label={slot.label + " ruleset JSON"} type="file" accept=".json" disabled={!file} className={control + " block w-full"} onChange={event => { const f = event.target.files?.[0]; event.target.value = ""; if (f) void load(f, true); }} /></label>
          <div className="flex flex-wrap gap-3 text-xs">
            <label>Up axis <select className={control} value={up} onChange={e => { clearResult(); setUp(e.target.value as UpAxis); }}><option value="y">Y-up</option><option value="z">Z-up</option></select></label>
            <label>Units <select className={control} value={unit} onChange={e => { clearResult(); setUnit(e.target.value as UnitName); }}>{Object.keys(UNIT_TO_FEET).map(u => <option key={u}>{u}</option>)}</select></label>
          </div>
          <p className="text-xs">{result?.estimated ? "Estimated mix" : hasMix ? "Specified mix" : "Automatic mix"}{hasMix && " · " + Number(total.toFixed(2)) + "% of 100%"}</p>
          {LATTICE_SLOTS.map(s => <label key={s.id} className="flex items-center justify-between gap-1 text-xs">{s.name}<span>
            <input type="number" min="0" max="100" step="any" placeholder="0" value={activeMix[s.id] ?? ""} className="w-14 rounded bg-[var(--panel-soft)] px-1"
              onChange={e => { const next = { ...activeMix }; if (e.target.value === "") delete next[s.id]; else next[s.id] = Math.min(100, Math.max(0, Number(e.target.value) || 0)); clearResult(); setMix(next); }} /> %</span></label>)}
          {hasMix && <button className={control} onClick={() => { clearResult(); setMix({}); }}>Use automatic mix</button>}
        </div>
      </details>
    </fieldset>
    <a className="mt-2 block text-sm underline" href={"/hybrid-generation?slot="+encodeURIComponent(slot.id)+"#hybrid-rulesets"}>Hybrid ruleset for {slot.label}</a>
    {visibleRuleset && <details className="my-2 text-sm">
      <summary>Ruleset criteria</summary>
      <ul className="ml-4 list-disc">
        {visibleRuleset.rules.map((rule, index) => <li key={index}>{rule.label} · {formatRuleTarget(rule)}</li>)}
      </ul>
    </details>}
    <p aria-live="polite" className="mt-2 text-xs text-[var(--muted)]">{!valid ? "Set the mix to 100% to generate." : status}</p>
    {result && <div className="mt-2 flex flex-wrap gap-2">
      <button className={control} aria-pressed={viewing} onClick={show}>View interior</button>
      <a className={control} href={result.url} download={result.form.mesh.filename}>Download OBJ</a>
    </div>}
    {result && viewing && <>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={seeThrough} onChange={e=>setSeeThrough(e.target.checked)} />Ghosted view</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={ghost} onChange={e=>setGhost(e.target.checked)} />Ghost source outline</label>
      </div>
      <Viewer form={result.form} source={result.source} ghost={ghost}
        colors={materialColors} ghostColors={seeThrough ? ghostColors : undefined} opacity={seeThrough ? ghostOpacity : undefined} />
      <Drawings sheets={result.sheets} filename={result.form.mesh.filename} />
      {result.explanation && <section className="mt-4 space-y-2 text-sm">
        <h4 className="font-semibold">How this interior was generated</h4>
        {result.explanation.map(item => <p key={item}>{item}</p>)}
      </section>}
    </>}
  </article>;
}

export default function InteriorGenerator() {
  const [viewing, setViewing] = useState("");
  return <main className="min-h-screen space-y-5 p-4">
    <header className="flex flex-wrap items-center gap-4"><h1 className="text-xl font-semibold">Interior Generator</h1><AppNav /></header>
    <p className="text-sm text-[var(--muted)]">Choose an OBJ and check its units in Mix settings. Generate traces walls around the floor contours and estimates incomplete outlines for open meshes.</p>
    <div className="grid gap-4 lg:grid-cols-3">{families.map(family => <section key={family} className="min-w-0 space-y-3">
      <h2 className="text-lg font-semibold" style={{ color: CATEGORY_COLORS[family === "Hybrid" ? "Office" : family] }}>{family === "Hybrid" ? "Workspace" : family}</h2>
      {slots.filter(s => s.family === family).map(slot => <InteriorSlot key={slot.id} slot={slot} viewing={viewing === slot.id} show={() => setViewing(slot.id)} />)}
    </section>)}</div>
  </main>;
}
