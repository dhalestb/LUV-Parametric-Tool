"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { interiorDraftKey, readSlot, saveInteriorSlot } from "@/components/hybrid/generationStorage";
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
type SavedResult = { form: StoredForm; source: StoredForm["mesh"]; sheets: Sheet[]; blob: Blob; estimated: boolean; mix: Mix; ruleset?: HybridRuleset; explanation?: string[]; warnings?: string[] };
type Result = SavedResult & { url: string };
type InteriorDraft = {
  file: File | StoredForm["mesh"] | null;
  up: UpAxis; unit: UnitName; mix: Mix; ruleset?: HybridRuleset;
};
const materialColors = Object.fromEntries(Object.entries(layers).map(([key,value])=>[key,value.color]));
const ghostColors = { ...materialColors, exterior: "#9db7c7", elevator: "#83c6e2" };
const ghostOpacity = { exterior: 0.08, floor: 0.22, elevator: 0.52, stairEnclosure: 0.16 };

function InteriorSlot({ slot, viewing, show }: { slot: Slot; viewing: boolean; show: () => void }) {
  const [draft, setDraft] = useState<InteriorDraft>({ file: null, up: "y", unit: "feet", mix: {} });
  const { file, up, unit, mix, ruleset } = draft;
  const [hasDraft, setHasDraft] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const saveVersion = useRef(0);
  const [hybrid, setHybrid] = useState<StoredForm>();
  const [ready, setReady] = useState(false);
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
    void readSlot<StoredForm>(slot.id, "hybrid").then(form => { if (active) setHybrid(form); }).catch(() => {});
    Promise.all([readSlot<SavedResult>(slot.id, "interior"), readSlot<InteriorDraft>(interiorDraftKey(slot.id), "interior")])
      .then(([saved, pending]) => {
        if (!active) return;
        if (pending) {
          setDraft(pending);
          setHasDraft(true);
          setSaveStatus("Draft saved in this browser.");
        }
        if (!saved) return;
        if (saved.explanation?.some(line => line.startsWith("The stair tower stands outside"))) {
          setStatus("The saved layout used an exterior stair. Generate to check interior placement for this OBJ.");
        } else {
          setResult({ ...saved, url: URL.createObjectURL(saved.blob) });
          setStatus(saved.warnings?.join(" ") ?? "");
        }
        if (!pending) setDraft({ file: saved.source, mix: saved.mix, ruleset: saved.ruleset, up: saved.form.up, unit: saved.form.unit });
      })
      .catch(() => { if (active) setStatus("Saved forms could not be loaded."); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [slot.id]);

  function useHybrid() {
    if (!hybrid) return;
    updateDraft({ file: hybrid.mesh, mix: readMix(hybrid.fits ?? []), ruleset: hybrid.ruleset, up: hybrid.up, unit: hybrid.unit });
    setStatus("Loaded " + hybrid.mesh.filename + " from Hybrid Generation.");
  }

  function updateDraft(next: InteriorDraft) {
    setDraft(next);
    setHasDraft(true);
    setStatus("");
    if (!next.file) return;
    const version = ++saveVersion.current;
    setSaveStatus("Saving draft…");
    void saveInteriorSlot(slot.id, next, "draft").then(() => {
      if (version === saveVersion.current) setSaveStatus("Draft saved in this browser.");
    }).catch(() => {
      if (version === saveVersion.current) setSaveStatus("Browser storage could not save this draft.");
    });
  }

  async function load(input: File, rules: boolean) {
    setBusy(true);
    try {
      // Snapshot the bytes so the saved draft remains usable if the original
      // file is subsequently moved or removed.
      const source = rules ? input : new File([await input.arrayBuffer()], input.name, {type: input.type, lastModified: input.lastModified});
      const text = await source.text();
      if (rules) {
        const data = JSON.parse(text);
        if (!Array.isArray(data.typologyMix)) throw Error("Choose a hybrid ruleset JSON containing typologyMix.");
        updateDraft({ ...draft, mix: readMix(data.typologyMix), ruleset: data.ruleset?.rules?.every((rule: HybridRuleset["rules"][number])=>typeof rule.label==="string" && Number.isFinite(rule.min)) ? data.ruleset : undefined });
        setStatus("Loaded percentages from " + input.name + ".");
      } else {
        if (!/\.obj$/i.test(input.name)) throw Error("Choose an OBJ file.");
        const weights = embeddedMix(text);
        const units = text.match(/^#\s*Units:\s*(\w+)/im)?.[1]?.toLowerCase();
        updateDraft({ file: source, mix: weights, up: /^#.*\bz-up\b/im.test(text) ? "z" : "y",
          unit: units && Object.hasOwn(UNIT_TO_FEET, units) ? units as UnitName : "feet" });
        setStatus(Object.keys(weights).length ? "Using percentages saved in the OBJ." : "Generate will estimate the mix from the mesh.");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not load this file.");
    } finally { setBusy(false); }
  }

  function generate() {
    if (!file || busy || !valid) return;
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
      task.onmessage = async ({ data }) => {
        if (data.error) { setStatus(data.error); finish(); return; }
        const saved: SavedResult = {
          form: { mesh: data.mesh, up, unit, fits: null }, source: data.source, sheets: data.sheets,
          blob: data.blob, mix: data.mix, ruleset: data.ruleset, estimated: data.estimated, explanation: data.explanation, warnings: data.warnings,
        };
        setResult({ ...saved, url: URL.createObjectURL(saved.blob) });
        ++saveVersion.current;
        setHasDraft(false);
        setDraft({file: saved.source, mix: saved.mix, up, unit, ruleset: saved.ruleset});
        setSaveStatus("Saving interior…");
        try {
          await saveInteriorSlot(slot.id, saved, "result");
          setSaveStatus("Interior saved in this browser.");
        } catch {
          setSaveStatus("Browser storage could not save this interior.");
        } finally { finish(); }
        setStatus(["Interior generated.", ...(data.warnings ?? [])].join(" "));
      };
      task.onerror = () => { finish(); setStatus("Generation stopped. Check the mesh or try a smaller OBJ."); };
      const doors = slot.id.endsWith("-2") ? "none" : slot.id.endsWith("-3") ? "centered" : "standard";
      task.postMessage({ source: file, up, unit, mix, ruleset, family: slot.family, elevator: slot.id === "Lobby-1", highestReachable: slot.id.endsWith("-1"), doors });
    } catch (error) {
      finish();
      setStatus(error instanceof Error ? error.message : "Could not start the generator.");
    }
  }

  const visibleRuleset = ruleset ?? (!file ? hybrid?.ruleset : undefined);
  const activeMix = mix;
  return <article aria-label={slot.label} className="min-w-0 rounded border border-[var(--line)] bg-[var(--panel)] p-3">
    <h3 className="mb-2 font-semibold">{slot.label}</h3>
    <fieldset className="space-y-2" disabled={busy || !ready}>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" aria-label={slot.label + " OBJ"} accept=".obj" className={control + " min-w-0 flex-1 basis-40"}
          onChange={event => { const f = event.target.files?.[0]; if (f) void load(f, false); }} />
        <button className={control + " disabled:opacity-40"} disabled={!file || !valid} onClick={generate}>Generate</button>
      </div>
      {hybrid && <button type="button" className={control} onClick={useHybrid}>Use saved hybrid</button>}
      {file && <p className="break-all text-xs">Source OBJ · {file instanceof File ? file.name : file.filename}</p>}
      <details><summary className="cursor-pointer text-xs text-[var(--muted)]">Mix settings</summary>
        <div className="mt-2 space-y-2">
          <label className="block text-xs">Ruleset JSON<input aria-label={slot.label + " ruleset JSON"} type="file" accept=".json" disabled={!file} className={control + " block w-full"} onChange={event => { const f = event.target.files?.[0]; event.target.value = ""; if (f) void load(f, true); }} /></label>
          <div className="flex flex-wrap gap-3 text-xs">
            <label>Up axis <select className={control} value={up} onChange={e => { updateDraft({ ...draft, up: e.target.value as UpAxis }); }}><option value="y">Y-up</option><option value="z">Z-up</option></select></label>
            <label>Units <select className={control} value={unit} onChange={e => { updateDraft({ ...draft, unit: e.target.value as UnitName }); }}>{Object.keys(UNIT_TO_FEET).map(u => <option key={u}>{u}</option>)}</select></label>
          </div>
          <p className="text-xs">{!hasDraft && result?.estimated ? "Estimated mix" : hasMix ? "Specified mix" : "Automatic mix"}{hasMix && " · " + Number(total.toFixed(2)) + "% of 100%"}</p>
          {LATTICE_SLOTS.map(s => <label key={s.id} className="flex items-center justify-between gap-1 text-xs">{s.name}<span>
            <input type="number" min="0" max="100" step="any" placeholder="0" value={activeMix[s.id] ?? ""} className="w-14 rounded bg-[var(--panel-soft)] px-1"
              onChange={e => { const next = { ...activeMix }; if (e.target.value === "") delete next[s.id]; else next[s.id] = Math.min(100, Math.max(0, Number(e.target.value) || 0)); updateDraft({ ...draft, mix: next }); }} /> %</span></label>)}
          {hasMix && <button className={control} onClick={() => { updateDraft({ ...draft, mix: {} }); }}>Use automatic mix</button>}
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
    {saveStatus && <p role="status" className="mt-1 text-xs">{saveStatus}</p>}
    {result && <div className="mt-2 flex flex-wrap gap-2">
      <button className={control} aria-pressed={viewing} onClick={show}>{hasDraft ? "View previous interior" : "View interior"}</button>
      <a className={control} href={result.url} download={result.form.mesh.filename}>Download OBJ</a>
    </div>}
    {result && viewing && <>
      {hasDraft && <p className="mt-2 text-xs">Last generated interior · {result.form.mesh.filename}</p>}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={seeThrough} onChange={e=>setSeeThrough(e.target.checked)} />Ghosted view</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={ghost} onChange={e=>setGhost(e.target.checked)} />Ghost source outline</label>
      </div>
      <Viewer form={result.form} source={result.source} ghost={ghost}
        colors={materialColors} ghostColors={seeThrough ? ghostColors : undefined} opacity={seeThrough ? ghostOpacity : undefined} />
      <Drawings sheets={result.sheets} form={result.form} />
      {result.explanation && <section className="mt-4 space-y-2 text-sm">
        <h4 className="font-semibold">How this interior was generated</h4>
        {result.explanation.map(item => <p key={item}>{item}</p>)}
      </section>}
    </>}
  </article>;
}

export default function InteriorGenerator() {
  const [viewing, setViewing] = useState("");
  useEffect(() => {
    try {
      const id = localStorage.getItem("interior-generator:viewing");
      if (slots.some(slot => slot.id === id)) setViewing(id!);
    } catch { /* The viewer also works without saved preferences. */ }
  }, []);

  function showInterior(id: string) {
    setViewing(id);
    try { localStorage.setItem("interior-generator:viewing", id); } catch { /* optional preference */ }
  }
  return <main className="min-h-screen space-y-5 p-4">
    <header className="flex flex-wrap items-center gap-4"><h1 className="text-xl font-semibold">Interior Generator</h1><AppNav /></header>
    <p className="text-sm text-[var(--muted)]">Choose an OBJ and check its units in Mix settings. Generation traces the walls and checks for space for a continuous exit stair and 6′ × 7′ exterior double doors.</p>
    <div className="grid gap-4 lg:grid-cols-3">{families.map(family => <section key={family} className="min-w-0 space-y-3">
      <h2 className="text-lg font-semibold" style={{ color: CATEGORY_COLORS[family === "Hybrid" ? "Office" : family] }}>{family === "Hybrid" ? "Workspace" : family}</h2>
      {slots.filter(s => s.family === family).map(slot => <InteriorSlot key={slot.id} slot={slot} viewing={viewing === slot.id} show={() => showInterior(slot.id)} />)}
    </section>)}</div>
  </main>;
}
