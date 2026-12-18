"use client";

import { gatheringComparison, gatheringScoreRanks } from "./gatheringComparison";
import GatheringCandidatePanel from './GatheringCandidatePanel';
import CriteriaBoardPanel from "./CriteriaBoardPanel";
import type { CriteriaBoardMetrics } from "./criteriaBoard";
import { comparisonLayers } from "./comparisonLayers";
import { REFINEMENT_VERSIONS } from "./descriptorVersion";
import { useEffect, useMemo, useRef, useState } from "react";
import AnalysisViewport, { createCameraBus } from "./AnalysisViewport";
import { ARCH_DESCRIPTORS } from "./objDescriptorAnalysis";
import { VISIBLE_DESCRIPTORS } from './visibleDescriptors';
import type { ArchDescriptorId, FormDescriptorEvaluation } from "./objDescriptorAnalysis";
import type { ImportedObj, TileModel, UpAxis, UpAxisMode, UnitName } from "../lattice/types";
import { fileToSpec, resolvedUp, UNIT_TO_FEET, unpackCell } from "../lattice/types";
import { combinedBoundsSpec } from "../lattice/objFidelity";
import { annotationSizes, BOARD_LAYOUT, BOARD_PRESETS, boardLineWidth, comparisonBoardSvg, paintComparisonBoard, paintGoldRegions, placeSection, sectionMapper, type BoardModel, type BoardRegion, type DrawContext, type ScoreMetric } from "./comparisonBoard";
import { legendFromLayers, legendKind, projectLayers } from "./boardEvidence";
import type { BoardOverlay } from "./comparisonBoard";
import { ARROW_OPACITY_STANDARD, ARROW_WIDTH_STANDARD, GRAPHIC, VOLUME_OPACITY_STANDARD } from "./graphicStyle";
import { presentationEmptyNote } from "./presentEvidence";
import { openVolumeComparisonNote, openVolumeSummary } from "./openVolumeSummary";
import type { EvidenceLayer } from "./v4/evidence";
import { selectCentralizedReviewPair, selectDescriptorExtremes, type ComparedForm } from "./comparisonSelection";
import { buildDescriptorEvidence, cellCenter, geometryContentRevision, resolveEvidence, spatialCategoriesForDescriptor, type SpatialEvidenceCategory } from "./descriptorEvidence";
import { ANALYSIS_MARKER_NOTE, ANALYSIS_MARKER_SCALE, ANALYSIS_OPACITY_STANDARD, matchedFrame, worldClippingPlane, type AnalysisView } from "./analysisViewer";
import type { Vec3 } from "./geometryView";
import {
  architecturalEdges,
  cellCutPolygon,
  cellMeetsPlane,
  comparisonScale,
  defaultSectionPlane,
  meshBounds,
  planeFromOrientation,
  projectPoint,
  rotatePlane,
  sectionTriangles,
  simplifySegments,
  translatePlane,
  visibleElevation,
  type SectionOrientation,
  type Triangle,
} from "./meshSection";
import { diagnoseOpenVolume, openVolumeRegions } from "./openVolume";
import { classifyPassingRay, displaySlab, highlightedPermeabilityRay, PERMEABILITY_DIRECTIONS, permeabilityRayKey, slabAxis, slabTFromOffset } from "./openVolumeDisplay";
import { CLEARANCE_MIN_AREA, measureSurfaceClearance } from "./openVolumeClearance";
import { descriptorFigures } from "./descriptorV2";

const GOLD = "#D6AD4F";

export type ComparisonRow = {
  centralizedReview?: FormDescriptorEvaluation["descriptors"][number];
  slotId: string;
  code: string;
  name: string;
  mesh: ImportedObj | null;
  result?: FormDescriptorEvaluation;
  model?: TileModel;
};

type Side = "least" | "most";

function specTriangles(mesh: ImportedObj, unitScale: number, up: UpAxis): Triangle[] {
  const triangles: Triangle[] = [];
  const positions = mesh.positions;
  const toSpec = (index: number): Vec3 => {
    const [x, y, z] = fileToSpec(positions[index * 3] ?? 0, positions[index * 3 + 1] ?? 0, positions[index * 3 + 2] ?? 0, up);
    return [x * unitScale, y * unitScale, z * unitScale];
  };
  for (const face of mesh.faces) {
    for (let index = 1; index < face.vertices.length - 1; index += 1) {
      triangles.push({
        a: toSpec(face.vertices[0]),
        b: toSpec(face.vertices[index]),
        c: toSpec(face.vertices[index + 1]),
      });
    }
  }
  return triangles;
}

function readPngSize(bytes: Uint8Array) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (signature.some((value, index) => bytes[index] !== value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Browser canvas styles accept gradients. The board painter only writes color strings. */
function browserDrawContext(ctx: CanvasRenderingContext2D): DrawContext {
  return {
    get fillStyle() {
      return typeof ctx.fillStyle === "string" ? ctx.fillStyle : "#000000";
    },
    set fillStyle(value: string) {
      ctx.fillStyle = value;
    },
    get strokeStyle() {
      return typeof ctx.strokeStyle === "string" ? ctx.strokeStyle : "#000000";
    },
    set strokeStyle(value: string) {
      ctx.strokeStyle = value;
    },
    get lineWidth() {
      return ctx.lineWidth;
    },
    set lineWidth(value: number) {
      ctx.lineWidth = value;
    },
    get font() {
      return ctx.font;
    },
    set font(value: string) {
      ctx.font = value;
    },
    get globalAlpha() {
      return ctx.globalAlpha;
    },
    set globalAlpha(value: number) {
      ctx.globalAlpha = value;
    },
    fillRect(x, y, w, h) {
      ctx.fillRect(x, y, w, h);
    },
    strokeRect(x, y, w, h) {
      ctx.strokeRect(x, y, w, h);
    },
    beginPath() {
      ctx.beginPath();
    },
    moveTo(x, y) {
      ctx.moveTo(x, y);
    },
    lineTo(x, y) {
      ctx.lineTo(x, y);
    },
    closePath() {
      ctx.closePath();
    },
    stroke() {
      ctx.stroke();
    },
    fill() {
      ctx.fill();
    },
    fillText(text, x, y) {
      ctx.fillText(text, x, y);
    },
    setLineDash(segments) {
      ctx.setLineDash(segments);
    },
  };
}

/** Legend built from the layers that are drawn right now, with per-layer toggles. */
function EvidenceLegend({
  layers,
  hidden,
  onToggle,
  side,
}: {
  layers: EvidenceLayer[];
  hidden: Set<string>;
  onToggle: (id: string) => void;
  side: Side;
}) {
  if (!layers.length) return null;
  return (
    <ul className="grid gap-1 text-[10px] sm:grid-cols-2" data-evidence-legend={side} style={{ color: "#F7F6F5" }}>
      {layers.map((layer) => {
        const kind = legendKind(layer);
        const off = hidden.has(layer.id);
        const sampled = layer.shown < layer.total ? ` · ${layer.shown} of ${layer.total} drawn` : "";
        return (
          <li key={layer.id} className="flex items-start gap-2">
            <button
              type="button"
              aria-pressed={!off}
              aria-label={`${off ? "Show" : "Hide"} ${layer.label}`}
              className="mt-[2px] inline-flex h-[12px] w-[22px] shrink-0 items-center justify-center rounded-[2px] border"
              style={{ borderColor: off ? "#B9BEC6" : layer.color, background: off ? "transparent" : kind === "patch" ? layer.color : "transparent", opacity: off ? 0.5 : 1 }}
              onClick={() => onToggle(layer.id)}
            >
              {kind === "line" && <span className="block h-0 w-[16px]" style={{ borderTop: `2px ${layer.lineStyle === "dotted" ? "dotted" : layer.lineStyle === "dashed" ? "dashed" : "solid"} ${layer.color}` }} />}
              {kind === "point" && (
                <span
                  className="block h-[7px] w-[7px]"
                  style={{
                    background: layer.color,
                    transform: layer.pointShape === "diamond" ? "rotate(45deg)" : undefined,
                    borderRadius: layer.pointShape === "circle" || !layer.pointShape ? "50%" : 0,
                  }}
                />
              )}
            </button>
            <span style={{ opacity: off ? 0.5 : 1 }}>
              {layer.label}{sampled}
              <span style={{ color: "#B9BEC6" }}> · {layer.status}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function SectionCanvas({ lines, regions, overlays = [], label }: { lines: BoardModel["leastLines"]; regions: BoardRegion[]; overlays?: BoardOverlay[]; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, 640, 360);
    paintGoldRegions(browserDrawContext(ctx), regions, 360);
    for (const role of ["secondary", "silhouette", "cut"] as const) {
      ctx.strokeStyle = role === "cut" ? GRAPHIC.colors.massingFill : GRAPHIC.colors.massingEdge;
      ctx.lineWidth = boardLineWidth(role, 360);
      ctx.lineJoin = role === "cut" ? "miter" : "round";
      ctx.lineCap = role === "cut" ? "butt" : "round";
      for (const line of lines) {
        if (line.role !== role) continue;
        ctx.beginPath();
        ctx.moveTo(line.x1, line.y1);
        ctx.lineTo(line.x2, line.y2);
        ctx.stroke();
      }
    }
    for (const overlay of overlays) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, overlay.alpha + 0.35);
      ctx.fillStyle = overlay.color;
      ctx.strokeStyle = overlay.color;
      ctx.lineWidth = overlay.dashed ? 1 : 1.4;
      ctx.setLineDash(overlay.dashed ? [5, 4] : []);
      for (const polygon of overlay.polygons) {
        if (polygon.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(polygon[0][0], polygon[0][1]);
        for (const point of polygon.slice(1)) ctx.lineTo(point[0], point[1]);
        ctx.closePath();
        ctx.fill();
      }
      for (const line of overlay.lines) {
        ctx.beginPath();
        ctx.moveTo(line.x1, line.y1);
        ctx.lineTo(line.x2, line.y2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      for (const point of overlay.points) {
        ctx.beginPath();
        ctx.arc(point[0], point[1], 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.font = "11px Arial, Helvetica, sans-serif";
      ctx.fillStyle = "#F7F6F5";
      for (const item of overlay.labels) ctx.fillText(item.text, item.x + 4, item.y - 4);
      ctx.restore();
    }
  }, [lines, overlays, regions]);
  return <canvas ref={ref} aria-label={label} className="h-full w-full" style={{ objectFit: "contain" }} />;
}

function PermeabilityFaceMap({
  rays,
  selected,
  onSelect,
}: {
  rays: Array<{ origin: [number, number, number]; end: [number, number, number]; direction: [number, number, number]; passed: boolean }>;
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  if (!rays.length) return null;
  const direction = rays[0].direction;
  const axes = [0, 1, 2].filter((axis) => direction[axis] === 0);
  const [rowAxis, colAxis] = axes;
  const rows = [...new Set(rays.map((ray) => ray.origin[rowAxis]))].sort((left, right) => left - right);
  const cols = [...new Set(rays.map((ray) => ray.origin[colAxis]))].sort((left, right) => left - right);
  const labels = ["X", "Y", "Z"];
  const activeKey = selected ?? (() => {
    const highlighted = highlightedPermeabilityRay(rays);
    return highlighted ? permeabilityRayKey(highlighted) : null;
  })();
  const active = rays.find((ray) => permeabilityRayKey(ray) === activeKey);
  const placement = active?.passed ? classifyPassingRay(active, rays) : null;
  const placementText = placement === "between"
    ? "Occupied columns bracket it within three cells."
    : placement === "around"
      ? "This column misses the mass and crosses envelope air."
      : placement === "uncertain"
        ? "Occupied columns bracket it farther than three cells."
        : "";
  const directionLabel = PERMEABILITY_DIRECTIONS.find((item) => item.direction.every((value, index) => value === direction[index]))?.label;
  return (
    <div className="mt-1" data-permeability-map>
      <p className="text-[10px]" style={{ color: "#B9BEC6" }}>
        {directionLabel} column grid. Rows {labels[rowAxis]}, columns {labels[colAxis]}. This is the evaluator&apos;s test grid, not a floor plan.
      </p>
      {active && (
        <p className="text-[10px]" style={{ color: "#F7F6F5" }}>
          Selected {directionLabel} test {active.passed ? "passed" : "blocked"}. Origin cell {active.origin.join(", ")}. {active.passed ? "Exit cell" : "First occupied cell"} {active.end.join(", ")}. {placementText}
        </p>
      )}
      <div className="mt-1 inline-grid gap-px" style={{ gridTemplateColumns: `repeat(${cols.length}, 9px)` }}>
        {rows.map((row) => cols.map((col) => {
          const ray = rays.find((item) => item.origin[rowAxis] === row && item.origin[colAxis] === col);
          if (!ray) return <span key={`${row}:${col}`} />;
          const key = permeabilityRayKey(ray);
          const active = key === activeKey;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              aria-label={`${ray.passed ? "Passed" : "Blocked"} test at ${ray.origin.join(", ")}`}
              className="h-[9px] w-[9px] rounded-[1px]"
              style={{
                background: ray.passed ? "#71BEDA" : "#B9BEC6",
                outline: active ? "2px solid #D6AD4F" : "1px solid transparent",
              }}
              onClick={() => onSelect(key)}
            >{ray.passed ? null : <span className="mx-auto block h-[3px] w-[3px] rounded-full" style={{ background: "#D6AD4F" }} />}</button>
          );
        }))}
      </div>
    </div>
  );
}

export default function DescriptorComparison({
  rows,
  boardRows = rows,
  descriptorId,
  onDescriptor,
  onReviewCentralized,
  unit,
  upAxisMode,
  refined = false,
  correctedViews = false,
}: {
  rows: ComparisonRow[];
  boardRows?: ComparisonRow[];
  refined?: boolean;
  correctedViews?: boolean;
  descriptorId: ArchDescriptorId;
  onDescriptor: (id: ArchDescriptorId) => void;
  onReviewCentralized?: (meshId: string, floorFeet?: number) => void;
  unit: UnitName;
  upAxisMode: UpAxisMode;
}) {
  const [rankAcrossGroups, setRankAcrossGroups] = useState(true);
  const [view, setView] = useState<AnalysisView | "technical">("isometric");
  const [viewReset, setViewReset] = useState(0);
  const [scaleMode, setScaleMode] = useState<"physical" | "fit">("physical");
  const [showAnalysis, setShowAnalysis] = useState(true);
  const [showNumbers, setShowNumbers] = useState(true);
  const [showFills, setShowFills] = useState(true);
  const [showEdges, setShowEdges] = useState(true);
  const [analysisOnly, setAnalysisOnly] = useState(false);
  const [opacity, setOpacity] = useState(ANALYSIS_OPACITY_STANDARD);
  const [arrowOpacity, setArrowOpacity] = useState(ARROW_OPACITY_STANDARD);
  const [volumeOpacity, setVolumeOpacity] = useState(VOLUME_OPACITY_STANDARD);
  const [arrowWidth, setArrowWidth] = useState(ARROW_WIDTH_STANDARD);
  useEffect(() => {
    setOpacity((value) => (value < 0.35 ? ANALYSIS_OPACITY_STANDARD : value));
  }, []);
  useEffect(() => {
    setCategoryId((current) => {
      if (descriptorId === "openVolume") return current === "aggregate" ? "overall" : current;
      return "aggregate";
    });
    setComponentFocus("all");
  }, [descriptorId, refined, correctedViews]);
  const [categoryId, setCategoryId] = useState("overall");
  const [evidenceFocus, setEvidenceFocus] = useState("architectural-open");
  const [diagramMode, setDiagramMode] = useState<"presentation" | "diagnostic">("presentation");
  const [rayDirection, setRayDirection] = useState("+X");
  const [showDirectionRays, setShowDirectionRays] = useState(false);
  const [selectedRay, setSelectedRay] = useState<{ least: string | null; most: string | null }>({ least: null, most: null });
  const [slabT, setSlabT] = useState(0.5);
  const [syncCameras, setSyncCameras] = useState(true);
  const cameraBus = useRef(createCameraBus()).current;
  const [showContext, setShowContext] = useState(true);
  const [sync, setSync] = useState(true);
  const [orientation, setOrientation] = useState<Exclude<SectionOrientation, "custom">>("section-y");
  const [sharedOffset, setSharedOffset] = useState(0);
  const [sharedSpin, setSharedSpin] = useState(0);
  const [offsets, setOffsets] = useState({ least: 0, most: 0 });
  const [spins, setSpins] = useState({ least: 0, most: 0 });
  const [leastPick, setLeastPick] = useState<string | null>(null);
  const [mostPick, setMostPick] = useState<string | null>(null);
  const [preset, setPreset] = useState<(typeof BOARD_PRESETS)[number]["id"] | "custom">("board");
  const [customWidth, setCustomWidth] = useState(7407);
  const [customHeight, setCustomHeight] = useState(2160);
  const [preview, setPreview] = useState(false);
  const [exportNote, setExportNote] = useState("");
  /** v4 evidence layers switched off by the user, per descriptor. */
  const [hiddenLayers, setHiddenLayers] = useState<Record<string, string[]>>({ centralized: ["ce-primary", "ce-secondary", "ce-regions", "ce-relationships", "ce-centroids"] });
  /** v4 component focus: show only layers that support this component. */
  const [componentFocus, setComponentFocus] = useState<string>("all");
  const [seatOnPlate, setSeatOnPlate] = useState(false);
  const [showBlockedRays, setShowBlockedRays] = useState(false);
  const [mergeFaces, setMergeFaces] = useState(false);
  useEffect(() => {
    setComponentFocus("all");
  }, [descriptorId]);
  const hiddenSet = useMemo(() => new Set(hiddenLayers[descriptorId] ?? []), [hiddenLayers, descriptorId]);
  function toggleLayer(id: string) {
    setHiddenLayers((current) => {
      const list = current[descriptorId] ?? [];
      return { ...current, [descriptorId]: list.includes(id) ? list.filter((item) => item !== id) : [...list, id] };
    });
  }

  const unitScale = UNIT_TO_FEET[unit];
  const method = refined ? REFINEMENT_VERSIONS.centralized : rows.some(r=>r.result?.descriptors.some(d=>d.version==="centralized-area-v4.0.0")) ? "centralized-area-v4.0.0" : rows.some(r=>r.result?.descriptors.some(d=>d.id==='centralized'&&d.version==='centralized-floor-v3.0.0')) ? 'centralized-floor-v3.0.0' : 'centralized-verified-v2.0.0';
  const verifiedCentralizedPresent = descriptorId==='centralized' && rows.some(r=>r.result?.descriptors.some(d=>d.id==='centralized'&&d.version===method));
  const candidateModels = useMemo(() => descriptorId === "centralized" ? rows.flatMap(row => {
    const result = row.result?.descriptors.find(item => item.id === "centralized");
    return row.mesh && row.result?.status === "ready" && result?.version === (refined ? REFINEMENT_VERSIONS.centralized : "centralized-area-v4.0.0") && result.floorResults
      ? [{ id: row.slotId, name: row.mesh.filename, result }] : [];
  }) : [], [rows, descriptorId, refined]);
  const areaRanks = useMemo(() => gatheringScoreRanks(!refined && candidateModels.length ? rows.flatMap(row =>
    row.mesh && row.result?.status === "ready" ? [{ id: row.slotId, result: row.result.descriptors.find(d => d.id === "centralized") }] : []) : []),
    [candidateModels, rows, refined]);
  const [centralizedBasis, setCentralizedBasis] = useState<"building" | "review" | "area">("building");
  const [reviewPicks, setReviewPicks] = useState<readonly [string | null, string | null]>([null, null]);
  const hasBuildingScore = candidateModels.some(model => model.result.available !== false && Number.isFinite(model.result.absoluteScore));
  const areaComparison = descriptorId === "centralized" && !refined && areaRanks.size > 0 && centralizedBasis === "area";
  const candidateReview = descriptorId === "centralized" && !areaComparison && (!hasBuildingScore || centralizedBasis === "review");
  const prepared = useMemo(() => rows.map((row) => {
    const descriptor = row.result?.descriptors.find((item) => item.id === descriptorId);
    const reviewDescriptor = row.centralizedReview ?? descriptor;
    const floorGathering = gatheringComparison(descriptor, row.slotId);
    const gathering = areaComparison && areaRanks.has(row.slotId) ? floorGathering : null;
    const comparisonScore = areaComparison ? gathering?.areaScore : descriptor?.absoluteScore;
    const up = row.mesh ? resolvedUp(row.mesh.upAxis, upAxisMode) : "z";
    const revision = row.mesh ? geometryContentRevision(row.mesh.positions, row.mesh.id) : "";
    const form: ComparedForm = {
      formId: row.slotId,
      slotId: row.slotId,
      meshId: row.mesh?.id ?? "",
      filename: row.mesh?.filename ?? "",
      geometryRevision: revision,
      absoluteScore: comparisonScore ?? null,
      rankSecondary: descriptorId === "sequential"
        ? (descriptor?.components.find((item) => item.name === "Higher Levels Reached")?.raw ?? 0)
        : null,
      circulationFeasible: null,
      eligible: Boolean((!verifiedCentralizedPresent||descriptor?.version===method)&&row.mesh && row.result?.status === "ready" && descriptor && Number.isFinite(comparisonScore)),
      ineligibleReason: verifiedCentralizedPresent&&descriptor?.version!==method ? 'Historical Centralized methodology; excluded from the verified 40/40/20 comparison.' : !row.mesh
        ? "No source OBJ."
        : row.result?.status !== "ready"
          ? "Not evaluated."
          : !descriptor
            ? "Missing score."
            : !Number.isFinite(comparisonScore)
              ? (descriptor.unavailableReason ?? "Unavailable: the geometry offered no evidence.")
              : undefined,
    };
    return { row, form, up, revision, descriptor, reviewDescriptor, gathering, floorGathering };
  }), [rows, descriptorId, upAxisMode, verifiedCentralizedPresent, method, areaComparison, areaRanks]);

  const selection = useMemo(
    () => selectDescriptorExtremes(descriptorId, prepared.map((item) => item.form)),
    [descriptorId, prepared],
  );
  const reviewOptions = candidateReview ? prepared.filter(item => item.row.mesh && item.row.result?.status === "ready" && item.descriptor)
    .map(item => ({
      id: item.form.formId, form: item.form,
      proposal: (item.reviewDescriptor?.floorResults ?? []).some(floor =>
        floor.centralized ? floor.centralized.primaryProposal !== undefined || floor.primary !== undefined
          : floor.candidates?.some(candidate => candidate.focalStatus === "proposed" || candidate.focalStatus === "confirmed")),
    })) : [];
  const reviewPair = selectCentralizedReviewPair(reviewOptions, reviewPicks);
  const leastForm = candidateReview ? reviewPair[0]?.form : selection.leastTies.find((form) => form.formId === leastPick) ?? selection.least;
  const mostForm = candidateReview ? reviewPair[1]?.form : selection.mostTies.find((form) => form.formId === mostPick) ?? selection.most;

  const geometry = useMemo(() => {
    const map = new Map<string, {
      item: (typeof prepared)[number];
      triangles: Triangle[];
      bounds: ReturnType<typeof meshBounds>;
      evidence: ReturnType<typeof buildDescriptorEvidence>;
      categories: SpatialEvidenceCategory[];
      anchor: Vec3;
    }>();
    for (const item of prepared) {
      if (!item.row.mesh || item.row.result?.status === "error") continue;
      const triangles = specTriangles(item.row.mesh, unitScale, item.up);
      const bounds = meshBounds(triangles);
      const occupied = (item.row.model?.variants[0]?.occupied ?? []).map((packed) => unpackCell(packed));
      const regions = descriptorId === "openVolume" ? openVolumeRegions(occupied) : { free: [] as Array<[number, number, number]>, interstitial: [] as Array<[number, number, number]> };
      const diagnosis = descriptorId === "openVolume" ? diagnoseOpenVolume(occupied) : null;
      const located = regions.interstitial.length ? regions.interstitial : regions.free;
      const categories = spatialCategoriesForDescriptor({
        descriptorId,
        descriptorName: item.descriptor?.name ?? descriptorId,
        occupied: descriptorId === "openVolume" ? occupied : [],
        free: descriptorId === "openVolume" ? regions.free : [],
        interstitial: descriptorId === "openVolume" ? regions.interstitial : [],
        permeabilityRays: diagnosis?.rays,
        solidity: diagnosis?.solidity,
        voidComponents: diagnosis?.voids,
        enclosed: diagnosis?.enclosedCells,
        // v4 results carry their own evidence layers; the v3.5 voxel figure is only built for legacy results.
        figure: descriptorId === "openVolume" || item.gathering || item.descriptor?.evidence ? undefined : descriptorFigures(descriptorId, {
          cells: occupied,
          cellFeet: item.row.model?.cellFeet ?? 2,
          bboxFeet: item.row.result?.raw ? [item.row.result.raw.bboxX, item.row.result.raw.bboxY, item.row.result.raw.bboxZ] : undefined,
          occupiedVolumeFeet: item.row.result?.raw?.occupiedVolume,
        }),
      });
      const anchor = combinedBoundsSpec(item.row.mesh, unitScale, item.up).anchor;
      const evidence = resolveEvidence(buildDescriptorEvidence({
        descriptorId,
        descriptorName: item.descriptor?.name ?? descriptorId,
        formId: item.form.formId,
        meshId: item.form.meshId,
        filename: item.form.filename,
        score: item.descriptor?.score ?? 0,
        absoluteScore: item.descriptor?.absoluteScore ?? 0,
        evaluationRecordId: `${item.form.meshId}:${descriptorId}`,
        geometryRevision: item.revision,
        components: item.descriptor?.components.map((component) => ({
          name: component.name,
          value: component.value,
          raw: component.raw,
          rawUnit: component.rawUnit,
        })) ?? [],
        anchor: item.row.model?.anchor ?? null,
        cellFeet: item.row.model?.cellFeet ?? null,
        locatedCells: descriptorId === "openVolume" ? located : undefined,
      }), item.form.formId, item.revision);
      map.set(`${item.form.formId}:${item.form.meshId}`, { item, triangles, bounds, evidence, categories, anchor });
    }
    return map;
  }, [prepared, unitScale, descriptorId]);

  const least = leastForm ? geometry.get(`${leastForm.formId}:${leastForm.meshId}`) ?? null : null;
  const most = mostForm ? geometry.get(`${mostForm.formId}:${mostForm.meshId}`) ?? null : null;
  const displayedCount = new Set([least && leastForm?.formId, most && mostForm?.formId].filter(Boolean)).size;
  const boundaryStudies = useMemo(() => {
    const run = (data: NonNullable<typeof least> | null) => {
      const occupied = data?.categories.find((item) => item.id === "occupied")?.cells ?? [];
      const mesh = data?.item.row.mesh;
      const anchor = data?.item.row.model?.anchor ?? null;
      const cellFeet = data?.item.row.model?.cellFeet ?? 2;
      if (!occupied.length || !mesh || !anchor || !data) return null;
      const clearance = measureSurfaceClearance({
        mesh,
        unitScale,
        up: data.item.up,
        anchor,
        cellFeet,
        occupied,
        minArea: CLEARANCE_MIN_AREA,
      });
      return { clearance, anchor, cellFeet };
    };
    return { least: run(least), most: run(most) };
  }, [least, most, unitScale]);
  const scale = comparisonScale(
    least?.bounds.size ?? [1, 1, 1],
    most?.bounds.size ?? [1, 1, 1],
    scaleMode,
    { width: 640, height: 360 },
  );

  function sectionCaption(current: typeof orientation, offset: number) {
    const facing = current === "plan" ? "Plan" : current === "section-x" ? "Section facing X" : "Section facing Y";
    if (Math.abs(offset) < 0.05) return `${facing}, center`;
    const magnitude = Number.isInteger(offset) ? String(Math.abs(offset)) : Math.abs(offset).toFixed(1);
    return `${facing}, offset ${offset < 0 ? "−" : "+"}${magnitude} ft`;
  }

  function controlsFor(side: Side) {
    return {
      offset: sync ? sharedOffset : offsets[side],
      spin: sync ? sharedSpin : spins[side],
    };
  }

  function cutFor(side: Side, bounds: ReturnType<typeof meshBounds>) {
    const control = controlsFor(side);
    const base = planeFromOrientation(orientation, bounds.center);
    return rotatePlane(translatePlane(base, control.offset), control.spin);
  }

  function panelLines(side: Side, data: NonNullable<typeof least>, width: number, height: number, goldCenters?: Vec3[]) {
    const plane = cutFor(side, data.bounds);
    const cut = sectionTriangles(data.triangles, plane);
    const cellFeet = data.item.row.model?.cellFeet ?? 2;
    const edges = architecturalEdges(data.triangles);
    const silhouette = showContext ? simplifySegments(visibleElevation(edges.silhouette, plane, 8)) : [];
    const secondary = showContext ? simplifySegments(visibleElevation(edges.secondary, plane, 4)) : [];
    const profile = simplifySegments(cut.segments);
    const sourceCenters = goldCenters ?? data.evidence.features.flatMap((feature) => feature.centers);
    const gold = showAnalysis
      ? sourceCenters.filter((center) => cellMeetsPlane(center, cellFeet, plane))
      : [];
    const polygons = gold
      .map((center) => cellCutPolygon(center, cellFeet, plane))
      .filter((polygon) => polygon.length >= 3);
    const fitted = comparisonScale(
      least?.bounds.size ?? data.bounds.size,
      most?.bounds.size ?? data.bounds.size,
      scaleMode,
      { width, height },
    );
    const feet = side === "least" ? fitted.feetPerPixelA : fitted.feetPerPixelB;
    const placed = placeSection(profile, silhouette, polygons, plane.orientation, data.bounds, { x: 0, y: 0, width, height }, feet, secondary);
    const map = sectionMapper(plane.orientation, data.bounds, { x: 0, y: 0, width, height }, feet);
    const overlays = projectLayers(v4Layers(data), map, plane.orientation === "plan" ? null : plane, { showLabels: showNumbers, showFills, showEdges, arrowOpacity, volumeOpacity, arrowWidth });
    return { ...placed, cut, plane, goldCount: gold.length, overlays };
  }

  const frame = useMemo(
    () => {
      const matched=matchedFrame([least?.bounds.size, most?.bounds.size].filter((size): size is Vec3 => !!size));
      return {...matched,fit:Math.max(1,matched.span*1.4)};
    },
    [least, most],
  );
  function focusId() {
    if (descriptorId === "openVolume" && categoryId === "overall") return evidenceFocus;
    return categoryId;
  }

  function drawnCategory(data: NonNullable<typeof least>) {
    return data.categories.find((item) => item.id === focusId()) ?? data.categories.find((item) => item.id === categoryId) ?? data.categories.find((item) => item.available);
  }

  function slabPosition(side: Side, data: NonNullable<typeof least>) {
    if (view === "section-x" || view === "section-y" || view === "plan") {
      const axis = slabAxis(view);
      const onPlane = slabTFromOffset(data.bounds.size[axis], controlsFor(side).offset);
      return Math.max(0, onPlane - 0.12);
    }
    return slabT;
  }

  function categoryCenters(data: NonNullable<typeof least>, side: Side = "least") {
    const category = drawnCategory(data);
    const cellFeet = data.item.row.model?.cellFeet;
    const anchor = data.item.row.model?.anchor;
    if (!category?.available || category.id === "permeability" || !cellFeet || !anchor) return [];
    const marks = displaySlab(category.swatches.length ? category.swatches : category.cells.map((cell) => ({ cell, color: GOLD })), slabAxis(view), slabPosition(side, data));
    return marks.map((mark) => cellCenter(anchor, mark.cell, cellFeet));
  }

  function categoryMarkers(data: NonNullable<typeof least>, side: Side) {
    const category = drawnCategory(data);
    const cellFeet = data.item.row.model?.cellFeet;
    const anchor = data.item.row.model?.anchor;
    if (!category?.available || category.id === "permeability" || !cellFeet || !anchor) return [];
    if (category.id === "architectural-open" && diagramMode === "presentation") return [];
    const source = category.swatches.length ? category.swatches : category.cells.map((cell) => ({ cell, color: GOLD }));
    const fullDiagram = category.id === "aggregate" && (view === "isometric" || view === "elevation");
    const marks = category.id === "architectural-open" || fullDiagram ? source : displaySlab(source, slabAxis(view), slabPosition(side, data));
    const scaleFor = (color: string) => {
      if (category.id === "architectural-open") return 0.88 / ANALYSIS_MARKER_SCALE;
      if (category.id === "low-mass") return 0.62 / ANALYSIS_MARKER_SCALE;
      if (category.id === "aggregate") return (color === "#D6AD4F" ? 2.4 : 1.6) / ANALYSIS_MARKER_SCALE;
      return 1;
    };
    return marks.map((mark) => ({ center: cellCenter(anchor, mark.cell, cellFeet), color: mark.color, scale: scaleFor(mark.color) }));
  }

  function openSpaceLayers(data: NonNullable<typeof least>, side: Side) {
    const study = boundaryStudies[side];
    const empty = {
      field: null as Array<[number, number, number]> | null,
      shell: null as Array<[number, number, number]> | null,
      context: null as Array<[number, number, number]> | null,
      guides: [] as Array<{ a: Vec3; b: Vec3 }>,
      dimensions: [] as Array<{ a: Vec3; b: Vec3 }>,
      volumes: null as Float32Array | null,
      guideColor: "#71BEDA",
      anchor: data.item.row.model?.anchor ?? null,
    };
    if (focusId() !== "architectural-open" || diagramMode !== "presentation" || !study || !empty.anchor) return empty;
    return {
      ...empty,
      guides: study.clearance.outlines,
      dimensions: study.clearance.dimensions,
      volumes: study.clearance.prisms,
    };
  }

  /** v4 evidence layers for a form, after component focus and user toggles. */
  function v4Layers(data: NonNullable<typeof least>, applyHidden = true): EvidenceLayer[] {
    const focus = correctedViews && !refined && descriptorId === "visuallyConnected" ? "all" : componentFocus;
    return comparisonLayers(candidateReview ? data.item.reviewDescriptor : data.item.descriptor, data.item.floorGathering, !refined && areaComparison,
      { componentFocus: candidateReview ? "all" : focus, seatOnPlate, showBlocked: showBlockedRays, mergeFaces },
      applyHidden ? [...hiddenSet] : []);
  }
  const usesV4 = candidateReview || areaComparison || Boolean(least?.item.descriptor?.evidence || most?.item.descriptor?.evidence);

  function rayMeetsPlane(a: Vec3, b: Vec3, plane: { origin: Vec3; normal: Vec3 }, band: number) {
    const signed = (point: Vec3) => plane.normal[0] * (point[0] - plane.origin[0]) + plane.normal[1] * (point[1] - plane.origin[1]) + plane.normal[2] * (point[2] - plane.origin[2]);
    const da = signed(a);
    const db = signed(b);
    return da * db <= 0 || Math.min(Math.abs(da), Math.abs(db)) <= band;
  }

  function directionRays(data: NonNullable<typeof least>) {
    const category = data.categories.find((item) => item.id === "permeability");
    const direction = PERMEABILITY_DIRECTIONS.find((item) => item.id === rayDirection);
    if (!category?.rays.length || !direction) return [];
    return category.rays.filter((ray) => ray.direction[0] === direction.direction[0] && ray.direction[1] === direction.direction[1] && ray.direction[2] === direction.direction[2]);
  }

  function categoryRays(data: NonNullable<typeof least>, side: Side) {
    const cellFeet = data.item.row.model?.cellFeet;
    const anchor = data.item.row.model?.anchor;
    const category = drawnCategory(data);
    if (!category?.available || !cellFeet || !anchor) return [];
    if (category.id === "aggregate" && category.rays.length) {
      return category.rays.map((ray) => ({
        a: cellCenter(anchor, ray.origin, cellFeet),
        b: cellCenter(anchor, ray.end, cellFeet),
        color: ray.color,
        blocked: !ray.passed,
        selected: false,
        prominent: true,
      }));
    }
    if (category.id !== "permeability") return [];
    const group = directionRays(data);
    const chosen = group.find((ray) => permeabilityRayKey(ray) === selectedRay[side]) ?? highlightedPermeabilityRay(group);
    const chosenKey = chosen ? permeabilityRayKey(chosen) : "";
    const visible = showDirectionRays ? group : chosen ? [chosen] : [];
    const plane = view === "section-x" || view === "section-y" || view === "plan" ? cutFor(side, data.bounds) : null;
    return visible
      .filter((ray) => ray.passed ? ray.origin.some((value, index) => value !== ray.end[index]) : true)
      .filter((ray) => {
        if (permeabilityRayKey(ray) === chosenKey) return true;
        if (!plane) return true;
        const a = cellCenter(anchor, ray.origin, cellFeet);
        const b = cellCenter(anchor, ray.end, cellFeet);
        return rayMeetsPlane(a, b, plane, cellFeet * 2);
      })
      .map((ray) => ({
        a: cellCenter(anchor, ray.origin, cellFeet),
        b: cellCenter(anchor, ray.end, cellFeet),
        color: ray.passed ? "#71BEDA" : "#B9BEC6",
        blocked: !ray.passed,
        selected: permeabilityRayKey(ray) === chosenKey,
      }));
  }

  const leastView = view === "technical" && least ? panelLines("least", least, 640, 360, categoryCenters(least, "least")) : null;
  const mostView = view === "technical" && most ? panelLines("most", most, 640, 360, categoryCenters(most, "most")) : null;
  const descriptorName = ARCH_DESCRIPTORS.find((item) => item.id === descriptorId)?.name ?? descriptorId;
  const exportSize = preset === "custom"
    ? { width: Math.round(customWidth), height: Math.round(customHeight) }
    : BOARD_PRESETS.find((item) => item.id === preset) ?? BOARD_PRESETS[0];

  function comparisonRank(item: (typeof prepared)[number]) {
    if (candidateReview) return null;
    if (item.gathering) {
      const rank = areaRanks.get(item.form.formId);
      return rank ? { rank: rank.comparativeRank, cohortSize: rank.cohortSize } : null;
    }
    const result = item.descriptor;
    return result?.comparativeRank !== undefined && result.cohortSize
      ? { rank: result.comparativeRank, cohortSize: result.cohortSize } : null;
  }

  function displayScore(item: (typeof prepared)[number]) {
    const score = item.form.absoluteScore;
    return score != null && Number.isFinite(score) ? score.toFixed(1) + (descriptorId === "sequential" ? " ft" : "") : "Unavailable";
  }

  function makeBoard(width: number, height: number): BoardModel | null {
    if (!least || !most) return null;
    const leastCut = panelLines("least", least, width * BOARD_LAYOUT.panelWidth, height * BOARD_LAYOUT.panelHeight);
    const mostCut = panelLines("most", most, width * BOARD_LAYOUT.panelWidth, height * BOARD_LAYOUT.panelHeight);
    const shiftLine = (line: BoardModel["leastLines"][number], dx: number, dy: number) => ({
      ...line, x1: line.x1 + dx, x2: line.x2 + dx, y1: line.y1 + dy, y2: line.y2 + dy,
    });
    const shiftRegions = (regions: BoardRegion[], dx: number, dy: number) => regions.map((region) => ({
      points: region.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
    }));
    const metrics = (descriptor: NonNullable<typeof least>["item"]["descriptor"]): ScoreMetric[] => (
      descriptor?.components.filter((component) => component.weight > 0).map((component) => ({
        name: component.name,
        value: descriptorId === "sequential" ? (component.raw ?? component.value) : component.value,
        weight: component.weight,
        unavailable: component.status === "unavailable",
      })) ?? []
    );
    const rankText = (item: (typeof prepared)[number]) => {
      const rank = comparisonRank(item);
      return rank ? rank.rank + " of " + rank.cohortSize : null;
    };
    const higherLevelsText = (descriptor: NonNullable<typeof least>["item"]["descriptor"]) => {
      const raw = descriptor?.components.find((item) => item.name === "Higher Levels Reached")?.raw;
      return Number.isFinite(raw) ? `${raw} higher levels` : null;
    };
    const dy = height * BOARD_LAYOUT.panelTop;
    const leastRank = rankText(least.item);
    const mostRank = rankText(most.item);
    const compared = candidateReview ? "Candidate review views. Proposed footprints and approaches await confirmation." : `${selection.note} Least is ${least.item.row.mesh?.filename ?? "the lower form"} at ${leastRank ?? displayScore(least.item)}. Most is ${most.item.row.mesh?.filename ?? "the higher form"} at ${mostRank ?? displayScore(most.item)}.`;
    const panelWidth = width * BOARD_LAYOUT.panelWidth;
    const panelHeight = height * BOARD_LAYOUT.panelHeight;
    const overlaysFor = (side: Side, data: NonNullable<typeof least>, left: number) => {
      if (!showAnalysis || !(data.item.gathering || (candidateReview ? data.item.reviewDescriptor : data.item.descriptor)?.evidence)) return [];
      const plane = cutFor(side, data.bounds);
      const fitted = comparisonScale(least.bounds.size, most.bounds.size, scaleMode, { width: panelWidth, height: panelHeight });
      const feet = side === "least" ? fitted.feetPerPixelA : fitted.feetPerPixelB;
      const map = sectionMapper(plane.orientation, data.bounds, { x: left, y: dy, width: panelWidth, height: panelHeight }, feet);
      return projectLayers(v4Layers(data), map, plane.orientation === "plan" ? null : plane, { showLabels: showNumbers, showFills, showEdges, arrowOpacity, volumeOpacity, arrowWidth });
    };
    const leastOverlays = overlaysFor("least", least, width * BOARD_LAYOUT.left);
    const mostOverlays = overlaysFor("most", most, width * BOARD_LAYOUT.right);
    const drawnLayers = [...v4Layers(least), ...v4Layers(most)].filter((layer) => [...leastOverlays, ...mostOverlays].some((overlay) => overlay.id === layer.id));
    const legendItems = usesV4 ? legendFromLayers(drawnLayers) : undefined;
    const containedRevision = least.item.descriptor?.evidence?.measurements.geometryRevision;
    const v4Notes = refined || (correctedViews && descriptorId === "visuallyConnected") ? [
      "Scoring method " + (least.item.descriptor?.version ?? "unavailable") + ".",
      "Architectural evidence " + (least.item.descriptor?.evidence?.measurements.evidenceRevision ?? "unavailable") + (containedRevision ? " · " + containedRevision : "") + ".",
      orientation === "plan" ? "Plan shows recorded evidence at shared scale." : "Section slices qualified volumes at the cut. Path evidence uses a 6 ft band.",
      ...(refined && descriptorId === "openVolume" ? ["Blue identifies the largest scored field. Gold identifies other qualifying fields."] : []),
    ] : usesV4 ? [
      `Recorded evidence in spec feet${containedRevision ? " · geometry " + containedRevision : ""}. ${orientation === "plan" ? "Plan shows every drawn layer." : "Sections slice qualified volumes at the cut and show associated path evidence within 6 ft."}`,
      descriptorId === "openVolume"
        ? "Grey is the original massing. Cyan shows all qualifying covered regions and their fixed-height volume. Surfaces open to sky are excluded. Use Continuous Field to isolate the largest sheltered field."
        : "Grey is the original massing. Cyan is measured surfaces, volumes, and positions. Yellow is verified routes, sightlines, and measurement directions. Dashed grey is a reference; dotted grey is potential.",
      descriptorId === "sequential"
        ? "Sequential Ascent reports verified vertical gain in feet from the main entry, then higher levels reached. It is not the previous 0–100 Sequential blend. A form with no verified upward connection is 0 and is ranked. Ties keep both measurements."
        : descriptorId === "openVolume"
          ? `${openVolumeComparisonNote(least.item.row.code, least.item.descriptor?.evidence?.measurements)}. ${openVolumeComparisonNote(most.item.row.code, most.item.descriptor?.evidence?.measurements)}. Fixed ${least.item.descriptor?.evidence?.measurements.qualifyingVolumeHeightFt ?? "—"} ft credit height; open sky excluded.`
        : "Absolute score is 0–100 from fixed calibration. Session rank is the form's place among the analyzed forms in this session. A missing characteristic scores 0 and is ranked. NaN is reserved for a processing failure.",
      "Shared architectural scale. Rank is not circulation feasibility.",
    ] : undefined;
    return {
      width,
      height,
      descriptorName,
      title: candidateReview ? "Centralized candidate review" : areaComparison ? "Provisional gathering area comparison" : refined ? "Lowest and highest candidate scores" : "Lowest and highest scored forms for this descriptor",
      leastLabel: `${least.item.row.code}  ${least.item.row.mesh?.filename ?? ""}`,
      mostLabel: `${most.item.row.code}  ${most.item.row.mesh?.filename ?? ""}`,
      leastScore: candidateReview ? "Review view" : usesV4 ? `${descriptorId === "sequential" ? "Gain" : "Score"} ${displayScore(least.item)}` : (leastRank ?? displayScore(least.item)),
      mostScore: candidateReview ? "Review view" : usesV4 ? `${descriptorId === "sequential" ? "Gain" : "Score"} ${displayScore(most.item)}` : (mostRank ?? displayScore(most.item)),
      leastScoreDetail: !candidateReview && usesV4
        ? (descriptorId === "sequential"
          ? `${higherLevelsText(least.item.descriptor) ?? "0 higher levels"} · rank ${leastRank ?? "pending"}`
          : `${areaComparison ? "Provisional area rank" : "Session rank"} ${leastRank ?? "pending"}`)
        : undefined,
      mostScoreDetail: !candidateReview && usesV4
        ? (descriptorId === "sequential"
          ? `${higherLevelsText(most.item.descriptor) ?? "0 higher levels"} · rank ${mostRank ?? "pending"}`
          : `${areaComparison ? "Provisional area rank" : "Session rank"} ${mostRank ?? "pending"}`)
        : undefined,
      leastHeading: candidateReview ? "Review model A" : areaComparison ? "Lowest provisional gathering area score" : descriptorId === "openVolume" ? "Lowest Open Volume Score." : descriptorId === "sequential" ? "Least verified ascent." : usesV4 ? `Lowest ${descriptorName} score.` : undefined,
      mostHeading: candidateReview ? "Review model B" : areaComparison ? "Highest provisional gathering area score" : descriptorId === "openVolume" ? "Highest Open Volume Score." : descriptorId === "sequential" ? "Most verified ascent." : usesV4 ? `Highest ${descriptorName} score.` : undefined,
      leastSection: descriptorId === "openVolume" || usesV4 ? sectionCaption(orientation, controlsFor("least").offset) : undefined,
      mostSection: descriptorId === "openVolume" || usesV4 ? sectionCaption(orientation, controlsFor("most").offset) : undefined,
      notes: candidateReview ? ["Focal proposals await architectural review. The revised building mean includes every verified occupiable floor, with zero for a reviewed floor without a destination."] : areaComparison ? ["Gold marks the largest measured gathering candidate on each floor. The area rank uses the largest candidate in each model. The gathering-area score is out of 100 and carries 40% of the overall score. Building Centralized scores await review."] : usesV4 ? v4Notes : descriptorId === "openVolume" ? [
        "Gold is the clearance above each upper surface when that clearance is above 5 ft.",
        "Clearance at or below 5 ft adds nothing. Credit rises to fully open at 10 ft. Exterior-open samples count as fully open.",
        "Surface Clearance is the Open Volume rating.",
        "Shared architectural scale. Rank is not circulation feasibility.",
      ] : undefined,
      leastLines: leastCut.lines.map((line) => shiftLine(line, width * BOARD_LAYOUT.left, dy)),
      mostLines: mostCut.lines.map((line) => shiftLine(line, width * BOARD_LAYOUT.right, dy)),
      leastRegions: usesV4 ? [] : shiftRegions(leastCut.regions, width * BOARD_LAYOUT.left, dy),
      mostRegions: usesV4 ? [] : shiftRegions(mostCut.regions, width * BOARD_LAYOUT.right, dy),
      leastOverlays,
      mostOverlays,
      legendItems,
      leastMetrics: candidateReview || areaComparison ? [] : metrics(least.item.descriptor),
      mostMetrics: candidateReview || areaComparison ? [] : metrics(most.item.descriptor),
      explanation: descriptorId === "openVolume" && !usesV4
        ? `${compared} Gold marks interstitial raster cells on this cut. It is not verified accessible or occupiable space. Open Volume rank is not circulation feasibility.`
        : compared,
      legend: usesV4
        ? (legendItems?.length ? `Legend lists the ${legendItems.length} evidence layers drawn on this board.` : "No evidence layer meets this cut.")
        : least.evidence.overlayAvailable && showAnalysis ? "Gold marks interstitial raster cells. It is not occupiable space. Shared architectural scale." : "Gold overlay unavailable for this descriptor.",
      orientation: `${orientation}. ${least.evidence.sectionPlaneNote}`,
      scaleLabel: scale.label,
      vectorComplete: true,
      limitation: leastCut.cut.limitation,
    };
  }

  const board = preview ? makeBoard(exportSize.width, exportSize.height) : null;
  const criteriaMetrics = useMemo<CriteriaBoardMetrics>(() => ({
    active: descriptorId, refined, pair: [leastForm?.formId, mostForm?.formId],
    focuses: { [descriptorId]: correctedViews && !refined && descriptorId === "visuallyConnected" ? "all" : componentFocus },
    hidden: hiddenLayers, presentation: { seatOnPlate, showBlocked: showBlockedRays, mergeFaces },
    display: { showAnalysis, showMesh: !analysisOnly, showNumbers, showFills, showEdges, opacity, arrowOpacity, volumeOpacity, arrowWidth },
  }), [descriptorId, refined, leastForm?.formId, mostForm?.formId, correctedViews, componentFocus, hiddenLayers,
    seatOnPlate, showBlockedRays, mergeFaces, showAnalysis, analysisOnly, showNumbers, showFills, showEdges, opacity, arrowOpacity, volumeOpacity, arrowWidth]);

  function setOffset(side: Side, value: number) {
    if (sync) setSharedOffset(value);
    else setOffsets((current) => ({ ...current, [side]: value }));
  }
  function setSpin(side: Side, value: number) {
    if (sync) setSharedSpin(value);
    else setSpins((current) => ({ ...current, [side]: value }));
  }

  function resetView() {
    setSharedOffset(0);
    setSharedSpin(0);
    setOffsets({ least: 0, most: 0 });
    setSpins({ least: 0, most: 0 });
    setOrientation("section-y");
  }

  const rankingResolved = Boolean(candidateReview && least && most) || areaComparison || prepared.some((item) => item.descriptor?.comparativeRank !== undefined);
  function exportBlocked() {
    if (!rankingResolved) {
      setExportNote("Session ranking is not ready. Press Analyze All Forms, then export.");
      return true;
    }
    return false;
  }

  async function exportPng() {
    if (exportBlocked()) return;
    const board = makeBoard(exportSize.width, exportSize.height);
    if (!board) {
      setExportNote("Analyze forms before exporting a comparison.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = board.width;
    canvas.height = board.height;
    if (canvas.width !== board.width || canvas.height !== board.height) {
      setExportNote(`This browser cannot allocate ${board.width}×${board.height}. Choose 1920×1080 and export again.`);
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setExportNote("Canvas export is unavailable in this browser.");
      return;
    }
    paintComparisonBoard(browserDrawContext(ctx), board);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      setExportNote("PNG encoding failed. No file was saved.");
      return;
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const size = readPngSize(bytes);
    if (!size || size.width !== board.width || size.height !== board.height) {
      setExportNote(`Export was ${size?.width ?? 0}×${size?.height ?? 0}, not ${board.width}×${board.height}. The file was not saved.`);
      return;
    }
    download(`descriptor-${descriptorId}-${board.width}x${board.height}.png`, blob);
    setExportNote(`Saved PNG ${size.width}×${size.height}.`);
  }

  function exportSvg() {
    if (exportBlocked()) return;
    const board = makeBoard(exportSize.width, exportSize.height);
    if (!board) {
      setExportNote("Analyze forms before exporting a comparison.");
      return;
    }
    download(`descriptor-${descriptorId}.svg`, new Blob([comparisonBoardSvg(board)], { type: "image/svg+xml" }));
    setExportNote(board.vectorComplete ? "Saved SVG section linework." : "Saved SVG annotations. The 3D shading is not in the vector file.");
  }

  function liveClip(side: Side, data: NonNullable<typeof least>) {
    if (view === "technical" || view === "isometric" || view === "elevation") {
      return { clip: null, segments: [], limitation: null as string | null, normal: null as Vec3 | null };
    }
    const plane = cutFor(side, data.bounds);
    const cut = sectionTriangles(data.triangles, plane);
    return {
      clip: worldClippingPlane(plane, data.anchor, view),
      segments: cut.segments,
      limitation: cut.limitation,
      normal: plane.normal as Vec3,
    };
  }


  const panel = (side: Side, data: NonNullable<typeof least> | null, drawing: typeof leastView) => {
    const clip = data ? liveClip(side, data) : null;
    const gathering = data?.item.gathering;
    const review = data?.item.reviewDescriptor;
    const calculationVersion = (candidateReview ? review?.version : undefined) ?? data?.item.descriptor?.version ?? "v3.5";
    const investigatedFloors = review?.floorResults?.filter(floor => floor.centralized) ?? [];
    const supportedFloors = investigatedFloors.filter(floor => floor.centralized?.verifiedFloor).length;
    const proposedFloors = investigatedFloors.filter(floor => floor.centralized?.primaryProposal !== undefined).length;
    const confirmedFloors = investigatedFloors.filter(floor => floor.primary !== undefined).length;
    const pendingFloors = investigatedFloors.filter(floor => !floor.centralized?.reviewComplete).length;
    const v4 = candidateReview || Boolean(gathering || data?.item.descriptor?.evidence);
    const layers = data && showAnalysis && !v4 ? openSpaceLayers(data, side) : null;
    const evidenceLayers = data && showAnalysis && v4 ? v4Layers(data) : [];
    const legendLayers = data && v4 ? v4Layers(data, false) : [];
    const sessionRank = data ? comparisonRank(data.item) : null;
    const available = Number.isFinite(data?.item.form.absoluteScore);
    return (
      <div className="flex min-h-[420px] flex-col gap-2 rounded border p-2" style={{ borderColor: "var(--line)", background: "#000" }} data-analysis-panel={side}>
        <div className="text-[11px] uppercase tracking-wide" style={{ color: GOLD }}>{candidateReview ? (side === "least" ? "Review model A" : "Review model B") : areaComparison ? (side === "least" ? "Lowest provisional gathering area score" : "Highest provisional gathering area score") : side === "least" ? `Least ${descriptorId === "openVolume" ? "open volume" : descriptorName} on this page` : `Most ${descriptorId === "openVolume" ? "open volume" : descriptorName} on this page`}</div>
        {!data || !data.item.descriptor || !data.item.row.mesh ? (
          <p className="text-[12px]" style={{ color: "var(--muted)" }}>{candidateReview ? "Analyze a model in this program to begin candidate review." : "No eligible form for this side."}</p>
        ) : (
          <>
            <div className="text-[12px]" style={{ color: "#F7F6F5" }} data-calculation-version={calculationVersion}>
              {descriptorName} · {data.item.row.code} · {data.item.row.mesh.filename} · {descriptorId === "openVolume" ? "calculation version " : ""}{calculationVersion}
              {!candidateReview && data.item.descriptor.evidence?.measurements.geometryRevision ? " · " + data.item.descriptor.evidence.measurements.geometryRevision : ""}
            </div>
            {candidateReview ? <div className="space-y-1 text-[12px]">
              <p>{review?.available !== false && Number.isFinite(review?.absoluteScore) ? "Completed review · evidence view" :
                proposedFloors ? "Pending architectural confirmation" : "No source-bounded focal proposal"}</p>
              {onReviewCentralized && <button type="button" className="underline" onClick={() => onReviewCentralized(data.item.form.meshId)}>Review {data.item.row.code} focal space and approaches</button>}
            </div> : <>
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wide" style={{ color: GOLD }}>{descriptorId === "sequential" ? "Verified vertical gain" : areaComparison ? "Provisional gathering area score" : "Absolute score"}</div>
                <div className="text-[28px] font-semibold leading-none" style={{ color: "#F7F6F5" }} data-score-basis={areaComparison ? "gathering-area" : "descriptor"} data-absolute-score={data.item.form.absoluteScore != null && available ? data.item.form.absoluteScore.toFixed(2) : "unavailable"}>
                  {displayScore(data.item)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide" style={{ color: GOLD }}>{descriptorId === "sequential" ? "Higher levels reached" : areaComparison ? "Provisional area rank" : "Session rank"}</div>
                <div className="text-[28px] font-semibold leading-none" style={{ color: "#F7F6F5" }} data-registry-rank={areaComparison ? "unavailable" : sessionRank ? `${sessionRank.rank}/${sessionRank.cohortSize}` : available ? "pending" : "unavailable"}>
                  {descriptorId === "sequential"
                    ? `${data.item.descriptor.components.find((item) => item.name === "Higher Levels Reached")?.raw ?? 0}`
                    : sessionRank ? `${sessionRank.rank} of ${sessionRank.cohortSize}` : available ? "Ranking…" : "Not ranked"}
                </div>
              </div>
              {descriptorId === "sequential" && (
                <div>
                  <div className="text-[11px] uppercase tracking-wide" style={{ color: GOLD }}>Session rank</div>
                  <div className="text-[28px] font-semibold leading-none" style={{ color: "#F7F6F5" }}>
                    {sessionRank ? `${sessionRank.rank} of ${sessionRank.cohortSize}` : available ? "Ranking…" : "Not ranked"}
                  </div>
                </div>
              )}
            </div>
            {gathering ? (
              <ul className="list-disc space-y-1 pl-4 text-[11px]" style={{ color: "#F7F6F5" }}>
                <li><strong>Usable floor:</strong> Gathering area on a 0–100 scale. R{gathering.candidate.region} · Floor {gathering.level} ft · {gathering.candidate.area.toFixed(2)} ft² usable area{gathering.candidate.percent != null && " · " + gathering.candidate.percent.toFixed(1) + "% of this floor (provisional)"}</li>
                <li><strong>Area rank:</strong> Based on the largest measured gathering candidate in each form. Overall Centralized score pending review.</li>
                {!gathering.candidate.patch?.length && <li>Footprint unavailable for this candidate.</li>}
              </ul>
            ) : !available ? (
              <p className="text-[11px]" style={{ color: "#F7F6F5" }}>{data.item.descriptor.unavailableReason ?? "The geometry offered no evidence for this descriptor."}</p>
            ) : (
              <ul className="list-disc space-y-1 pl-4 text-[11px]" style={{ color: "#F7F6F5" }}>
                <li><strong>{descriptorId === "sequential" ? "Verified vertical gain:" : "Absolute score:"}</strong> {descriptorId === "sequential" ? "The measured height gained through a verified upward connection, in feet." : `A 0–100 score for ${descriptorName}, calculated using fixed criteria.`}</li>
                <li><strong>Session rank:</strong> {sessionRank
                  ? descriptorId === "sequential"
                    ? `Among ${sessionRank.cohortSize} analyzed forms, 1 has the least verified ascent and ${sessionRank.cohortSize} has the most. Higher levels reached break ties.`
                    : `Among ${sessionRank.cohortSize} analyzed forms, 1 is the ${descriptorId === "openVolume" ? "least open" : `weakest for ${descriptorName}`} and ${sessionRank.cohortSize} is the ${descriptorId === "openVolume" ? "most open" : "strongest"}.`
                  : "This form’s position among the analyzed forms in this session; ranking is pending."}</li>
              </ul>
            )}
            </>}
            {descriptorId === "centralized" && !areaComparison && investigatedFloors.length > 0 && (
              <div className="space-y-1 text-[12px]" data-centralized-floor-summary>
                <p>{supportedFloors} verified covered floors · {investigatedFloors.length} elevation bands investigated · {proposedFloors} proposed · {confirmedFloors} confirmed</p>
                <p>{investigatedFloors.length - proposedFloors - confirmedFloors} without a qualifying destination · {pendingFloors} awaiting review</p>
                {investigatedFloors.map(floor => {
                  const primary = floor.candidates?.find(candidate => candidate.region === (floor.primary ?? floor.centralized?.primaryProposal));
                  return <div key={floor.level} className="flex flex-wrap items-baseline gap-x-2" data-centralized-floor={floor.level}>
                    <span>Floor {floor.level.toFixed(2)} ft · {floor.centralized?.verifiedFloorFt2.toFixed(1)} ft² verified cover · {primary
                      ? `R${primary.region} · ${primary.area.toFixed(1)} ft² ${floor.primary === undefined ? "proposed" : "confirmed"}`
                      : floor.status}{floor.score === null ? "" : ` · floor score ${floor.score.toFixed(2)}`}</span>
                    {onReviewCentralized && <button type="button" className="underline" onClick={() => onReviewCentralized(data.item.form.meshId, floor.level)}>Inspect {data.item.row.code} floor {floor.level.toFixed(2)} ft in plan</button>}
                  </div>;
                })}
                {candidateReview && review && Number.isFinite(review.absoluteScore) && <p>Building score {review.absoluteScore.toFixed(2)} / 100</p>}
              </div>
            )}
            {descriptorId === "centralized" && !areaComparison && !candidateReview && !investigatedFloors.length && v4 && (
              <div className="text-[11px]" style={{ color: GOLD }}>
                <div>{data.item.descriptor.evidence?.measurements.gatheringStatus ?? "Gathering Space Not Reliably Identified"}</div>
                {data.item.descriptor.floorResults ? <><p>Building score · equal mean of floor primary scores</p>{data.item.descriptor.floorResults.map(f=><div key={f.level}>Floor {f.level} ft · {f.score?.toFixed(1) ?? f.status} · Primary {f.primary === undefined ? "—" : "R"+f.primary} · Secondary {f.secondary.map(id=>"R"+id).join(", ")||"—"}</div>)}</> : <div>Region {data.item.descriptor.evidence?.measurements.gatheringRegion ?? "—"} · {data.item.descriptor.evidence?.measurements.gatheringAreaFt2 ?? "—"} ft² continuous floor · Clear height {typeof data.item.descriptor.evidence?.measurements.gatheringClearHeightFt === "number" ? Number(data.item.descriptor.evidence.measurements.gatheringClearHeightFt).toFixed(1) : "—"} ft</div>}
              </div>
            )}
            {!refined && descriptorId === "openVolume" && v4 && (
              <div className="space-y-1 text-[11px]" style={{ color: "var(--muted)" }} data-open-volume-summary>
                {openVolumeSummary(data.item.descriptor.evidence?.measurements, data.item.descriptor.version).map((line) => <div key={line}>{line}</div>)}
              </div>
            )}
            {focusId() === "architectural-open" && diagramMode === "presentation" && !v4 && (
              <p className="text-[11px]" style={{ color: "#D6AD4F" }}>
                Gold marks part of the free space in the lattice cell above each floor when the clearance is above 5 ft. It does not fill the cell, it stops at the top of the form, and it is not drawn on the ceiling or in a gap of 5 ft or less. Cyan outlines the supporting surface where the clearance counts.
              </p>
            )}
            <div className="relative aspect-[4/3] min-h-[360px] w-full overflow-hidden">
              {view === "technical" && drawing ? (
                <SectionCanvas lines={drawing.lines} regions={drawing.regions} overlays={drawing.overlays} label={`${side} ${descriptorName} technical section`} />
              ) : data.item.row.mesh && (
                <AnalysisViewport
                  mesh={data.item.row.mesh}
                  unitScale={unitScale}
                  upAxisMode={upAxisMode}
                  up={data.item.up}
                  view={view === "technical" ? "isometric" : view}
                  fit={frame.fit}
                  aimY={frame.aimY}
                  span={frame.span}
                  resetKey={viewReset}
                  sync={syncCameras}
                  panelId={side}
                  bus={cameraBus}
                  showMesh={!(analysisOnly && showAnalysis)}
                  markers={showAnalysis && !v4 ? categoryMarkers(data, side) : []}
                  evidenceRays={showAnalysis && showEdges && !v4 ? categoryRays(data, side) : []}
                  layers={evidenceLayers}
                  fieldCells={showFills ? (layers?.field ?? null) : null}
                  fieldAnchor={layers?.anchor ?? null}
                  fieldOpacity={layers?.volumes ? 0.34 : 0.28}
                  shellCells={layers?.shell ?? null}
                  contextCells={layers?.context ?? null}
                  cellFeet={data.item.row.model?.cellFeet ?? 2}
                  opacity={opacity}
                  clip={clip?.clip ?? null}
                  cutSegments={clip?.segments ?? []}
                  guideSegments={layers?.guides ?? []}
                  guideColor={layers?.guideColor}
                  dimensionSegments={layers?.dimensions ?? []}
                  volumeTriangles={showFills ? (layers?.volumes ?? null) : null}
                  discardedNormal={clip?.normal ?? null}
                  label={`${side} ${descriptorName} ${view}`}
                  showMeasurementText={v4 && showNumbers}
                  showFills={showFills}
                  showEdges={showEdges}
                  arrowOpacity={arrowOpacity}
                  volumeOpacity={volumeOpacity}
                  arrowWidth={arrowWidth}
                />
              )}
            </div>
            {focusId() === "permeability" && !v4 && (
              <PermeabilityFaceMap
                rays={directionRays(data)}
                selected={selectedRay[side]}
                onSelect={(key) => setSelectedRay((current) => ({ ...current, [side]: key }))}
              />
            )}
            {v4 && (
              <>
                <div className="text-[10px] uppercase tracking-wide" style={{ color: "#71BEDA" }}>Legend · drawn layers</div>
                <EvidenceLegend layers={legendLayers} hidden={hiddenSet} onToggle={toggleLayer} side={side} />
                {!legendLayers.length && <p className="text-[10px]" style={{ color: "#B9BEC6" }}>{presentationEmptyNote(descriptorId, evidenceLayers) ?? "No evidence layer is drawn for this component focus."}</p>}
              </>
            )}
          </>
        )}
      </div>
    );
  };

  const categories = least?.categories ?? most?.categories ?? [];
  const metricOrder = ["overall", "architectural-open", "permeability", "interstitial", "low-mass", "occupied", "enclosed-void", "connected-void"];
  const metricOptions = [...categories].sort((left, right) => {
    const rank = (id: string) => {
      const index = metricOrder.indexOf(id);
      return index === -1 ? metricOrder.length : index;
    };
    return rank(left.id) - rank(right.id);
  });
  const selectedCategory = categories.find((item) => item.id === categoryId) ?? metricOptions[0];
  const cutActive = view === "technical" || view === "section-x" || view === "section-y" || view === "plan";

  function chooseView(next: AnalysisView | "technical") {
    cameraBus.pose = null;
    cameraBus.source = null;
    setView(next);
    if (next === "section-x" || next === "section-y" || next === "plan") setOrientation(next);
    setViewReset((value) => value + 1);
  }

  async function exportViewPng() {
    if (view === "technical") {
      setExportNote("3D image export uses Isometric, Section, Plan, or Elevation. The section-board PNG and SVG are unchanged.");
      return;
    }
    if (exportBlocked()) return;
    const sources = ["least", "most"].map((side) => document.querySelector(`[data-analysis-panel="${side}"] canvas`) as HTMLCanvasElement | null);
    if (sources.some((canvas) => !canvas)) {
      setExportNote("The 3D view is not ready to export.");
      return;
    }
    // Same aspect as the board. Annotation sizes scale with the output height.
    const width = exportSize.width;
    const height = exportSize.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setExportNote("Canvas export is unavailable in this browser.");
      return;
    }
    const sizes = annotationSizes(height);
    const margin = Math.round(width * 0.03);
    const slideLayout = width === 1284 && height === 494;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    // 1284×494: leave a gap under the score line, then fill to ~1/4" (24px @ 96dpi) above the bottom.
    const bottomPad = slideLayout ? 24 : 0;
    const panelTop = slideLayout ? Math.round(height * 0.20) : Math.round(height * 0.22);
    const panelHeight = slideLayout
      ? Math.max(1, height - bottomPad - panelTop)
      : Math.round(height * 0.56);
    const panelWidth = slideLayout ? Math.round(width * 0.46) : Math.round(width * 0.44);
    const lefts = slideLayout
      ? [Math.round(width * 0.03), Math.round(width * 0.51)]
      : [Math.round(width * 0.04), Math.round(width * 0.52)];
    sources.forEach((source, index) => {
      if (!source) return;
      const ratio = Math.min(panelWidth / source.width, panelHeight / source.height);
      const drawW = source.width * ratio;
      const drawH = source.height * ratio;
      const x = lefts[index] + (panelWidth - drawW) / 2;
      const y = slideLayout
        ? panelTop + panelHeight - drawH // bottom-align to the 1/4" margin
        : panelTop + (panelHeight - drawH) / 2;
      ctx.drawImage(source, x, y, drawW, drawH);
    });
    const sides: Array<[NonNullable<typeof least> | null, number]> = [[least, lefts[0]], [most, lefts[1]]];
    ctx.fillStyle = "#F7F6F5";
    ctx.font = `${sizes.title}px Arial, Helvetica, sans-serif`;
    ctx.fillText(`${descriptorName} · ${view}`, margin, Math.round(height * 0.05));
    for (const [data, x] of sides) {
      if (!data) continue;
      const position = comparisonRank(data.item);
      const rank = position ? position.rank + " of " + position.cohortSize : "pending";
      const score = displayScore(data.item);
      ctx.fillStyle = GOLD;
      ctx.font = `${sizes.heading}px Arial, Helvetica, sans-serif`;
      ctx.fillText(data.item.row.mesh?.filename ?? "", x, Math.round(height * 0.11));
      ctx.fillStyle = "#F7F6F5";
      ctx.font = `${sizes.value}px Arial, Helvetica, sans-serif`;
      ctx.fillText(candidateReview ? "Centralized candidate review · unranked" : areaComparison ? `Provisional gathering area ${score} · Area rank ${rank}` : `Absolute score ${score} · Session rank ${rank}`, x, Math.round(height * 0.16));
    }
    const legendLayers = [...(least ? v4Layers(least) : []), ...(most ? v4Layers(most) : [])];
    const legendItems = legendFromLayers(legendLayers);
    if (legendItems.length) {
      const x = Math.round(width * 0.76);
      const top = Math.round(height * 0.045);
      const step = Math.round(sizes.swatch * 1.45);
      ctx.fillStyle = "#71BEDA";
      ctx.font = `${sizes.secondary}px Arial, Helvetica, sans-serif`;
      ctx.fillText("Legend", x, top);
      legendItems.slice(0, 9).forEach((item, index) => {
        const y = top + step * (index + 1);
        ctx.fillStyle = item.color;
        ctx.strokeStyle = item.color;
        if (item.kind === "patch") ctx.fillRect(x, y - sizes.swatch * 0.8, sizes.swatch, sizes.swatch * 0.8);
        else if (item.kind === "point") {
          const cx = x + sizes.swatch * 0.5;
          const cy = y - sizes.swatch * 0.35;
          const r = sizes.swatch * 0.28;
          ctx.beginPath();
          if (item.pointShape === "square") ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
          else if (item.pointShape === "diamond") {
            ctx.moveTo(cx, cy - r);
            ctx.lineTo(cx + r, cy);
            ctx.lineTo(cx, cy + r);
            ctx.lineTo(cx - r, cy);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        else {
          ctx.lineWidth = Math.max(1.5, 2.2 * (height / 2160));
          ctx.setLineDash(item.dotted ? [2 * (height / 2160), 4 * (height / 2160)] : item.dashed ? [6 * (height / 2160), 5 * (height / 2160)] : []);
          ctx.beginPath();
          ctx.moveTo(x, y - sizes.swatch * 0.4);
          ctx.lineTo(x + sizes.swatch, y - sizes.swatch * 0.4);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = "#F7F6F5";
        ctx.font = `${sizes.swatch}px Arial, Helvetica, sans-serif`;
        ctx.fillText(item.label, x + sizes.swatch * 1.5, y);
      });
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      setExportNote("3D PNG encoding failed. No file was saved.");
      return;
    }
    download(`descriptor-${descriptorId}-${view}-3d-${width}x${height}.png`, blob);
    setExportNote(`Saved a separate 3D view PNG ${width}×${height} with legend. The section-board PNG and SVG were not changed.`);
  }

  const openFocus = descriptorId === "openVolume" && !usesV4;
  const focusedMetric = focusId();
  const componentNames = [...new Set([
    ...(!refined && (least?.item.floorGathering || most?.item.floorGathering) ? ["Gathering area"] : []),
    ...[...(least?.item.descriptor?.components ?? []), ...(most?.item.descriptor?.components ?? [])].filter((component) => component.weight > 0).map((component) => component.name),
    ...(!refined && descriptorId === "openVolume" ? ["All qualifying regions", "Total qualifying volume", "Continuous Field"] : []),
    ...(!refined && descriptorId === "verticallyIntegrated" ? ["Double-height areas"] : []),
  ])];
  const contributionRows = openFocus && least?.item.descriptor && most?.item.descriptor
    ? least.item.descriptor.components.filter((item) => item.weight > 0).map((left) => {
      const right = most.item.descriptor?.components.find((item) => item.name === left.name);
      return { name: left.name, left: left.value, right: right?.value ?? 0, leftWeight: left.contribution ?? 0, rightWeight: right?.contribution ?? 0, gap: (right?.contribution ?? 0) - (left.contribution ?? 0) };
    })
    : [];
  const largestGap = contributionRows.reduce<typeof contributionRows[number] | undefined>((best, row) => (
    Math.abs(row.gap) > Math.abs(best?.gap ?? -1) ? row : best
  ), undefined);

  return (
    <section className="rounded border p-3" style={{ borderColor: "var(--line)", background: "var(--panel-background)" }} data-descriptor-comparison data-comparison-mode={view}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-wide">Descriptor comparison</h2>
          <p className="mt-1 max-w-4xl text-[11px]" style={{ color: "var(--muted)" }}>{candidateReview ? "Choose two analyzed models to inspect focal-space evidence. This view carries no comparative rank." : `${selection.population} ${selection.note}`}</p>
          <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>Models displayed at the score extremes: {displayedCount}.</p>
        </div>
        <label className="text-[11px]" style={{ color: "var(--muted)" }}>
          Descriptor
          <select className="ml-2 rounded border bg-transparent px-2 py-1" style={{ borderColor: "var(--line)", color: "var(--ink)" }} value={descriptorId} onChange={(event) => { setLeastPick(null); setMostPick(null); setCategoryId(event.target.value === "openVolume" ? "overall" : "aggregate"); onDescriptor(event.target.value as ArchDescriptorId); }}>
            {VISIBLE_DESCRIPTORS.map((descriptor) => <option key={descriptor.id} value={descriptor.id}>{descriptor.name}</option>)}
          </select>
        </label>
      </div>

      <p className="mt-2 text-[11px]" style={{ color: "#71BEDA" }}>
        Descriptor scores do not by themselves establish circulation feasibility or architectural quality.
      </p>
      {descriptorId === 'visuallyConnected' && correctedViews && <p className="mt-2 text-[11px]">Blue marks the strongest source-bounded viewing region or its visible local catchment. Gold marks the eye position and unobstructed rays to same-floor gathering proposals. {refined ? "The space-to-space score is experimental." : "Scores remain on the published v4.3.0 calculation."}</p>}
      {descriptorId === 'visuallyConnected' && !correctedViews && <p className="mt-2 text-[11px]">Cyan marks the floor region on each level with the most sampled viewing positions that have a clear sightline. The gold dot marks the most connected sampled viewing position. Up to two gold arrows lead from it toward same-level gathering candidates, chosen by nearby clearance-weighted floor area and shown only when the eye-height sightline is clear. No arrow appears when a visible candidate is unavailable. This is visual evidence, not a verified walking route, and does not change the score.</p>}
      {descriptorId === "circulationActivated" && refined && <p className="mt-2 text-[11px]">Blue marks verified local movement support. Gold marks gathering destinations reached by source-checked approaches. Dashed routes and unverified footprints receive no credit.</p>}
      {descriptorId === "circulationActivated" && !refined && <p className="mt-2 text-[11px]">The diagram shows one verified movement path in the largest connected region of each supported floor. Up to three blue 4-foot patches per floor mark candidates with at least 100 sq ft of sampled floor in the same region within 8 ft. Samples and obstacle checks do not establish actual use or accessibility. The full movement network remains in the score.</p>}
      {descriptorId === "verticallyIntegrated" && refined && <p className="mt-2 text-[11px]">Covered Double-Height Space. Blue shows the scored clear volumes with at least 16 ft of covered clearance.</p>}
      {descriptorId === "verticallyIntegrated" && !refined && <p className="mt-2 text-[11px]">Blue fill shows source-checked covered air with at least 16 ft of unobstructed clearance. The displayed interval stops at the first obstruction. The historical cross-level score uses its original formula.</p>}
      {descriptorId === "centralized" && (hasBuildingScore || reviewOptions.length > 0 || candidateModels.length > 0) && (
        <label className="mt-2 block text-[12px]">Compare Centralized results
          <select className="ml-2" value={candidateReview ? "review" : areaComparison ? "area" : "building"} onChange={event => {
            setComponentFocus("all"); setCentralizedBasis(event.target.value as typeof centralizedBasis);
          }}>
            <option value="building" disabled={!hasBuildingScore}>Completed building scores</option>
            <option value="review">Candidate review · unranked</option>
            {!refined && areaRanks.size > 0 && <option value="area">Provisional gathering area scores</option>}
          </select>
        </label>
      )}
      {candidateReview && reviewOptions.length > 0 && <div className="mt-2 flex flex-wrap gap-3 text-[12px]">
        {reviewPair.map((item, index) => <label key={index}>Review model {index === 0 ? "A" : "B"}{" "}
          <select value={item?.id ?? ""} onChange={event => setReviewPicks(current =>
            index === 0 ? [event.target.value, current[1]] : [current[0], event.target.value])}>
            {reviewOptions.map(option => <option key={option.id} value={option.id}>{option.id} · {option.form.filename}</option>)}
          </select>
        </label>)}
        <p>Cyan fill is a proposed focal footprint. Dashed lines are potential approaches. Solid lines show verified approaches. Gold marks confirmed focal space.</p>
      </div>}
      {descriptorId === "verticallyIntegrated" && !refined && <p className="mt-2 text-[11px]">Cyan double-height areas show clearance of at least 16 ft. They add no points directly. Use Metric to inspect vertical void continuity (30%), cross-level visibility (25%), vertical circulation (30%), and integrated-level distribution (15%).</p>}
      {areaComparison && <p className="mt-2 text-[11px]">For buildings awaiting review, the cards compare the largest continuous gathering candidate in each model. The gathering-area score is out of 100, with 50 points at 200 ft². Equal areas share a rank.</p>}
      {usesV4 && !refined && !(correctedViews && descriptorId === "visuallyConnected") && descriptorId !== "centralized" && (
        <p className="mt-2 text-[11px]" style={{ color: "#B9BEC6" }}>
          Grey is the original massing. Cyan is measured surfaces, volumes, and positions. Yellow is verified routes, sightlines, and measurement directions. {descriptorId === "convergent" ? "Connected entries are light-blue dots. The destination is a larger cyan dot." : "Squares mark entries, circles mark samples, diamonds mark destinations."} Scores and ranks are unchanged.
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
        <span style={{ color: "var(--muted)" }}>View</span>
        {([
          ["isometric", "Isometric"],
          ["section-x", "Section X"],
          ["section-y", "Section Y"],
          ["plan", "Plan"],
          ["elevation", "Elevation"],
          ["technical", "Technical drawing"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} className="rounded border px-2 py-1" style={{ borderColor: view === id ? "var(--accent)" : "var(--line)" }} onClick={() => chooseView(id)}>{label}</button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
        <span style={{ color: "var(--muted)" }}>Analysis</span>
        <button type="button" aria-pressed={showAnalysis} className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => setShowAnalysis((value) => !value)}>{showAnalysis ? "On" : "Off"}</button>
        <button type="button" aria-pressed={showNumbers} className="rounded border px-2 py-1" style={{ borderColor: showNumbers ? "var(--accent)" : "var(--line)" }} disabled={!showAnalysis} onClick={() => setShowNumbers((value) => !value)}>{showNumbers ? "Numbers on" : "Numbers off"}</button>
        <button type="button" aria-pressed={showFills} className="rounded border px-2 py-1" style={{ borderColor: showFills ? "var(--accent)" : "var(--line)" }} disabled={!showAnalysis} onClick={() => setShowFills((value) => !value)}>{showFills ? "Fills on" : "Fills off"}</button>
        <button type="button" aria-pressed={showEdges} className="rounded border px-2 py-1" style={{ borderColor: showEdges ? "var(--accent)" : "var(--line)" }} disabled={!showAnalysis} onClick={() => setShowEdges((value) => !value)}>{showEdges ? "Edges on" : "Edges off"}</button>
        <button type="button" aria-pressed={mergeFaces} className="rounded border px-2 py-1" style={{ borderColor: mergeFaces ? "var(--accent)" : "var(--line)" }} disabled={!showAnalysis} onClick={() => setMergeFaces((value) => !value)}>{mergeFaces ? "Merged faces" : "All faces"}</button>
        {descriptorId === "luminous" && (
          <button type="button" aria-pressed={seatOnPlate} className="rounded border px-2 py-1" style={{ borderColor: seatOnPlate ? "var(--accent)" : "var(--line)" }} disabled={!showAnalysis} onClick={() => setSeatOnPlate((value) => !value)}>{seatOnPlate ? "On plate" : "Above plate"}</button>
        )}
        {descriptorId === "luminous" && (
          <button type="button" aria-pressed={showBlockedRays} className="rounded border px-2 py-1" style={{ borderColor: showBlockedRays ? "var(--accent)" : "var(--line)" }} disabled={!showAnalysis} onClick={() => setShowBlockedRays((value) => !value)}>{showBlockedRays ? "Blocked rays on" : "Blocked rays off"}</button>
        )}
        <button type="button" aria-pressed={analysisOnly} className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} disabled={!showAnalysis || view === "technical"} onClick={() => setAnalysisOnly((value) => !value)}>{analysisOnly ? "Analysis only" : "Form and analysis"}</button>
        <label>
          Opacity {opacity.toFixed(2)}
          <input className="ml-2 align-middle" type="range" min={0.35} max={0.9} step={0.01} value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} />
        </label>
        <label>
          Arrows {arrowOpacity.toFixed(2)}
          <input className="ml-2 align-middle" type="range" min={0.05} max={1} step={0.01} value={arrowOpacity} disabled={!showAnalysis} onChange={(event) => setArrowOpacity(Number(event.target.value))} />
        </label>
        <label>
          Volume {volumeOpacity.toFixed(2)}
          <input className="ml-2 align-middle" type="range" min={0.05} max={1} step={0.01} value={volumeOpacity} disabled={!showAnalysis} onChange={(event) => setVolumeOpacity(Number(event.target.value))} />
        </label>
        <label>
          Width {arrowWidth.toFixed(2)}
          <input className="ml-2 align-middle" type="range" min={0.25} max={3} step={0.05} value={arrowWidth} disabled={!showAnalysis} onChange={(event) => setArrowWidth(Number(event.target.value))} />
        </label>
        <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => { setOpacity(ANALYSIS_OPACITY_STANDARD); setArrowOpacity(ARROW_OPACITY_STANDARD); setVolumeOpacity(VOLUME_OPACITY_STANDARD); setArrowWidth(ARROW_WIDTH_STANDARD); }}>Standard opacity</button>
        {usesV4 ? (
          <label>
            Component layers
            <select className="ml-1 rounded border bg-transparent px-2 py-1" style={{ borderColor: "var(--line)" }} value={componentFocus} onChange={(event) => setComponentFocus(event.target.value)}>
              <option value="all">All components</option>
              {componentNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        ) : (
          <label>
            Metric
            <select className="ml-1 rounded border bg-transparent px-2 py-1" style={{ borderColor: "var(--line)" }} value={selectedCategory?.id ?? ""} onChange={(event) => setCategoryId(event.target.value)}>
              {metricOptions.map((item) => <option key={item.id} value={item.id}>{item.available ? item.label : `${item.label} (unavailable)`}</option>)}
            </select>
          </label>
        )}
        {usesV4 && (hiddenLayers[descriptorId]?.length ?? 0) > 0 && (
          <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => setHiddenLayers((current) => ({ ...current, [descriptorId]: [] }))}>Show all layers</button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
        <span style={{ color: "var(--muted)" }}>Camera</span>
        <button type="button" aria-pressed={syncCameras} className="rounded border px-2 py-1" style={{ borderColor: syncCameras ? "var(--accent)" : "var(--line)" }} onClick={() => setSyncCameras(true)}>Synchronized</button>
        <button type="button" aria-pressed={!syncCameras} className="rounded border px-2 py-1" style={{ borderColor: !syncCameras ? "var(--accent)" : "var(--line)" }} onClick={() => setSyncCameras(false)}>Independent</button>
        <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => { cameraBus.pose = null; setViewReset((value) => value + 1); }}>Reset view</button>
        <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => { cameraBus.pose = null; setViewReset((value) => value + 1); }}>Fit both forms</button>
        {view === "technical" && (
          <>
            <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => setScaleMode(scaleMode === "physical" ? "fit" : "physical")}>{scale.label}</button>
            <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => setShowContext((value) => !value)}>{showContext ? "Context on" : "Context off"}</button>
          </>
        )}
        {cutActive && (
          <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => setSync((value) => !value)}>{sync ? "Synchronized cuts" : "Independent cuts"}</button>
        )}
        {cutActive && <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={resetView}>Reset cut</button>}
      </div>
      {cutActive && (
        <div className="mt-2 flex flex-wrap gap-4 text-[11px]" style={{ color: "#F7F6F5" }}>
          <label>
            Cut position ({controlsFor("least").offset.toFixed(1)} ft)
            <input className="ml-2 align-middle" type="range" min={-40} max={40} step={0.5} value={controlsFor("least").offset} onChange={(event) => setOffset("least", Number(event.target.value))} />
          </label>
          {!sync && (
            <label>
              Other cut ({controlsFor("most").offset.toFixed(1)} ft)
              <input className="ml-2 align-middle" type="range" min={-40} max={40} step={0.5} value={controlsFor("most").offset} onChange={(event) => setOffset("most", Number(event.target.value))} />
            </label>
          )}
          <label>
            Cut rotation ({controlsFor("least").spin.toFixed(0)}°)
            <input className="ml-2 align-middle" type="range" min={-180} max={180} step={1} value={controlsFor("least").spin} onChange={(event) => setSpin("least", Number(event.target.value))} />
          </label>
          {!sync && (
            <label>
              Other rotation ({controlsFor("most").spin.toFixed(0)}°)
              <input className="ml-2 align-middle" type="range" min={-180} max={180} step={1} value={controlsFor("most").spin} onChange={(event) => setSpin("most", Number(event.target.value))} />
            </label>
          )}
        </div>
      )}
      {openFocus && categoryId === "overall" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
          <span style={{ color: "var(--muted)" }}>Focus</span>
          {([
            ["permeability", "Permeability"],
            ["architectural-open", "Surface clearance"],
            ["interstitial", "Interstitial Space"],
            ["low-mass", "Low Mass"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={evidenceFocus === id} className="rounded border px-2 py-1" style={{ borderColor: evidenceFocus === id ? "var(--accent)" : "var(--line)" }} onClick={() => setEvidenceFocus(id)}>{label}</button>
          ))}
          {largestGap && <span style={{ color: "#D6AD4F" }}>{descriptorId === "openVolume" && !usesV4 ? "The two forms are ordered by measured clearance. The rating above is each form’s place among the analyzed session forms." : `Largest weighted difference: ${largestGap.name} (${largestGap.gap >= 0 ? "+" : ""}${largestGap.gap.toFixed(1)} points)`}</span>}
        </div>
      )}
      {openFocus && focusedMetric === "architectural-open" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
          <span style={{ color: "var(--muted)" }}>Diagram</span>
          <button type="button" aria-pressed={diagramMode === "presentation"} className="rounded border px-2 py-1" style={{ borderColor: diagramMode === "presentation" ? "var(--accent)" : "var(--line)" }} onClick={() => setDiagramMode("presentation")}>Architectural</button>
          <button type="button" aria-pressed={diagramMode === "diagnostic"} className="rounded border px-2 py-1" style={{ borderColor: diagramMode === "diagnostic" ? "var(--accent)" : "var(--line)" }} onClick={() => setDiagramMode("diagnostic")}>Diagnostic cells</button>
          <span style={{ color: "#B9BEC6" }}>The cream mesh is the imported form. Gold fills the clearance that places the form in the session ranking.</span>
        </div>
      )}
      {openFocus && contributionRows.length > 0 && (
        <p className="mt-2 text-[11px]" style={{ color: "#F7F6F5" }}>
          {descriptorId === "openVolume"
            ? "Measured clearance orders these two forms. Their ratings are the session ranks above."
            : contributionRows.map((row) => `${row.name} ${row.left} / ${row.right} (weighted ${row.leftWeight.toFixed(1)} / ${row.rightWeight.toFixed(1)})`).join(" · ")}
        </p>
      )}
      {openFocus && focusedMetric === "permeability" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
          <label>
            Direction
            <select className="ml-1 rounded border bg-transparent px-2 py-1" style={{ borderColor: "var(--line)" }} value={rayDirection} onChange={(event) => { setRayDirection(event.target.value); setSelectedRay({ least: null, most: null }); }}>
              {PERMEABILITY_DIRECTIONS.map((direction) => <option key={direction.id} value={direction.id}>{direction.label}</option>)}
            </select>
          </label>
          <button type="button" aria-pressed={showDirectionRays} className="rounded border px-2 py-1" style={{ borderColor: showDirectionRays ? "var(--accent)" : "var(--line)" }} onClick={() => setShowDirectionRays((value) => !value)}>{showDirectionRays ? "Showing this direction" : "Show this direction's tests"}</button>
          <span style={{ color: "#B9BEC6" }}>Solid blue passed. Dashed gray blocked. Gold marks the obstruction and the selected origin.</span>
        </div>
      )}
      {openFocus && focusedMetric !== "permeability" && focusedMetric !== "architectural-open" && focusedMetric !== "aggregate" && view !== "section-x" && view !== "section-y" && view !== "plan" && (
        <label className="mt-2 block text-[11px]" style={{ color: "#F7F6F5" }}>
          Display slab {slabT.toFixed(2)}
          <input className="ml-2 align-middle" type="range" min={0} max={1} step={0.05} value={slabT} onChange={(event) => setSlabT(Number(event.target.value))} />
        </label>
      )}
      <p className="mt-2 text-[11px]" style={{ color: "var(--muted)" }}>
        {(least?.item.floorGathering || most?.item.floorGathering) && (areaComparison || componentFocus === "Gathering area") ? "Gold marks the largest measured gathering candidate on each floor with a recorded footprint." : descriptorId === "centralized" && hasBuildingScore ? "Gold marks the confirmed primary gathering destinations. Cyan traces their verified approaches." : refined && descriptorId === "openVolume" ? "Blue shows the largest qualifying field used in both score terms. Gold shows additional qualifying fields as context." : usesV4
          ? descriptorId === "openVolume"
            ? "Cyan shows all qualifying covered regions and total qualifying volume. Surfaces open to sky are excluded. Use Continuous Field to isolate the largest sheltered field. Clearance thresholds are unchanged."
            : "Presentation layers restyle the evaluator's recorded measurements. Grey is the massing, cyan is measured space, yellow is verified connection. Toggle a layer or focus one component; the score does not change."
          : openFocus && categoryId === "overall" ? `Overall comparison. Focused evidence: ${focusedMetric === "permeability" ? "Permeability" : focusedMetric === "architectural-open" ? "Surface clearance" : focusedMetric === "interstitial" ? "Interstitial Space" : "Low Mass"}.` : descriptorId === "openVolume" ? "One measurement is drawn." : "Gold and cyan mark the measurements that place this rank."} The mesh stays the reference. Moving a cut or hiding a layer does not recalculate the score.
      </p>
      <details className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>
        <summary>Measurement notes</summary>
        {areaComparison ? <p>Area score = 100 × usable ft² / (usable ft² + 200). Gathering carries 40% of the overall Centralized score. Each model contributes one candidate.</p> : usesV4 ? (
          <ul className="mt-1 space-y-1">
            {(least?.item.descriptor?.components ?? most?.item.descriptor?.components ?? []).filter((component) => component.weight > 0).map((component) => (
              <li key={component.name}>
                <span style={{ color: "#F7F6F5" }}>{component.name}</span> — {component.intent} Formula: {component.formula}. Units: {component.rawUnit}. Normalization: {component.normalization}. Weight {Math.round(component.weight * 100)}%.
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1">{(least ? drawnCategory(least) : most ? drawnCategory(most) : undefined)?.legend ?? selectedCategory?.legend} {ANALYSIS_MARKER_NOTE}</p>
        )}
      </details>
      {!candidateReview && (selection.leastTies.length > 1 || selection.mostTies.length > 1) && (
        <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
          {selection.leastTies.length > 1 && (
            <label>
              Tied least
              <select className="ml-1 bg-transparent" value={leastForm?.formId ?? ""} onChange={(event) => setLeastPick(event.target.value)}>
                {selection.leastTies.map((form) => <option key={form.formId} value={form.formId}>{form.formId} {form.absoluteScore?.toFixed(1)}</option>)}
              </select>
            </label>
          )}
          {selection.mostTies.length > 1 && (
            <label>
              Tied most
              <select className="ml-1 bg-transparent" value={mostForm?.formId ?? ""} onChange={(event) => setMostPick(event.target.value)}>
                {selection.mostTies.map((form) => <option key={form.formId} value={form.formId}>{form.formId} {form.absoluteScore?.toFixed(1)}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {panel("least", least, leastView)}
        {panel("most", most, mostView)}
      </div>
      {candidateModels.length > 0 && <details className="mt-3 text-xs">
        <summary className="cursor-pointer">Explore gathering candidates by floor</summary>
        <GatheringCandidatePanel models={candidateModels} />
      </details>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => setPreview((value) => !value)}>{preview ? "Hide board preview" : "Board preview"}</button>
        <button type="button" className="rounded px-2 py-1 text-black" style={{ background: "#1293C2" }} onClick={() => void exportPng()}>Export PNG</button>
        <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={exportSvg}>Export SVG</button>
        <button type="button" className="rounded border px-2 py-1" style={{ borderColor: "var(--line)" }} onClick={() => void exportViewPng()}>Export 3D PNG</button>
        <label>
          Export size
          <select className="ml-1 rounded border bg-transparent px-2 py-1" style={{ borderColor: "var(--line)" }} value={preset} onChange={(event) => setPreset(event.target.value as typeof preset)}>
            {BOARD_PRESETS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            <option value="custom">Custom</option>
          </select>
        </label>
        {preset === "custom" && (
          <>
            <input className="w-20 rounded border bg-transparent px-1" style={{ borderColor: "var(--line)" }} type="number" min={320} max={8192} value={customWidth} onChange={(event) => setCustomWidth(Number(event.target.value))} />
            <input className="w-20 rounded border bg-transparent px-1" style={{ borderColor: "var(--line)" }} type="number" min={240} max={8192} value={customHeight} onChange={(event) => setCustomHeight(Number(event.target.value))} />
          </>
        )}
        <span style={{ color: "var(--muted)" }}>{exportNote}</span>
      </div>
      {preview && board && (
        <div className="mt-3 overflow-hidden rounded border [&>svg]:h-auto [&>svg]:w-full" style={{ borderColor: "var(--line)", background: "#000" }} dangerouslySetInnerHTML={{ __html: comparisonBoardSvg(board).replace(/^<\?xml[^>]*>\s*/, "") }} />
      )}
      <CriteriaBoardPanel rows={boardRows} unitScale={unitScale} upAxisMode={upAxisMode}
        rankAcrossGroups={rankAcrossGroups} metrics={criteriaMetrics} onShowNumbersChange={setShowNumbers} />
      <CriteriaBoardPanel typologies rows={boardRows} unitScale={unitScale} upAxisMode={upAxisMode}
        rankAcrossGroups={rankAcrossGroups} metrics={criteriaMetrics} onRankAcrossGroups={setRankAcrossGroups} />
      {least && (
        <p className="mt-2 text-[10px]" style={{ color: "var(--muted)" }}>
          Default cut origin {defaultSectionPlane(least.bounds).origin.map((value) => value.toFixed(1)).join(", ")} ft.
          Screen section uses architectural X and Z for a Y cut. {projectPoint(least.bounds.center, orientation).map((value) => value.toFixed(1)).join(", ")} is the projected center.
        </p>
      )}
    </section>
  );
}
