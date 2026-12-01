"use client";

import { useEffect, useRef, useState } from "react";
import { loadPresentationGraphics, loadPresentationPdfs, savePresentationGraphic, savePresentationPdf, loadPdfBoards, savePdfBoards, deletePdfBoard, loadTabOrder, saveTabOrder, resolveTabOrder, exportPresentationBackup, importPresentationBackup, loadPublishedPresentation, BUILT_IN_BOARD_IDS, type PublishedPresentation, type PdfBoard } from "@/components/presentationGraphics";
import { lightenBoardFile } from "@/components/boardRaster";
import type { PrototypeTypologyId } from "@/components/amphitheaterPrototype";
import AppNav from "@/components/AppNav";
import PresentationStrip from "@/components/PresentationStrip";
import WorkspaceProofBoard from "@/components/WorkspaceProofBoard";
import HybridProofBoard from "@/components/hybrid/HybridProofBoard";
import { PRESENTATION_BOARD_STORAGE_KEY, useBoardMode } from "@/components/BoardMode";

const lobbyTypologies: { id: PrototypeTypologyId; name: string }[] = [
  { id: "vertical-void-lobby", name: "Vertical Void Lobby" },
  { id: "compressed-sequential-lobby", name: "Compressed Sequential Lobby" },
  { id: "continuous-hall-lobby", name: "Continuous Hall Lobby" },
  { id: "topographic-ground-field-lobby", name: "Topographic / Ground-Field Lobby" },
  { id: "linear-gallery-lobby", name: "Linear Gallery Lobby" },
];
type DisplayGraphic = { name: string; url: string };
type ReadyBoard = { url: string; image: boolean };
const videoBoards: ReadonlyMap<string, { title: string; description: string; url: string }> = new Map([
  ['video', { title: 'Generation Demo', description: 'Proto-Form Generation · Gathering, Workspace, and Lobby', url: '/tutorials/proto-form-demo.mp4?v=cursor-20s' }],
  ['site-demo', { title: 'Site Demo', description: 'Site Demo · From waterfront site to generated forms', url: '/tutorials/site-demo.mp4' }],
]);
const graphicBoards = ['geometry', 'rules', 'lobby-proofs'] as const;
type GraphicBoard = (typeof graphicBoards)[number];
function isGraphicBoard(value: string): value is GraphicBoard {
  return (graphicBoards as readonly string[]).includes(value);
}
function boardLabel(value: string, pdfTitle: string) {
  const video = videoBoards.get(value);
  if (video) return video.title;
  if (value === 'rules') return 'Graphic Rules Board';
  if (value === 'geometry') return 'Geometry Board';
  if (value === 'lobby-proofs') return 'Lobby Proofs';
  if (value === 'workspace-proofs') return 'Workspace Proofs';
  if (value === 'hybrid-graphic-rules') return 'Hybrid Graphic Rules';
  return pdfTitle;
}
function rememberBoard(file: Blob) {
  const url = URL.createObjectURL(file);
  const image = file.type.startsWith('image/');
  if (image) { const preload = new Image(); preload.src = url; void preload.decode().catch(() => undefined); }
  return { url, image };
}

export default function CompositionPresentationPage() {
  const presentationMode = useBoardMode();
  const setPresentationMode = (next: boolean) => {
    const url = new URL(window.location.href);
    url.searchParams.set('presentationBoard', next ? '7407x2160' : 'off');
    try { sessionStorage.setItem(PRESENTATION_BOARD_STORAGE_KEY, String(next)); } catch { /* Mode is still stored in the URL. */ }
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  const [graphics, setGraphics] = useState<Partial<Record<PrototypeTypologyId, DisplayGraphic>>>({});
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(100);
  const [exportingLobby, setExportingLobby] = useState(false);
  const [board, setBoard] = useState('current');
  const viewportRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    viewportRef.current?.scrollTo(0, 0);
  }, [board]);
  const [pdfBoards, setPdfBoards] = useState<PdfBoard[]>([{id:'current', title:'Blank Board'}]);
  const [tabOrder, setTabOrder] = useState<string[]>(['current', ...BUILT_IN_BOARD_IDS]);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [localApp, setLocalApp] = useState(false);
  useEffect(() => { setLocalApp(/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname)); }, []);
  const [boardRevision, setBoardRevision] = useState(0);
  const [draggedBoard, setDraggedBoard] = useState<string | null>(null);
  const selectedVideo = videoBoards.get(board);
  const isHybridBoard = board === 'hybrid-graphic-rules';
  const isProofBoard = board === 'lobby-proofs' || board === 'workspace-proofs' || isHybridBoard;
  const isPdfBoard = !isGraphicBoard(board) && !isProofBoard && !selectedVideo;
  const isVerticalVoidBoard = board === 'geometry' || board === 'rules';
  const verticalVoidGraphic = graphics['vertical-void-lobby'];
  const boardImageStyle = { objectFit: 'contain', transform: `scale(${Math.max(zoom, 1) / 100})` } as const;
  const [published, setPublished] = useState<PublishedPresentation | null>(null);
  const [catalogReady, setCatalogReady] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    void (async () => {
      let snapshot: PublishedPresentation | null = null;
      try { snapshot = await loadPublishedPresentation(request.signal); }
      catch { if (!request.signal.aborted) setError('Could not load the published presentation.'); }
      if (request.signal.aborted) return;
      const boards = await loadPdfBoards(snapshot?.boards.length ? snapshot.boards : undefined);
      const savedOrder = await loadTabOrder();
      if (request.signal.aborted) return;
      const order = resolveTabOrder(savedOrder ?? snapshot?.tabOrder, boards.map(item => item.id));
      setPublished(snapshot); setPdfBoards(boards); setTabOrder(order);
      setBoard(current => order.includes(current) ? current : boards[0]?.id ?? 'geometry');
    })().catch(() => { if (!request.signal.aborted) setError('Could not load board titles.'); })
      .finally(() => { if (!request.signal.aborted) setCatalogReady(true); });
    return () => request.abort();
  }, []);
  const [readyBoards, setReadyBoards] = useState<Record<string, ReadyBoard>>({});
  const [checkedBoards, setCheckedBoards] = useState<Record<string, true>>({});
  const readyRef = useRef(readyBoards);
  readyRef.current = readyBoards;
  const checkedRef = useRef(checkedBoards);
  checkedRef.current = checkedBoards;
  const seenRevision = useRef(boardRevision);
  const graphicCache = useRef<Partial<Record<GraphicBoard, { graphics: Partial<Record<PrototypeTypologyId, DisplayGraphic>>; urls: string[] }>>>({});
  const [pdfError, setPdfError] = useState('');
  const [draggingPdf, setDraggingPdf] = useState(false);
  const graphicRevision = useRef(boardRevision);
  useEffect(() => {
    if (!isGraphicBoard(board)) return;
    let active = true;
    if (graphicRevision.current !== boardRevision) {
      graphicRevision.current = boardRevision;
      for (const cached of Object.values(graphicCache.current)) cached?.urls.forEach(URL.revokeObjectURL);
      graphicCache.current = {};
    }
    const cached = graphicCache.current[board];
    setGraphics(cached?.graphics ?? {});
    const refresh = async () => {
      try {
        const records = await loadPresentationGraphics(board);
        if (!active) return;
        const next: Partial<Record<PrototypeTypologyId, DisplayGraphic>> = {}; const nextUrls: string[] = [];
        const publishedRecords = board === 'lobby-proofs' ? published?.lobbyProofs ?? [] : published?.[board] ?? [];
        for (const record of publishedRecords) {
          if (board === 'lobby-proofs' || record.typology === 'vertical-void-lobby') {
            next[record.typology] = { name: record.name, url: record.url };
          }
        }
        for (const record of records) {
          if (board !== 'lobby-proofs' && record.typology !== 'vertical-void-lobby') continue;
          const image = board === 'lobby-proofs' || record.image.type === 'image/webp' ? record.image : await lightenBoardFile(record.image);
          if (image !== record.image) await savePresentationGraphic(record.typology, record.name, image, board);
          const url = URL.createObjectURL(image); nextUrls.push(url); next[record.typology] = { name: record.name, url };
        }
        const previous = graphicCache.current[board];
        graphicCache.current[board] = { graphics: next, urls: nextUrls };
        setGraphics(next); setError("");
        previous?.urls.forEach(URL.revokeObjectURL);
      } catch { if (active) setError("Could not load the saved presentation graphics."); }
    };
    if (!cached || published) void refresh();
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("composition-presentation") : null;
    if (channel) channel.onmessage = () => { void refresh(); };
    return () => { active = false; channel?.close(); };
  }, [board, boardRevision, published]);
  useEffect(() => {
    let active = true;
    if (!catalogReady) return () => { active = false; };
    if (seenRevision.current !== boardRevision) {
      seenRevision.current = boardRevision;
      for (const item of Object.values(readyRef.current)) URL.revokeObjectURL(item.url);
      readyRef.current = {};
      checkedRef.current = {};
      setReadyBoards({});
      setCheckedBoards({});
    }
    const order = tabOrder;
    const index = order.indexOf(board);
    const wanted = [order[index - 1], order[index], order[index + 1]].filter((id): id is string => Boolean(id) && !BUILT_IN_BOARD_IDS.some(builtin => builtin === id));
    const missing = wanted.filter(id => !readyRef.current[id] && !checkedRef.current[id]);
    if (!missing.length) return () => { active = false; };
    void loadPresentationPdfs(missing).then(async files => {
      const ordered = [...missing].sort((a, b) => Number(b === board) - Number(a === board));
      for (const id of ordered) {
        if (!active) return;
        const file = files.get(id);
        const publishedSlide = published?.pdfs.find(item => item.id === id);
        let slide = file;
        if (!slide && publishedSlide) {
          if (/\.pdf($|\?)/i.test(publishedSlide.url)) {
            const response = await fetch(publishedSlide.url);
            if (!response.ok) throw new Error('Could not load the published slide.');
            slide = new Blob([await response.arrayBuffer()], { type: 'application/pdf' });
          } else {
            setReadyBoards(current => current[id] ? current : { ...current, [id]: { url: publishedSlide.url, image: true } });
            continue;
          }
        }
        if (!slide) continue;
        const image = await lightenBoardFile(slide);
        if (!active) return;
        if (image !== slide) await savePresentationPdf(image, id);
        const entry = rememberBoard(image);
        setReadyBoards(current => {
          if (current[id]) { URL.revokeObjectURL(entry.url); return current; }
          return { ...current, [id]: entry };
        });
      }
      if (!active) return;
      setCheckedBoards(current => ({ ...current, ...Object.fromEntries(missing.map(id => [id, true as const])) }));
      for (const id of missing) checkedRef.current[id] = true;
    }).catch(() => { if (active) setPdfError('Could not convert this PDF into a WebP slide.'); });
    return () => { active = false; };
  }, [board, tabOrder, boardRevision, published, catalogReady]);
  useEffect(() => () => { for (const item of Object.values(readyRef.current)) URL.revokeObjectURL(item.url); }, []);
  const addPdf = async (file?: File) => {
    if (!file) return;
    const named = file.name.toLowerCase();
    if (!['application/pdf', 'image/png', 'image/webp', 'image/jpeg'].includes(file.type) && !/\.(pdf|png|webp|jpe?g)$/.test(named)) { setPdfError('Choose a PNG, PDF, WebP, or JPEG slide.'); return; }
    try {
      setPdfError('');
      const slide = await lightenBoardFile(file, file.name);
      await savePresentationPdf(slide, board);
      const next = rememberBoard(slide);
      setReadyBoards(current => {
        if (current[board]) URL.revokeObjectURL(current[board].url);
        return { ...current, [board]: next };
      });
      setCheckedBoards(current => ({ ...current, [board]: true }));
    }
    catch { setPdfError('Could not add this PDF to the board.'); }
  };
  const boardOrder = tabOrder;
  const updateBoards = (next: PdfBoard[]) => { setPdfBoards(next); void savePdfBoards(next).catch(() => setError('Could not save the board title.')); };
  const updateTabOrder = (next: string[]) => { setTabOrder(next); void saveTabOrder(next).catch(() => setError('Could not save the board order.')); };
  const tabTitle = (id: string) => boardLabel(id, pdfBoards.find(item => item.id === id)?.title || 'Untitled Board');
  const graphicRulesIndex = boardOrder.indexOf('rules');
  const middleEnd = graphicRulesIndex === -1 ? boardOrder.length : graphicRulesIndex + 1;
  const isRules2D = (title: string) => /^rules\s*2d$/i.test(title.trim());
  const publishedRulesId = published?.boards.find(item => isRules2D(item.title))?.id;
  const firstMiddleTab = boardOrder.findIndex(id => id === publishedRulesId || isRules2D(tabTitle(id)) || id === 'rules');
  const middleStart = firstMiddleTab === -1 ? middleEnd : firstMiddleTab;
  const tabGroups = [boardOrder.slice(0, middleStart), boardOrder.slice(middleStart, middleEnd), boardOrder.slice(middleEnd)];
  const activeGroup = tabGroups.findIndex(ids => ids.includes(board));
  const populatedGroups = tabGroups.map((_, i) => i).filter(i => tabGroups[i].length > 0);
  const position = populatedGroups.indexOf(activeGroup);
  const previousGroup = populatedGroups[position - 1];
  const nextGroup = populatedGroups[position + 1];
  const placeTab = (targetId: string) => {
    if (!draggedBoard || draggedBoard === targetId) return;
    const next = [...boardOrder];
    const from = next.indexOf(draggedBoard);
    const to = next.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    updateTabOrder(next);
    setDraggedBoard(null);
  };
  const currentTitle = pdfBoards.find(item => item.id === board)?.title ?? 'PDF Board';
  const boardIndex = boardOrder.indexOf(board);
  const removeCurrentBoard = async () => {
    if (!isPdfBoard || !pdfBoards.some(item => item.id === board)) return;
    if (!window.confirm(`Delete "${currentTitle}" and its PDF from this browser?`)) return;
    const next = pdfBoards.filter(item => item.id !== board);
    const nextOrder = tabOrder.filter(id => id !== board);
    try {
      await deletePdfBoard(board, next);
      await saveTabOrder(nextOrder);
      setReadyBoards(current => {
        if (current[board]) URL.revokeObjectURL(current[board].url);
        const rest = { ...current };
        delete rest[board];
        return rest;
      });
      setPdfBoards(next);
      setTabOrder(nextOrder);
      setBoard(nextOrder[Math.min(Math.max(boardIndex, 0), nextOrder.length - 1)] ?? 'geometry');
      setPdfError('');
      setError('');
    } catch { setError('Could not delete the PDF board.'); }
  };
  const syncBoards = async (action: 'save' | 'load') => {
    if (action === 'load' && !window.confirm('Replace the boards in this browser with the saved GitHub boards?')) return;
    setSyncing(true);
    setSyncMessage('');
    try {
      if (action === 'save') await savePdfBoards(pdfBoards);
      const response = await fetch('/api/presentation-github', action === 'save' ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(await exportPresentationBackup()),
      } : { method: 'GET', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'GitHub request failed.');
      if (action === 'load') {
        const restored = await importPresentationBackup(result);
        const order = resolveTabOrder(restored.tabOrder, restored.boards.map(item => item.id));
        setPdfBoards(restored.boards);
        setTabOrder(order);
        setBoard(order[0] ?? 'geometry');
        setBoardRevision(value => value + 1);
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('composition-presentation');
          channel.postMessage('updated');
          channel.close();
        }
      }
      setSyncMessage(action === 'save' ? 'Boards saved to GitHub.' : 'Boards restored from GitHub.');
    } catch (error) { setSyncMessage(error instanceof Error ? error.message : 'Could not sync boards.'); }
    finally { setSyncing(false); }
  };
  const exportLobbyProofPng = async () => {
    setExportingLobby(true);
    setError("");
    try {
      const width = 4096;
      const header = Math.round(width * 0.045);
      const columnWidth = width / 5;
      const columnHeight = columnWidth * (5156 / 4096);
      const height = header + columnHeight;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.round(height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not export the Lobby Proofs board.");
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);
      const titleSize = Math.round(width * 0.0105);
      ctx.font = `700 ${titleSize}px Arial, sans-serif`;
      ctx.letterSpacing = `${titleSize * 0.08}px`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const titleX = Math.round(width * 0.008);
      ctx.fillStyle = "#D6AD4F";
      ctx.fillText("LOBBY", titleX, header / 2);
      const lobbyWidth = ctx.measureText("LOBBY").width;
      ctx.fillStyle = "#F7F6F5";
      ctx.fillText(" PROTO-FORMS", titleX + lobbyWidth, header / 2);
      const rule = Math.max(1, Math.round(width / 3200));
      const load = async (url?: string) => url ? createImageBitmap(await (await fetch(url)).blob()) : null;
      for (const [col, item] of lobbyTypologies.entries()) {
        const x = col * columnWidth;
        const y = header;
        const bitmap = await load(graphics[item.id]?.url);
        if (bitmap) {
          const scale = Math.min(columnWidth / bitmap.width, columnHeight / bitmap.height);
          const drawWidth = bitmap.width * scale;
          const drawHeight = bitmap.height * scale;
          ctx.drawImage(bitmap, x + (columnWidth - drawWidth) / 2, y + (columnHeight - drawHeight) / 2, drawWidth, drawHeight);
          bitmap.close();
        } else {
          ctx.fillStyle = "#d6ad4f";
          ctx.font = `600 ${Math.round(columnWidth * 0.045)}px Arial, sans-serif`;
          ctx.letterSpacing = "0px";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(item.name, x + columnWidth / 2, y + columnHeight / 2, columnWidth * 0.86);
        }
      }
      ctx.fillStyle = "#F7F6F5";
      for (let col = 1; col < lobbyTypologies.length; col++) ctx.fillRect(Math.round(col * columnWidth) - rule, header, rule, columnHeight);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Could not export the Lobby Proofs board.")), "image/png"));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "lobby-proofs-4096.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export the Lobby Proofs board.");
    } finally {
      setExportingLobby(false);
    }
  };
  return (
    <main data-board-page="presentation" className={`relative flex flex-col bg-black px-4 py-4 md:px-5 ${presentationMode ? 'h-full min-h-0' : 'min-h-screen'}`}>
      {!presentationMode && <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-xl font-semibold" style={{ color: "#d6ad4f" }}>Presentation</h1>

      </div>}
      {!presentationMode && <><div className="mt-3 overflow-x-auto pb-1"><AppNav /></div>
      {localApp && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <button type="button" disabled={syncing} onClick={() => void syncBoards('save')} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:'var(--line)'}}>Save boards to GitHub</button>
        <button type="button" disabled={syncing} onClick={() => void syncBoards('load')} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:'var(--line)'}}>Restore boards from GitHub</button>
        <span role="status" aria-live="polite">{syncing ? 'Connecting to GitHub…' : syncMessage}</span>
      </div>}</>}
      <div className={presentationMode && (isPdfBoard || isVerticalVoidBoard) ? "absolute inset-x-0 top-10 z-30 px-3 pb-3" : ""}><div className={`mt-4 flex w-full flex-wrap items-center gap-3 text-xs ${presentationMode ? 'justify-end' : ''}`} aria-label="Board navigation">
        {!presentationMode && <><button type="button" aria-label="Previous board" disabled={boardIndex === 0} onClick={() => setBoard(boardOrder[boardIndex - 1])} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor: "var(--line)"}}>←</button>
        <span aria-live="polite" className="min-w-32 text-center font-semibold" style={{color:"#d6ad4f"}}>{boardLabel(board, currentTitle)}</span>
        <button type="button" aria-label="Next board" disabled={boardIndex === boardOrder.length - 1} onClick={() => setBoard(boardOrder[boardIndex + 1])} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor: "var(--line)"}}>→</button></>}
      <div ref={tabsRef} className="inline-flex w-fit max-w-full flex-wrap text-xs" aria-label="Board tabs">
        {tabGroups.map((ids, i) => ids.length > 0 && (!presentationMode || i === activeGroup) && <div key={i} role="group" aria-label={`Group ${i + 1}`}
          className="flex max-w-full flex-wrap items-center gap-2 p-2"
          style={{backgroundColor: `color-mix(in srgb, var(--strip-group-${i + 1}) 20%, transparent)`}}>
          {presentationMode && previousGroup !== undefined && (
            <button type="button" className="stepped-frame presentation-board-tab px-3 py-1"
              aria-label={`Previous group, Group ${previousGroup + 1}`}
              onClick={() => setBoard(tabGroups[previousGroup][tabGroups[previousGroup].length - 1])}>
              ← Group {previousGroup + 1}
            </button>
          )}
          {ids.map(id => <button key={id} type="button" draggable={!presentationMode} onDragStart={event => {setDraggedBoard(id);event.dataTransfer.effectAllowed='move';}} onDragEnd={() => setDraggedBoard(null)} onDragOver={event => {if(draggedBoard)event.preventDefault();}} onDrop={event => {event.preventDefault();placeTab(id);}} onClick={() => setBoard(id)} aria-pressed={board===id} title={presentationMode ? undefined : "Drag to place this tab before, between, or after the others"} className="stepped-frame presentation-board-tab px-3 py-1">{tabTitle(id)}</button>)}
          {presentationMode && nextGroup !== undefined && (
            <button type="button" className="stepped-frame presentation-board-tab px-3 py-1"
              aria-label={`Next group, Group ${nextGroup + 1}`}
              onClick={() => setBoard(tabGroups[nextGroup][0])}>
              Group {nextGroup + 1} →
            </button>
          )}
        </div>)}
      </div>
      </div>
      <div className={`mt-3 flex items-center gap-2 text-xs ${presentationMode ? 'justify-center' : ''}`} aria-label="Board zoom controls">
        {presentationMode && <><button type="button" aria-label="Previous board" disabled={boardIndex === 0} onClick={() => setBoard(boardOrder[boardIndex - 1])} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:"var(--line)"}}>←</button>
        <span aria-live="polite" className="min-w-32 text-center font-semibold" style={{color:"#d6ad4f"}}>{boardLabel(board, currentTitle)}</span>
        <button type="button" aria-label="Next board" disabled={boardIndex === boardOrder.length - 1} onClick={() => setBoard(boardOrder[boardIndex + 1])} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:"var(--line)"}}>→</button></>}
        <label className="flex items-center gap-1">Zoom <select aria-label="Board zoom percentage" value={zoom} onChange={event => setZoom(Number(event.target.value))} className="rounded border bg-black px-2 py-1 text-white" style={{borderColor:'var(--line)'}}>{[0,25,50,75,100,200,300,400,500,600,700,800,900,1000].map(value => <option key={value} value={value}>{value}%</option>)}</select></label>
        {selectedVideo && <a href={selectedVideo.url} download className="rounded border px-3 py-1" style={{borderColor:'var(--line)',color:'#d6ad4f'}}>Download video</a>}
        {board === 'lobby-proofs' && <button type="button" disabled={exportingLobby} onClick={() => void exportLobbyProofPng()} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:'var(--line)',color:'#d6ad4f'}}>{exportingLobby ? 'Exporting PNG…' : 'Export PNG · 4096 px'}</button>}
        {presentationMode && <button data-board-edit-control type="button" onClick={() => setPresentationMode(false)} className="rounded border px-3 py-1" style={{borderColor:'var(--line)',color:'#d6ad4f'}}>Exit presentation mode</button>}
      </div></div>
      {!presentationMode && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <label className="flex min-w-0 items-center gap-2">Board <select aria-label="Select board to edit" value={board} onChange={event => setBoard(event.target.value)} className="min-w-0 rounded border bg-black px-2 py-1 text-white" style={{borderColor:'var(--line)'}}>{boardOrder.map(id => <option key={id} value={id}>{tabTitle(id)}</option>)}</select></label>
          <button data-board-edit-control type="button" onClick={() => setPresentationMode(true)} className="shrink-0 rounded border px-3 py-1" style={{borderColor:'var(--line)',color:'#d6ad4f'}}>Presentation Mode</button>
        </div>
        {isPdfBoard && <label className="flex items-center gap-2">Title <input aria-label="PDF board title" value={currentTitle} onChange={event => updateBoards(pdfBoards.map(item => item.id===board ? {...item,title:event.target.value} : item))} className="rounded border bg-black px-2 py-1 text-white" style={{borderColor:'var(--line)'}} /></label>}
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => {const item={id:'pdf-'+crypto.randomUUID(),title:'PDF Board '+(pdfBoards.length+1)};updateBoards([...pdfBoards,item]);updateTabOrder([...tabOrder,item.id]);setBoard(item.id);}} className="rounded border px-3 py-1" style={{borderColor:'var(--line)'}}>Add Board</button>
          {isPdfBoard && <button type="button" onClick={() => void removeCurrentBoard()} className="rounded border px-3 py-1" style={{borderColor:'var(--line)'}}>Delete board</button>}
        </div>
      </div>}
      <PresentationStrip key={board} board={board} presenting={presentationMode} tabsRef={tabsRef} />
      <div ref={viewportRef} className={`presentation-board-viewport relative mt-2 flex min-h-0 w-full flex-1 ${isProofBoard ? 'graphic-board-viewport overflow-auto' : 'pdf-board-viewport overflow-hidden'}`} style={presentationMode ? undefined : {height:'calc(100dvh - 17rem)'}} aria-label="Presentation board viewport">
      <div onDragEnter={event => {if(!isPdfBoard)return;event.preventDefault();setDraggingPdf(true);}} onDragOver={event => {if(isPdfBoard)event.preventDefault();}} onDragLeave={event => {if(!isPdfBoard)return;if(!event.currentTarget.contains(event.relatedTarget as Node|null))setDraggingPdf(false);}} onDrop={event => {if(!isPdfBoard)return;event.preventDefault();setDraggingPdf(false);void addPdf(event.dataTransfer.files[0]);}} className="presentation-pdf-board relative min-h-0 w-full flex-1 overflow-hidden border border-dashed" style={isPdfBoard ? {borderColor:draggingPdf?'#d6ad4f':'#b9bec6',background:'#050709'} : {position:'absolute',inset:0,visibility:'hidden',pointerEvents:'none'}} aria-hidden={!isPdfBoard}>
        {(() => { const index = boardOrder.indexOf(board); return [boardOrder[index - 1], board, boardOrder[index + 1]].filter((id): id is string => Boolean(id) && Boolean(readyBoards[id])).map(id => { const item = readyBoards[id]; const active = id === board; return <img key={item.url} alt={active ? 'Presentation board' : ''} src={item.url} decoding={active ? 'sync' : 'async'} className="absolute inset-0 h-full w-full" style={{...boardImageStyle, visibility: active ? 'visible' : 'hidden'}} />; }); })()}
        {isPdfBoard && (readyBoards[board] ? <div aria-hidden="true" className="absolute inset-0 z-10" /> : checkedBoards[board] ? <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2 text-center text-xs text-white"><span>Drop a PNG, PDF, WebP, or JPEG here</span><span className="text-[#d6ad4f]">PDFs are saved and shown as WebP</span><input type="file" accept="image/png,application/pdf,image/webp,image/jpeg,.png,.pdf,.webp,.jpg,.jpeg" className="sr-only" onChange={event => void addPdf(event.target.files?.[0])}/></label> : <p className="text-xs text-white">Loading slide…</p>)}
        {isPdfBoard && pdfError && <p role="alert" className="absolute bottom-2 left-2 bg-black/80 p-2 text-xs text-red-300">{pdfError}</p>}
      </div>
      {[...videoBoards].map(([id, video]) => {
        const active = id === board;
        if (!active && id !== boardOrder[boardIndex - 1] && id !== boardOrder[boardIndex + 1]) return null;
        return <div key={id} hidden={!active} className="relative min-h-0 w-full flex-1 overflow-hidden bg-black">
          <video className="absolute inset-0 h-full w-full object-contain" ref={node => { if (!active) node?.pause(); }} controls preload={active ? 'auto' : 'metadata'} playsInline aria-label={video.description} src={video.url}>Your browser does not support video playback.</video>
        </div>;
      })}
      {board === 'workspace-proofs' && <WorkspaceProofBoard slides={published?.pdfs} key={boardRevision} presenting={presentationMode} zoom={zoom} />}
      {isHybridBoard && <HybridProofBoard published={published?.hybridProofs} presenting={presentationMode} zoom={zoom} />}
      {board === 'lobby-proofs' ? <div className={presentationMode ? 'lobby-proofs-frame' : 'mx-auto'} style={{width: zoom + "%", minWidth: (11 * zoom) + "px"}}>
        <div className="lobby-proofs-board flex min-h-0 flex-col bg-black" style={{ aspectRatio: "4096 / 1182", width: "100%", "--lobby-zoom": zoom / 100 } as React.CSSProperties} aria-label="Lobby proofs, five typology columns">
          <h2 className="lobby-proof-title shrink-0"><span>LOBBY</span> PROTO-FORMS</h2>
          <div className={`lobby-proof-columns grid min-h-0 flex-1 grid-cols-5 ${presentationMode ? "" : "border border-[#b9bec6]"}`}>
            {lobbyTypologies.map((item) => {
              const graphic = graphics[item.id];
              return <article key={item.id} aria-label={`Lobby proof: ${item.name}`} className="relative min-h-0 min-w-0 overflow-hidden bg-black">
                {graphic ? <img alt={`${graphic.name} proof board`} src={graphic.url} className="absolute inset-0 h-full w-full object-contain object-center" /> : <div className="flex h-full flex-col items-center justify-center p-2 text-center"><h3 className="lobby-proof-text text-xs font-semibold uppercase" style={{ color: "#d6ad4f" }}>{item.name}</h3><p className="lobby-proof-text mt-1 text-xs text-white">Export PNG to Board to fill this column.</p></div>}
              </article>;
            })}
          </div>
        </div>
      </div> : isVerticalVoidBoard && <section
        aria-label="Vertical Void Lobby"
        className="presentation-pdf-board relative min-h-0 w-full flex-1 overflow-hidden bg-black"
      >
        {verticalVoidGraphic ? <img
          alt={`Vertical Void Lobby ${board === 'rules' ? 'graphic rules' : 'geometry views'}`}
          src={verticalVoidGraphic.url}
          className="absolute inset-0 h-full w-full"
          style={boardImageStyle}
        /> : <p className="p-2 text-xs text-white">Use {board === 'rules' ? 'Download Graphic Rules to Board' : 'Download Geometry Board'} in Vertical Void Lobby to add this board.</p>}
      </section>}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-300">{error}</p>}
    </main>
  );
}

