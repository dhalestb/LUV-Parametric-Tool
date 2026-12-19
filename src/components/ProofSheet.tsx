"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { lightenBoardFile, proofSize } from "./boardRaster";
import { loadPresentationGraphics, loadPresentationPdfs, savePresentationPdf, workspaceProofSlots, type PublishedPresentation } from "./presentationGraphics";

const lobby = [
  ["vertical-void-lobby", "Vertical Void Lobby"],
  ["compressed-sequential-lobby", "Compressed Sequential Lobby"],
  ["continuous-hall-lobby", "Continuous Hall Lobby"],
  ["topographic-ground-field-lobby", "Topographic / Ground-Field Lobby"],
  ["linear-gallery-lobby", "Linear Gallery Lobby"],
] as const;
const { width, height } = proofSize;
const header = Math.round(width * 0.022);
const columnWidth = width / 5;
const columnHeight = height - header;
const lobbySize = { width: 7407, height: 2160 };
type Sheet = { board: string; url: string; filled: boolean[]; pixelWidth: number };

async function proofSources(workspace: boolean, published: PublishedPresentation | null) {
  if (workspace) {
    const files = await loadPresentationPdfs(workspaceProofSlots);
    return workspaceProofSlots.map(id => files.get(id) ?? published?.pdfs.find(item => item.id === id)?.url);
  }
  const files = await loadPresentationGraphics("lobby-proofs");
  return lobby.map(([id]) => files.find(item => item.typology === id)?.image
    ?? published?.lobbyProofs?.find(item => item.typology === id)?.url);
}

async function renderSheet(workspace: boolean, sources: (Blob | string | undefined)[], signal: AbortSignal) {
  const canvas = document.createElement("canvas");
  const size = workspace ? proofSize : lobbySize;
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not render the proof sheet.");
  ctx.scale(size.width / width, size.height / height);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.font = "700 34px Arial, sans-serif";
  ctx.letterSpacing = "2.72px";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#D6AD4F";
  const name = workspace ? "WORKSPACE" : "LOBBY";
  ctx.fillText(name, 26, 43);
  ctx.fillStyle = "#F7F6F5";
  ctx.fillText(workspace ? " PROOFS" : " PROTO-FORMS", 26 + ctx.measureText(name).width, 43);
  ctx.imageSmoothingQuality = "high";
  // Decode one original at a time. Five full-size lobby images can exceed 350 MB.
  for (const [i, source] of sources.entries()) {
    signal.throwIfAborted();
    if (!source) continue;
    let file: Blob;
    if (typeof source === "string") {
      const response = await fetch(source, { signal });
      if (!response.ok) throw new Error("Could not load a proof image.");
      file = await response.blob();
    } else file = source;
    const image = await createImageBitmap(file);
    try {
      const scale = Math.min(columnWidth / image.width, columnHeight / image.height);
      const w = image.width * scale, h = image.height * scale;
      ctx.drawImage(image, i * columnWidth + (columnWidth - w) / 2, header + (columnHeight - h) / 2, w, h);
    } finally { image.close(); }
  }
  for (let i = 0; i < sources.length; i++) {
    if (i) ctx.fillRect(i * columnWidth - 1, header, 1, columnHeight);
  }
  signal.throwIfAborted();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob =>
    blob ? resolve(blob) : reject(new Error("Could not encode the proof sheet.")), "image/png"));
}

// Keep the last complete image on screen while a replacement is being prepared.
function useSheet(board: string, active: boolean, published: PublishedPresentation | null, revision: number) {
  const [sheet, setSheet] = useState<Sheet>();
  const [error, setError] = useState("");
  const [change, setChange] = useState(0);
  useEffect(() => {
    if (!active) return;
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("composition-presentation") : null;
    if (channel) channel.onmessage = () => setChange(n => n + 1);
    return () => channel?.close();
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    setError("");
    async function prepare() {
      const workspace = board === "workspace-proofs";
      const sources = await proofSources(workspace, published);
      const blob = await renderSheet(workspace, sources, signal);
      if (!signal.aborted) setSheet({ board, url: URL.createObjectURL(blob), filled: sources.map(Boolean),
        pixelWidth: workspace ? proofSize.width : lobbySize.width });
    }
    void prepare().catch(() => { if (!signal.aborted) setError("Could not render the proof sheet."); });
    return () => controller.abort();
  }, [board, active, published, revision, change]);
  useEffect(() => () => { if (sheet) URL.revokeObjectURL(sheet.url); }, [sheet]);
  return { sheet: active ? sheet : undefined, error: active ? error : "", refresh: () => setChange(n => n + 1) };
}

export function useProofSheet(board: string, published: PublishedPresentation | null, revision: number) {
  const lobbySheet = useSheet("lobby-proofs", board === "lobby-proofs", published, revision);
  const workspaceSheet = useSheet("workspace-proofs", board === "workspace-proofs", published, revision);
  return board === "lobby-proofs" ? lobbySheet : workspaceSheet;
}

function ProofSlot({ id, number, presenting, filled, refresh }: {
  id: string; number: number; presenting: boolean; filled: boolean; refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const label = `Workspace proof ${number}`;

  async function upload(input: File) {
    setError("");
    if (!/\.(png|pdf|webp|jpe?g)$/i.test(input.name) && !["image/png", "application/pdf", "image/webp", "image/jpeg"].includes(input.type)) {
      setError("Drop a PNG, PDF, WebP, or JPEG.");
      return;
    }
    setBusy(true);
    try {
      const image = await lightenBoardFile(input, input.name);
      const check = await createImageBitmap(image);
      check.close();
      await savePresentationPdf(image, id);
      refresh();
    } catch { setError("Could not read or save this file. Try another file."); }
    finally { setBusy(false); }
  }

  return <article aria-label={label} className="relative min-h-0 min-w-0 overflow-hidden"
    onDragOver={event => {
      if (presenting || !event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = busy ? "none" : "copy";
      setDragging(!busy);
    }}
    onDragLeave={() => setDragging(false)}
    onDrop={event => {
      setDragging(false);
      if (presenting || !event.dataTransfer.files.length) return;
      event.preventDefault();
      if (!busy) void upload(event.dataTransfer.files[0]);
    }}>
    {!presenting && dragging && <div aria-hidden="true" className="pointer-events-none absolute inset-0 border-2 border-[#9bd5e4]" />}
    {!presenting && (!filled || busy || error) && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-xs text-white">
      {!filled && <span>{label}</span>}
      {busy ? <span role="status" className="bg-black">Loading…</span> : !filled && <span>Drop a PNG, PDF, WebP, or JPEG here</span>}
      {error && <p role="alert" className="bg-black text-xs text-red-300">{error}</p>}
    </div>}
  </article>;
}

export default function ProofSheet({ sheet, refresh, presenting, zoom }: {
  sheet: Sheet; refresh: () => void; presenting: boolean; zoom: number;
}) {
  const workspace = sheet.board === "workspace-proofs";
  const title = workspace ? "Workspace Proofs" : "Lobby Proofs";
  return <section aria-label={title} className="relative m-auto flex-none bg-black"
    style={{ width: `min(${zoom}cqw, ${zoom * width / height}cqh)`, aspectRatio: `${width} / ${height}` }}>
    <img alt={title} draggable={false} src={sheet.url} className="pointer-events-none absolute inset-0 h-full w-full" />
    <div className="lobby-proof-columns absolute inset-x-0 bottom-0 grid grid-cols-5"
      style={{ top: header / height * 100 + "%", "--lobby-zoom": zoom / 100 } as CSSProperties}>
      {workspace ? workspaceProofSlots.map((id, i) =>
        <ProofSlot key={id} id={id} number={i + 1} filled={sheet.filled[i]} presenting={presenting} refresh={refresh} />)
        : lobby.map(([id, name], i) => <article key={id} aria-label={name} className="relative min-w-0">
          {!sheet.filled[i] && <p className="absolute top-1/2 w-full text-center text-xs text-white">{name} · Export PNG to Board to fill this column.</p>}
        </article>)}
    </div>
  </section>;
}
