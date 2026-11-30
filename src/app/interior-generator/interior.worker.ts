import { parseObj } from "@/components/lattice/parseObj";
import { analyzeHybrid, type Family, type HybridRuleset } from "@/components/hybrid/analyzeHybrid";
import type { ImportedObj, UnitName, UpAxis } from "@/components/lattice/types";
import { readMix, type Mix } from "./generate";
import type { ManifoldToplevel } from "manifold-3d";
import { buildInterior } from "./walls";

async function loadAreaEngine(): Promise<ManifoldToplevel> {
  const entry = "/geometry-runtime/manifold-3.5.3/manifold.js";
  const { default: createManifold } = await import(/* webpackIgnore: true */ entry);
  const engine: ManifoldToplevel = await createManifold();
  engine.setup();
  return engine;
}

type Request = {source: File | ImportedObj; ruleset?: HybridRuleset; family: Family; unit: UnitName; up: UpAxis; mix: Mix; elevator?: boolean};
self.onmessage = async ({data}: MessageEvent<Request>) => {
  try {
    const source = data.source instanceof File ? parseObj(await data.source.text(), data.source.name) : data.source;
    const estimated = !Object.keys(data.mix).length;
    const analysis = estimated || !data.ruleset ? analyzeHybrid(source, data.family, data.unit, data.up) : undefined;
    const mix = estimated && analysis?.fits.some(fit => fit.percent > 0) ? readMix(analysis.fits) : data.mix;
    const ruleset = data.ruleset ?? analysis?.ruleset;
    const {obj,sheets,warnings,explanation} = buildInterior(await loadAreaEngine(), source, data.up, data.unit, mix, ruleset, data.elevator, data.family === "Lobby" && !data.elevator);
    const name = source.filename.replace(/\.obj$/i, "") + "-interior.obj";
    self.postMessage({mesh:parseObj(obj,name), source, sheets, warnings, explanation, blob:new Blob([obj],{type:"text/plain"}), mix, ruleset, estimated});
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : "Could not generate an interior."});
  }
};
