
"use client";

import { useMemo, useRef, useState } from "react";
import { combinedBoundsSpec } from "../lattice/objFidelity";
import { resolvedUp, UNIT_TO_FEET, type ImportedObj, type UnitName, type UpAxisMode } from "../lattice/types";
import AnalysisViewport, { createCameraBus } from "./AnalysisViewport";
import { matchedFrame } from "./analysisViewer";
import type { ArchDescriptorId, DescriptorResult, FormDescriptorEvaluation } from "./objDescriptorAnalysis";
import { presentLayers } from "./presentEvidence";

type Row = { id: string; name: string; mesh: ImportedObj | null; baseline?: FormDescriptorEvaluation; refined?: FormDescriptorEvaluation };
const measurements: Record<string, string> = {
  verifiedFloorFt2: "Verified covered floor (ft²)",
  verifiedExteriorTerraceFt2: "Verified exterior terrace (ft²)",
  possibleExteriorTerraceFt2: "Possible exterior terrace (ft²)",
  roofFt2: "Roof lids (ft²)",
  openVoidFt2: "Open-sky void bases (ft²)",
  solidOrUnverifiedAirFt2: "Solid or unverified air (ft²)",
  obstructedFt2: "Obstructed floor samples (ft²)",
  insufficientClearanceFt2: "Insufficient-clearance samples (ft²)",
  unverifiedLevelFt2: "Unverified or excluded levels (ft²)",
  unverifiedSurfaceFt2: "Unverified surface classes (ft²)",
  largestQualifyingFt2: "Largest qualifying field (ft²)",
  combinedQualifyingFt2: "Combined qualifying fields (ft²)",
  largestQualifyingPercent: "Largest field share (%)",
  combinedQualifyingPercent: "Combined qualifying share (%)",
  largestFixedHeightFt3: "Largest fixed-height volume (ft³)",
  combinedFixedHeightFt3: "Combined fixed-height volume (ft³)",
  largestSampledClearFt3: "Largest measured clear volume (ft³)",
  raysTested: "Same-floor sightlines tested",
  raysClear: "Clear same-floor sightlines",
  clearRayPercent: "Same-floor sightline coverage (%)",
  distinctPairsTested: "Distinct region pairs tested",
  distinctPairsConnected: "Distinct region pairs connected",
  meanSightlineFeet: "Mean clear sightline (ft)",
  visibleGatheringLocations: "Visible gathering locations",
  viewingOriginCoveragePercent: "Connected viewing positions (%)",
  visuallyConnectedRegionFt2: "Area of distinct regions with a verified sightline (ft²)",
  visuallyConnectedRegionPercent: "Area linked by a verified sightline (% of covered floor)",
  blueRegionFt2: "Highlighted viewing area (ft²)",
  boundedViewingRegions: "Source-bounded viewing regions",
  connectedFloorFt2: "Covered floor on a verified local network (ft²)",
  connectedFloorPercent: "Verified local network coverage (%)",
  linkedRegionFloorFt2: "Floor linked across distinct spaces (ft²)",
  linkedRegionFloorPercent: "Floor linked across distinct spaces (%)",
  verifiedInterfaces: "Physically crossed source-checked openings",
  distinctGatheringFootprints: "Distinct gathering proposals",
  reachedGatheringFootprints: "Gathering locations with verified access",
  integratedGatheringFootprints: "Gathering locations with integrated local access",
  reachedGatheringFt2: "Reached gathering area (ft²)",
  integratedGatheringFt2: "Integrated gathering area (ft²)",
  reachedFloorPercent: "Verified floor served (%)",
  integratedFloorPercent: "Verified floor with integrated gathering access (%)",
  unverifiedGatheringFootprints: "Unverified gathering footprints",
  localWalkSearchCapped: "Local searches that reached their limit",
  doubleHeightFt2: "Covered double-height area (ft²)",
  doubleHeightFt3: "Covered double-height clear volume (ft³)",
  doubleHeightPercent: "Covered double-height area (%)",
  doubleHeightRegions: "Covered double-height regions",
  regionDistribution: "Double-height region sizes",
  airRejectedFt2: "Tall sampled floor rejected by the air test (ft²)",
  smallFragmentsExcludedFt2: "Small double-height fragments excluded (ft²)",
  proposedGatheringFootprints: "Focal footprints proposed for review",
  undifferentiatedGatheringCoresRejected: "Undifferentiated core proposals rejected",
};

function score(result?: DescriptorResult) {
  if (!result || !Number.isFinite(result.absoluteScore)) return "—";
  return result.absoluteScore.toFixed(2);
}

function extrema(entries: { row: Row; result?: DescriptorResult }[]) {
  const ranked = entries.filter(x => x.result && Number.isFinite(x.result.absoluteScore))
    .sort((a, b) => a.result!.absoluteScore - b.result!.absoluteScore || a.row.id.localeCompare(b.row.id));
  if (!ranked.length) return "No completed scores";
  const low = ranked[0], high = ranked[ranked.length - 1];
  return "Low " + low.row.id + " " + score(low.result) + " · High " + high.row.id + " " + score(high.result);
}

export default function RefinementComparison({ rows, selectedId, descriptorId, unit, upAxisMode }: {
  rows: Row[]; selectedId: string; descriptorId: ArchDescriptorId; unit: UnitName; upAxisMode: UpAxisMode;
}) {
  const [openEvidence, setOpenEvidence] = useState(false);
  const [showFloor, setShowFloor] = useState(false);
  const [inspection, setInspection] = useState<{ id: string; selectedId: string } | null>(null);
  const [floorLayer, setFloorLayer] = useState("all");
  const evidenceDetails = useRef<HTMLDetailsElement>(null);
  const camera = useRef(createCameraBus()).current;
  const compared = rows.filter(r => r.mesh && (r.baseline || r.refined)).map(row => ({
    row, baseline: row.baseline?.descriptors.find(d => d.id === descriptorId),
    candidate: row.refined?.descriptors.find(d => d.id === descriptorId),
  }));
  const picked = compared.find(x => x.row.id === (inspection?.selectedId === selectedId ? inspection.id : selectedId)) ?? compared[0];
  const mesh = picked?.row.mesh;
  const unitScale = UNIT_TO_FEET[unit];
  const up = mesh ? resolvedUp(mesh.upAxis, upAxisMode) : "z";
  const frame = useMemo(() => mesh ? matchedFrame([combinedBoundsSpec(mesh, unitScale, up).size]) : null, [mesh, unitScale, up]);
  if (!picked || !mesh || !frame) return null;
  const evidence = picked.candidate?.evidence;
  const floorLayers = evidence?.reviewLayers ?? [];

  return <section className="space-y-2 rounded border p-3 text-[12px]" style={{ borderColor: "var(--line)" }} aria-label="Published and candidate comparison">
    <h2 className="font-semibold">Published and candidate · {picked.candidate?.name ?? picked.baseline?.name}</h2>
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead><tr><th scope="col">Typology</th><th scope="col">Published</th><th scope="col">Refined</th><th scope="col">Verified floor</th><th scope="col">Candidate status</th></tr></thead>
        <tbody>{compared.map(({ row, baseline, candidate }) => <tr key={row.id} className="border-t" style={{ borderColor: "var(--line)" }}>
          <th scope="row" className="py-1 pr-2 font-normal">{row.id} · {row.name}<span className="block text-[11px]" style={{ color: "var(--muted)" }}>{row.mesh?.filename}</span></th>
          <td>{score(baseline)}</td><td>{score(candidate)}</td>
          <td>{candidate?.evidence?.measurements.verifiedFloorFt2 ?? "—"}{candidate?.evidence ? " ft²" : ""}</td>
          <td>{candidate?.unavailableReason ?? row.refined?.error ?? (candidate?.available ? "Measured" : "Pending")}
            {candidate?.evidence?.reviewLayers?.length && Number(candidate.evidence.measurements.verifiedFloorFt2) < 16 ? <button type="button" className="ml-2 underline" onClick={() => {
              setInspection({ id: row.id, selectedId });
              setShowFloor(true);
              setFloorLayer("all");
              if (evidenceDetails.current) {
                evidenceDetails.current.open = true;
                evidenceDetails.current.scrollIntoView({ block: "start" });
              }
            }}>Review {row.id} floor</button> : null}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p>Published {extrema(compared.map(x => ({ row: x.row, result: x.baseline })))}. Refined {extrema(compared.map(x => ({ row: x.row, result: x.candidate })))}.</p>
    <details ref={evidenceDetails} onToggle={event => setOpenEvidence(event.currentTarget.open)}>
      <summary>Compare architectural evidence · {picked.row.id} {picked.row.name}</summary>
      {openEvidence && <>
        <label className="my-2 block"><input type="checkbox" checked={showFloor} onChange={e => setShowFloor(e.target.checked)} /> Inspect floor qualification in the candidate view</label>
        {showFloor && <label>Floor evidence layer{" "}<select value={floorLayer} onChange={e => setFloorLayer(e.target.value)}>
          <option value="all">All surveyed surfaces</option>
          {floorLayers.map(layer => <option key={layer.id} value={layer.id}>{layer.label}</option>)}
        </select></label>}
        <div className="grid gap-2 md:grid-cols-2">
          {[{ title: "Published baseline", result: picked.baseline }, { title: "Refined candidate", result: picked.candidate }].map(({ title, result }, index) => {
            const layers = index === 1 && showFloor ? floorLayers.filter(layer => floorLayer === "all" || layer.id === floorLayer) : presentLayers(result?.evidence?.layers ?? [], descriptorId);
            return <div key={title} className="rounded border p-2" style={{ borderColor: "var(--line)" }}>
              <p>{title} · {score(result)} · {result?.version ?? "Pending"}{result?.evidence?.measurements.geometryRevision ? " · " + result.evidence.measurements.geometryRevision : ""}</p>
              <div className="min-w-0" style={{ height: 360 }} data-refinement-evidence-view={index === 0 ? "published" : "candidate"}>
                <AnalysisViewport mesh={mesh} upAxisMode={upAxisMode} up={up} unitScale={unitScale} view={showFloor ? "plan" : "isometric"}
                  {...frame} resetKey={0} sync panelId={title} bus={camera} showMesh markers={[]} evidenceRays={[]}
                  layers={layers} fieldCells={null} fieldAnchor={null} fieldOpacity={null} shellCells={null} contextCells={null}
                  cellFeet={1} opacity={.7} clip={null} cutSegments={[]} discardedNormal={null} label={title} />
              </div>
              {layers.length > 0 && <ul className="flex flex-wrap gap-x-3">{layers.map(layer =>
                <li key={layer.id}><span aria-hidden="true" style={{ color: layer.color }}>● </span><span>{layer.label}</span></li>)}</ul>}
            </div>;
          })}
        </div>
        {evidence && <div className="mt-2 grid gap-3 md:grid-cols-2">
          <dl className="grid grid-cols-[1fr_auto] gap-x-3">
            {Object.entries(evidence.measurements).filter(([name]) => measurements[name]).map(([name, value]) =>
              <div key={name} className="contents"><dt>{measurements[name]}</dt>
                <dd>{typeof value === "number" ? value.toLocaleString("en-US", { maximumFractionDigits: 2 }) : value || "—"}</dd></div>)}
          </dl>
          <div>
            {evidence.components.map(c => <div key={c.name}>{c.name} · {Math.round(c.weight * 100)}% · {c.formula}</div>)}
            {evidence.notes.map(note => <p className="mt-1" key={note}>{note}</p>)}
          </div>
        </div>}
      </>}
    </details>
  </section>;
}
