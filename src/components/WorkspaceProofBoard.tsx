"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { lightenBoardFile } from "./boardRaster";
import { loadPresentationPdf, savePresentationPdf, workspaceProofSlots, type PublishedPresentation } from "./presentationGraphics";

function ProofSlot({ id, number, presenting, publishedUrl }: { publishedUrl?: string; id: string; number: number; presenting: boolean }) {
  const [file, setFile] = useState<Blob | null>(null);
  const [localUrl, setUrl] = useState("");
  const url = localUrl || publishedUrl;
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const label = `Workspace proof ${number}`;

  useEffect(() => {
    let active = true;
    loadPresentationPdf(id).then(saved => { if (active) setFile(saved); })
      .catch(() => { if (active) setError("Could not load this proof."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  async function upload(input: File) {
    setError("");
    if (!/\.(png|pdf|webp|jpe?g)$/i.test(input.name) && !["image/png", "application/pdf", "image/webp", "image/jpeg"].includes(input.type)) {
      setError("Choose a PNG, PDF, WebP, or JPEG.");
      return;
    }
    setBusy(true);
    try {
      const image = await lightenBoardFile(input, input.name);
      const check = await createImageBitmap(image);
      check.close();
      await savePresentationPdf(image, id);
      setFile(image);
    } catch { setError("Could not read or save this file. Try another file."); }
    finally { setBusy(false); }
  }

  return <article aria-label={label} className="relative min-h-0 min-w-0 overflow-hidden bg-black"
    onDragOver={event => {
      if (!presenting && event.dataTransfer.types.includes("Files")) event.preventDefault();
    }}
    onDrop={event => {
      if (presenting || !event.dataTransfer.files.length) return;
      event.preventDefault();
      if (!busy) void upload(event.dataTransfer.files[0]);
    }}>
    {url && <img alt={label} src={url} className="absolute inset-0 h-full w-full object-contain" />}
    {!presenting && <div className={url ? "absolute inset-x-0 bottom-2 z-10 text-center" : "absolute inset-0 flex flex-col items-center justify-center gap-2 text-center"}>
      {!url && <span className="lobby-proof-text">{label}</span>}
      <label className="relative inline-block cursor-pointer rounded border border-[#b9bec6] bg-black px-3 py-1 text-xs text-white focus-within:outline">
        {busy ? "Loading…" : url ? "Replace file" : "Upload file"}
        <input type="file" aria-label={`Upload ${label}`} disabled={busy}
          accept="image/png,application/pdf,image/webp,image/jpeg,.png,.pdf,.webp,.jpg,.jpeg"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={event => { const selected = event.target.files?.[0]; event.target.value = ""; if (selected) void upload(selected); }} />
      </label>
      {error && <p role="alert" className="bg-black text-xs text-red-300">{error}</p>}
    </div>}
  </article>;
}

export default function WorkspaceProofBoard({ presenting, zoom, slides }: { slides?: PublishedPresentation['pdfs']; presenting: boolean; zoom: number }) {
  return <div className={presenting ? "lobby-proofs-frame" : "mx-auto"} style={{ width: zoom + "%", minWidth: 11 * zoom }}>
    <section aria-label="Workspace Proofs" className="lobby-proofs-board flex min-h-0 flex-col bg-black"
      style={{ width: "100%", aspectRatio: "4096 / 1182", "--lobby-zoom": zoom / 100 } as CSSProperties}>
      <h2 className="lobby-proof-title shrink-0"><span>WORKSPACE</span> PROOFS</h2>
      <div className={`lobby-proof-columns grid min-h-0 flex-1 grid-cols-5 [&>article::after]:hidden ${presenting ? "" : "border-x border-[#b9bec6]"}`}>
        {workspaceProofSlots.map((id, i) => <ProofSlot key={id} publishedUrl={slides?.find(slide => slide.id === id)?.url} id={id} number={i + 1} presenting={presenting} />)}
      </div>
    </section>
  </div>;
}
