"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { loadPresentationGraphics, loadPresentationPdfs, savePresentationGraphic, savePresentationPdf, loadPdfBoards, savePdfBoards, saveBoardLayout, loadTabLayout, resolveTabGroups, exportPresentationBackup, importPresentationBackup, loadPublishedPresentation, BUILT_IN_BOARD_IDS, TEMP_GROUP, type PublishedPresentation, type PdfBoard } from "@/components/presentationGraphics";
import { presentationArchive } from './presentationArchive';
import { lightenBoardFile } from "@/components/boardRaster";
import { requestFormPersistence } from "@/components/formRepository";
import type { BoardCollection } from "@/components/presentationGraphics";
import type { PrototypeTypologyId } from "@/components/amphitheaterPrototype";
import AppNav from "@/components/AppNav";
import PresentationStrip, { chapterStyle } from "@/components/PresentationStrip";
import PresentationTitle, { chapterTitleName, titleIndex } from "./PresentationTitle";
import screenStyles from "./PresentationScreen.module.css";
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
const workspaceBoards = [
  { id: 'pdf-85cdb8e9-b0fa-4069-870a-6c0df40e7d2f', title: 'Prospera', url: '/boards/prospera-deae2067304d.webp' },
  { id: 'prospera-summary-18x18', title: 'Próspera · Five workspaces', url: '/boards/prospera-summary-18x18.webp' },
  { id: 'current', title: 'Preliminary 18x18 Poster', url: '/boards/preliminary-18x18-poster-071f07af4dcb.webp' },
];
const squarePresentation: PublishedPresentation = {
  boards: workspaceBoards.map(({ id, title }) => ({ id, title })),
  pdfs: workspaceBoards.map(({ id, url }) => ({ id, url })),
  geometry: [],
  rules: [],
};
const boardFileTypes = 'application/pdf,image/webp,image/jpeg,image/png,.pdf,.webp,.jpg,.jpeg,.png';
const zoomLevels = [0, 25, 50, 75, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
function isBoardFile(file: File) {
  return /^(application\/pdf|image\/(webp|jpeg|png))$/i.test(file.type) || /\.(pdf|webp|jpe?g|png)$/i.test(file.name);
}
function chapterLabel(index: number) {
  return index === TEMP_GROUP ? 'Temp' : `Chapter ${index + 1}`;
}
function dropIndex(event: DragEvent<HTMLDivElement>, length: number) {
  if ((event.target as Element).closest('[data-group-title]')) return 0;
  if ((event.target as Element).closest('label')) return length;
  // Include the gaps between tabs and the space at the end of each wrapped row.
  let index = length;
  for (const tab of event.currentTarget.querySelectorAll<HTMLElement>('[data-tab-index]')) {
    const rect = tab.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientY > rect.bottom) continue;
    index = Number(tab.dataset.tabIndex);
    if (event.clientX < rect.left + rect.width / 2) return index;
    index++;
  }
  return index;
}
const videoBoards: ReadonlyMap<string, { title: string; description: string; url: string }> = new Map([
  ['video', { title: 'Generation Demo', description: 'Proto-Form Generation · Gathering, 40 × 40 × 40 ft Void-Edge Workspace, and Lobby', url: '/tutorials/proto-form-demo-45s.mp4' }],
  ['site-demo', { title: 'Site Demo', description: 'Site Demo · Generate a Cascaded Workspace in Proto-Form Generation, compare it with Open Hall, and place four typologies on the Miami waterfront', url: '/tutorials/site-demo-proto.mp4' }],
  ['prospera-office-vision', {
    title: 'Próspera · Office Vision',
    description: 'Próspera at The Interface · Five workspaces, public demonstrations and evenings on Biscayne Bay',
    url: '/presentation-assets/prospera-office-vision.mp4',
  }],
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

function blockPresentationDrop(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = 'none';
}

function useBoardPan(board: string, zoom: number, imageUrl?: string) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (zoom <= 100) {
      viewport.scrollTo(0, 0);
      return;
    }

    const image = imageRef.current;
    const centerBoard = () => {
      // Zoom the fitted image, excluding any empty margins from the pan range.
      if (image && image.naturalWidth && image.naturalHeight) {
        const scale = Math.min(viewport.clientWidth / image.naturalWidth, viewport.clientHeight / image.naturalHeight) * zoom / 100;
        viewport.style.setProperty('--pan-width', image.naturalWidth * scale + 'px');
        viewport.style.setProperty('--pan-height', image.naturalHeight * scale + 'px');
      }
      viewport.scrollTo((viewport.scrollWidth - viewport.clientWidth) / 2, (viewport.scrollHeight - viewport.clientHeight) / 2);
    };
    centerBoard();
    if (image && !image.complete) image.addEventListener('load', centerBoard);
    // The same viewport can switch between the resizable tab and the fixed presentation canvas.
    const resize = new ResizeObserver(centerBoard);
    resize.observe(viewport);

    let drag: { id: number; x: number; y: number; scale: number } | undefined;
    const start = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      event.preventDefault();
      viewport.setPointerCapture(event.pointerId);
      // BoardMode scales the whole canvas, but scroll offsets use unscaled pixels.
      const scale = viewport.offsetWidth / viewport.getBoundingClientRect().width;
      drag = { id: event.pointerId, x: viewport.scrollLeft + event.clientX * scale, y: viewport.scrollTop + event.clientY * scale, scale };
    };
    const move = (event: PointerEvent) => {
      if (drag?.id !== event.pointerId) return;
      viewport.scrollTo(drag.x - event.clientX * drag.scale, drag.y - event.clientY * drag.scale);
    };
    const end = (event: PointerEvent) => {
      if (drag?.id === event.pointerId) drag = undefined;
    };
    viewport.addEventListener('pointerdown', start);
    viewport.addEventListener('pointermove', move);
    viewport.addEventListener('lostpointercapture', end);
    return () => {
      resize.disconnect();
      if (drag && viewport.hasPointerCapture(drag.id)) viewport.releasePointerCapture(drag.id);
      viewport.removeEventListener('pointerdown', start);
      viewport.removeEventListener('pointermove', move);
      viewport.removeEventListener('lostpointercapture', end);
      image?.removeEventListener('load', centerBoard);
      viewport.style.removeProperty('--pan-width');
      viewport.style.removeProperty('--pan-height');
    };
  }, [board, zoom, imageUrl]);
  return { viewportRef, imageRef };
}

function SquareBoardZone({ title, image, zoom, loading, disabled, error, onFiles }: {
  title: string;
  image?: string;
  zoom: number;
  loading: boolean;
  disabled: boolean;
  error: string;
  onFiles: (files: File[]) => void;
}) {
  const [dragging, setDragging] = useState(false);
  return <div className="mt-3 min-h-[min(18rem,85vw)] flex-1 [container-type:size]">
    <label aria-label="18x18 board drop zone"
      className="relative mx-auto flex aspect-square w-[min(100cqw,100cqh)] cursor-pointer flex-col items-center justify-center overflow-auto border border-dashed bg-[#050709] text-center focus-within:outline-2 focus-within:outline-[var(--accent-light)]"
      style={{ borderColor: dragging ? 'var(--accent-gold)' : 'var(--accent-secondary)' }}
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled || loading ? 'none' : 'copy';
        setDragging(!disabled && !loading);
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={event => {
        event.preventDefault();
        setDragging(false);
        if (!disabled && !loading) onFiles(Array.from(event.dataTransfer.files));
      }}>
      <input type="file" multiple className="sr-only" accept={boardFileTypes} aria-label="Choose 18x18 boards"
        disabled={disabled || loading} onChange={event => {
          onFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = '';
        }} />
      {image ? <img alt={title || '18x18 board'} draggable={false} src={image}
        className="absolute max-w-none object-contain"
        style={{ width: zoom + '%', height: zoom + '%', left: Math.max(0, (100 - zoom) / 2) + '%', top: Math.max(0, (100 - zoom) / 2) + '%' }} />
        : loading ? <span className="text-xs text-[var(--muted)]">Loading board…</span>
        : <span className="flex flex-col items-center gap-2 px-4">
          <span className="text-lg font-semibold">Drop boards here</span>
          <span className="text-xs text-[var(--muted)]">JPEG, PNG, PDF, or WebP</span>
          <span className="mt-2 rounded border border-[var(--accent-secondary)] bg-[var(--input-background)] px-4 py-2 text-sm text-[var(--accent-light)]">Choose files</span>
        </span>}
      {dragging && <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/80 text-[var(--accent-gold)]">Drop to add boards</span>}
      {error && <span role="alert" className="absolute bottom-2 bg-black/90 p-2 text-xs text-red-300">{error}</span>}
    </label>
  </div>;
}

function subscribeToMode(update: () => void) {
  window.addEventListener('popstate', update);
  return () => window.removeEventListener('popstate', update);
}
const presentationSearch = () => window.location.search;
const titleIds = Array.from({ length: TEMP_GROUP }, (_, i) => `group-title:${i}`);
const isTitle = (id: string) => titleIds.includes(id);
function navigationGroups(groups: string[][], hidden: string[]) {
  return groups.map((ids, i) => i < TEMP_GROUP && !hidden.includes(titleIds[i]) ? [titleIds[i], ...ids] : ids);
}

export default function PresentationBoards({ collection }: { collection: BoardCollection }) {
  const square = collection === '18x18';
  const wide = useBoardMode() && !square;
  const params = new URLSearchParams(useSyncExternalStore(subscribeToMode, presentationSearch, () => ''));
  const screen = params.get('presentationBoard') === 'screen' && !square;
  const presentationMode = wide || screen;
  const [presentedSlide, setPresentedSlide] = useState<string | null>(null);
  const [screenZoom, setScreenZoom] = useState(100);
  const setPresentationMode = (mode: '7407x2160' | 'screen' | 'off') => {
    setPresentedSlide(null);
    setScreenZoom(100);
    const url = new URL(window.location.href);
    url.searchParams.set('presentationBoard', mode);
    url.searchParams.delete('start');
    try { sessionStorage.setItem(PRESENTATION_BOARD_STORAGE_KEY, String(mode === '7407x2160')); } catch { /* Mode is still stored in the URL. */ }
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  const [graphics, setGraphics] = useState<Partial<Record<PrototypeTypologyId, DisplayGraphic>>>({});
  const [error, setError] = useState("");
  const [editorZoom, setZoom] = useState(100);
  const zoom = screen ? screenZoom : editorZoom;
  const [exportingLobby, setExportingLobby] = useState(false);
  const [editorBoard, setBoard] = useState('current');
  const ribbonRef = useRef<HTMLDivElement>(null);
  const [pdfBoards, setPdfBoards] = useState<PdfBoard[]>([{id:'current', title:'Blank Board'}]);
  const [tabGroups, setTabGroups] = useState<string[][]>(() =>
    Array.from({ length: square ? 1 : TEMP_GROUP + 1 }, (_, i) => i === 0 ? ['current'] : []));
  const addGroup = square ? 0 : TEMP_GROUP;
  const [catalogReady, setCatalogReady] = useState(false);
  const [hiddenPublished, setHiddenPublished] = useState<string[]>([]);
  // Title tabs participate in navigation only. Drag indices and saves use tabGroups.
  const groups = useMemo(() => !square && catalogReady ? navigationGroups(tabGroups, hiddenPublished) : tabGroups,
    [square, catalogReady, tabGroups, hiddenPublished]);
  const tabOrder = useMemo(() => groups.flat(), [groups]);
  const start = params.get('start');
  const initialGroup = start === 'chapter-1' || start === 'group-1' ? groups.find(ids => ids.length) : groups.find(ids => ids.includes(editorBoard));
  const firstBoard = tabGroups[0]?.[0];
  const startSlide = start && tabOrder.includes(start) ? start : !start || start === 'chapter-1' || start === 'group-1' ? firstBoard : initialGroup?.[0];
  const board = presentationMode ? presentedSlide ?? startSlide ?? editorBoard : editorBoard;
  const title = !square && isTitle(board);
  const selectSlide = presentationMode ? setPresentedSlide : setBoard;
  const [exporting, setExporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [localApp, setLocalApp] = useState(false);
  useEffect(() => { setLocalApp(/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname)); }, []);
  const [boardRevision, setBoardRevision] = useState(0);
  const [draggedBoard, setDraggedBoard] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ group: number; index: number } | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [pendingTitles, setPendingTitles] = useState(0);
  const saving = savingLayout || pendingTitles > 0;
  const selectedVideo = videoBoards.get(board);
  const isHybridBoard = board === 'hybrid-graphic-rules';
  const isProofBoard = board === 'lobby-proofs' || board === 'workspace-proofs' || isHybridBoard;
  const isPdfBoard = !title && !isGraphicBoard(board) && !isProofBoard && !selectedVideo;
  const isVerticalVoidBoard = board === 'geometry' || board === 'rules';
  const verticalVoidGraphic = graphics['vertical-void-lobby'];
  const [published, setPublished] = useState<PublishedPresentation | null>(null);
  const canEdit = !presentationMode && catalogReady && !syncing && !savingLayout && !exporting;
  const viewKey = 'board-view:' + collection;
  useEffect(() => {
    const request = new AbortController();
    void requestFormPersistence();
    void (async () => {
      let snapshot: PublishedPresentation | null = null;
      try { snapshot = square ? squarePresentation : await loadPublishedPresentation(request.signal); }
      catch { if (!request.signal.aborted) setError('Could not load the published presentation.'); }
      if (request.signal.aborted) return;
      const boards = await loadPdfBoards(snapshot?.boards, collection);
      const layout = await loadTabLayout(collection);
      if (request.signal.aborted) return;
      const hidden = [...new Set([...(snapshot?.hiddenPublished ?? []), ...(layout?.hiddenPublished ?? [])])];
      const groups = resolveTabGroups({ ...(layout ?? snapshot), hiddenPublished: hidden }, boards, snapshot, collection);
      setPublished(snapshot); setPdfBoards(boards); setTabGroups(groups);
      setHiddenPublished(hidden);
      const order = (square ? groups : navigationGroups(groups, hidden)).flat();
      let selected = !square && snapshot?.press ? groups.flat()[0] : order.includes('current') ? 'current' : groups.flat()[0] ?? order[0];
      try {
        const view = JSON.parse(localStorage.getItem(viewKey) ?? 'null');
        if (order.includes(view?.board)) selected = view.board;
        if (zoomLevels.includes(view?.zoom) && (!square || view.zoom > 0)) setZoom(view.zoom);
      } catch { /* Use the default view if preferences are unavailable. */ }
      setBoard(selected);
      setCatalogReady(true);
    })().catch(() => { if (!request.signal.aborted) setError('Could not open saved boards. Reload to try again.'); });
    return () => request.abort();
  }, [collection, square, viewKey]);
  useEffect(() => {
    if (!catalogReady) return;
    try { localStorage.setItem(viewKey, JSON.stringify({ board: editorBoard, zoom: editorZoom })); }
    catch { setError('The browser could not save your board selection and zoom.'); }
  }, [catalogReady, viewKey, editorBoard, editorZoom]);
  useEffect(() => {
    if (!saving) return;
    const warnDuringSave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warnDuringSave);
    return () => window.removeEventListener('beforeunload', warnDuringSave);
  }, [saving]);
  const [readyBoards, setReadyBoards] = useState<Record<string, ReadyBoard>>({});
  const [gallery, setGallery] = useState(false);
  const [detail, setDetail] = useState('');
  const [full, setFull] = useState('');
  const [nativeScreen, setNativeScreen] = useState(false);
  useEffect(() => {
    const changed = () => setNativeScreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const press = !square && published?.press?.[board] || undefined;
  const liveUrl = isPdfBoard ? readyBoards[board]?.url : isVerticalVoidBoard ? verticalVoidGraphic?.url : undefined;
  // Browser-local replacements win over the published edition. Proof editors stay live.
  const edition = press && !selectedVideo && (isProofBoard ? presentationMode : liveUrl === press.preview) ? press : undefined;
  const wantFull = !!edition && (presentationMode || nativeScreen || zoom > 100 || detail === board);
  useEffect(() => {
    if (!edition || !wantFull) return;
    let active = true;
    const raster = new Image();
    raster.src = edition.full;
    raster.decode().then(() => {
      if (!active) return;
      if (raster.naturalWidth === 7407 && raster.naturalHeight === 2160) setFull(edition.full);
      else setError('Incorrect image dimensions. Showing the preview.');
    }).catch(() => { if (active) setError('Full resolution unavailable. Showing the preview.'); });
    return () => { active = false; };
  }, [edition, wantFull]);
  const imageUrl = edition ? (wantFull && full === edition.full ? full : edition.preview) : liveUrl;
  const printedProof = isProofBoard && !!edition;
  const canPan = !square && zoom > 100 && (isProofBoard || !!imageUrl);
  const boardLocked = presentationMode || canPan;
  const { viewportRef, imageRef } = useBoardPan(board, canPan ? zoom : 100, imageUrl);
  const boardImageStyle = { objectFit: 'contain', transform: canPan ? undefined : `scale(${Math.max(zoom, 1) / 100})` } as const;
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
    const wanted = [order[index - 1], order[index], order[index + 1]].filter((id): id is string => Boolean(id) && !isTitle(id) && !BUILT_IN_BOARD_IDS.some(builtin => builtin === id));
    const missing = wanted.filter(id => !readyRef.current[id] && !checkedRef.current[id]);
    if (!missing.length) return () => { active = false; };
    void loadPresentationPdfs(missing, collection).then(async files => {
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
        if (image !== slide) await savePresentationPdf(image, id, collection);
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
  }, [board, tabOrder, boardRevision, published, catalogReady, collection]);
  useEffect(() => () => { for (const item of Object.values(readyRef.current)) URL.revokeObjectURL(item.url); }, []);
  const addPdf = async (file?: File) => {
    if (!file || !canEdit || boardLocked) return;
    if (!isBoardFile(file)) { setPdfError('Choose a PDF, WebP, JPEG, or PNG slide.'); return; }
    try {
      setSavingLayout(true);
      setPdfError('');
      const slide = await lightenBoardFile(file, file.name);
      await savePresentationPdf(slide, board, collection);
      const next = rememberBoard(slide);
      setReadyBoards(current => {
        if (current[board]) URL.revokeObjectURL(current[board].url);
        return { ...current, [board]: next };
      });
      setCheckedBoards(current => ({ ...current, [board]: true }));
    }
    catch { setPdfError('Could not add this file to the board.'); }
    finally { setSavingLayout(false); }
  };
  const boardOrder = tabOrder;
  const updateBoards = async (next: PdfBoard[]) => {
    setPdfBoards(next);
    setPendingTitles(count => count + 1);
    try { await savePdfBoards(next, collection); }
    catch { setError('Could not save the board title.'); }
    finally { setPendingTitles(count => count - 1); }
  };
  const tabTitle = (id: string) => isTitle(id) ? chapterTitleName(titleIds.indexOf(id)) : boardLabel(id, pdfBoards.find(item => item.id === id)?.title || 'Untitled Board');
  const activeGroup = groups.findIndex(ids => ids.includes(board));
  const populatedGroups = groups.map((_, i) => i).filter(i => groups[i].length > 0);
  const position = populatedGroups.indexOf(activeGroup);
  const previousGroup = populatedGroups[position - 1];
  const nextGroup = populatedGroups[position + 1];
  const endDrag = () => {
    setDraggedBoard(null);
    setDropTarget(null);
  };
  const placeBoards = async (group: number, index: number, files: File[] = [], movingId?: string, fillBlank = false) => {
    if (!canEdit || group < 0) return;
    if (files.some(file => !isBoardFile(file))) {
      setError('Choose PDF, WebP, JPEG, or PNG files. No boards were added.');
      return;
    }
    setSavingLayout(true);
    setError('');
    setPdfError('');
    try {
      const groups = tabGroups.map(ids => ids.filter(id => id !== movingId));
      const additions: PdfBoard[] = [];
      let boards = pdfBoards;
      const slides = new Map<string, Blob>();
      if (movingId) {
        const from = tabGroups[group].indexOf(movingId);
        if (from >= 0 && from < index) index--;
        if (from === index) return;
        groups[group].splice(index, 0, movingId);
      } else {
        for (const [fileIndex, file] of files.entries()) {
          const fillCurrent = fillBlank && fileIndex === 0;
          const id = fillCurrent ? board : 'pdf-' + crypto.randomUUID();
          const title = file.name.replace(/\.[^.]+$/, '').trim() || 'Untitled Board';
          const slide = await lightenBoardFile(file, file.name);
          if (slide === file) (await createImageBitmap(slide)).close();
          slides.set(id, slide);
          if (fillCurrent) {
            boards = boards.map(item => item.id === board && item.title === 'Blank Board' ? { id, title } : item);
          } else {
            additions.push({ id, title });
          }
        }
        if (!files.length) additions.push({ id: 'pdf-' + crypto.randomUUID(), title: (square ? 'Board ' : 'PDF Board ') + (pdfBoards.length + 1) });
        groups[group].splice(index, 0, ...additions.map(item => item.id));
      }
      boards = [...boards, ...additions];
      await saveBoardLayout(boards, groups, { collection, files: slides });
      setPdfBoards(boards);
      setTabGroups(groups);
      const filled = slides.get(board);
      if (filled) {
        const entry = rememberBoard(filled);
        setReadyBoards(current => ({ ...current, [board]: entry }));
        setBoard(board);
      } else if (additions.length) setBoard(additions[0].id);
    } catch {
      setError(files.length ? 'Could not add the boards. Check the files and available browser storage.' : 'Could not save the board layout.');
    } finally {
      setSavingLayout(false);
    }
  };
  const importSquareBoards = (files: File[]) => {
    if (!files.length || activeGroup < 0 || !checkedBoards[board]) return;
    const index = tabGroups[activeGroup].indexOf(board) + 1;
    void placeBoards(activeGroup, index, files, undefined, !readyBoards[board]);
  };
  const dropBoards = (event: DragEvent<HTMLDivElement>, group: number) => {
    event.preventDefault();
    endDrag();
    const files = Array.from(event.dataTransfer.files);
    const index = dropIndex(event, tabGroups[group].length);
    if (files.length) void placeBoards(group, index, files);
    else if (draggedBoard) void placeBoards(group, index, [], draggedBoard);
    else if (event.dataTransfer.types.includes('application/x-new-board')) void placeBoards(group, index);
  };
  const currentTitle = pdfBoards.find(item => item.id === board)?.title ?? 'PDF Board';
  const boardIndex = boardOrder.indexOf(board);
  useLayoutEffect(() => {
    if (presentationMode) ribbonRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [presentationMode, board, catalogReady]);
  useEffect(() => {
    if (!presentationMode) return;
    function navigate(event: KeyboardEvent) {
      if (gallery) { if (event.key === 'Escape') setGallery(false); return; }
      if (event.key === 'Escape') { setPresentationMode('off'); return; }
      if (!catalogReady || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target as HTMLElement).closest?.('video, select, input, textarea')) return;
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const next = boardOrder[boardIndex + step];
      if (next) setPresentedSlide(next);
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [presentationMode, boardIndex, boardOrder, catalogReady, gallery]);
  const boardName = tabTitle(board);
  const restorable = hiddenPublished.filter(id => !published?.hiddenPublished?.includes(id)).filter(id => isTitle(id) || BUILT_IN_BOARD_IDS.some(value => value === id)
    || published?.boards.some(item => item.id === id));
  const removeCurrentBoard = async () => {
    if (!canEdit || saving || boardIndex < 0) return;
    const hidePublished = !isPdfBoard || !!published?.boards.some(item => item.id === board);
    const detail = isPdfBoard ? ' This also deletes the local file.' : '';
    if (!window.confirm(`Delete “${boardName}” from this presentation in this browser?${detail}`)) return;
    const next = pdfBoards.filter(item => item.id !== board);
    const groups = tabGroups.map(ids => ids.filter(id => id !== board));
    const nextOrder = boardOrder.filter(id => id !== board);
    if (!nextOrder.length) {
      const id = 'pdf-' + crypto.randomUUID();
      next.push({ id, title: 'Blank Board' });
      groups[0].push(id);
      nextOrder.push(id);
    }
    try {
      setSavingLayout(true);
      await saveBoardLayout(next, groups, { collection, deletedId: board, hidePublished });
      if (hidePublished) setHiddenPublished(ids => [...ids, board]);
      setReadyBoards(current => {
        if (current[board]) URL.revokeObjectURL(current[board].url);
        const rest = { ...current };
        delete rest[board];
        return rest;
      });
      setCheckedBoards(current => {
        const rest = { ...current };
        delete rest[board];
        return rest;
      });
      setPdfBoards(next);
      setTabGroups(groups);
      setBoard(nextOrder[Math.min(boardIndex, nextOrder.length - 1)]);
      setPdfError('');
      setError('');
    } catch { setError('Could not delete the board.'); }
    finally { setSavingLayout(false); }
  };
  const restoreBoard = async (id: string) => {
    if (!canEdit || saving || !restorable.includes(id)) return;
    const original = published?.boards.find(item => item.id === id);
    const boards = original ? [...pdfBoards, original] : pdfBoards;
    const groups = tabGroups.map(ids => [...ids]);
    if (!isTitle(id)) {
      const group = published?.tabGroups?.findIndex(ids => ids.includes(id)) ?? -1;
      groups[group < 0 ? addGroup : group].push(id);
    }
    try {
      setSavingLayout(true);
      await saveBoardLayout(boards, groups, { collection, restoredId: id });
      setHiddenPublished(ids => ids.filter(value => value !== id));
      setPdfBoards(boards);
      setTabGroups(groups);
      setBoard(id);
      setPdfError('');
      setError('');
    } catch { setError('Could not restore the board.'); }
    finally { setSavingLayout(false); }
  };
  const exportBoards = async () => {
    if (!published || !canEdit || saving) return;
    setExporting(true);
    setSyncMessage('');
    try {
      const file = await presentationArchive(published, pdfBoards, tabGroups, hiddenPublished);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'presentation-' + new Date().toISOString().replace(/[:.]/g, '-') + '.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      setSyncMessage('ZIP prepared. Extract at the repository root to update public/presentation-assets.');
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : 'Could not export the boards.');
    } finally { setExporting(false); }
  };
  const syncBoards = async (action: 'save' | 'load') => {
    if (action === 'load' && !window.confirm('Replace the boards in this browser with the saved GitHub boards?')) return;
    setSyncing(true);
    setSyncMessage('');
    try {
      if (action === 'save') await saveBoardLayout(pdfBoards, tabGroups);
      const response = await fetch('/api/presentation-github', action === 'save' ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(await exportPresentationBackup()),
      } : { method: 'GET', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'GitHub request failed.');
      if (action === 'load') {
        await importPresentationBackup(result);
        const boards = await loadPdfBoards(published?.boards);
        setPdfBoards(boards);
        const groups = resolveTabGroups(result, boards, published);
        setTabGroups(groups);
        const hidden = result.hiddenPublished ?? [];
        setHiddenPublished(hidden);
        setBoard(groups.flat()[0] ?? navigationGroups(groups, hidden).flat()[0]);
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
      const width = 7407;
      const header = Math.round(width * 0.045);
      const columnWidth = width / 5;
      const columnHeight = 2160 - header;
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
      link.download = "lobby-proofs-7407.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export the Lobby Proofs board.");
    } finally {
      setExportingLobby(false);
    }
  };
  const pager = (
    <div className={square ? "contents" : screenStyles.pager}>
      <button type="button" aria-label="Previous board" disabled={boardIndex === 0} onClick={() => selectSlide(boardOrder[boardIndex - 1])} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:"var(--line)"}}>←</button>
      <span aria-live="polite" title={boardName} className="min-w-32 text-center font-semibold" style={{color:"#d6ad4f"}}>{boardName}</span>
      <button type="button" aria-label="Next board" disabled={boardIndex === boardOrder.length - 1} onClick={() => selectSlide(boardOrder[boardIndex + 1])} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:"var(--line)"}}>→</button>
    </div>
  );
  return (
    <main onDragEnterCapture={presentationMode ? blockPresentationDrop : undefined}
      onDragOverCapture={presentationMode ? blockPresentationDrop : undefined}
      onDropCapture={presentationMode ? blockPresentationDrop : undefined}
      data-board-page={collection === '18x18' ? '18x18' : 'presentation'} className={screen ? `flex flex-col ${screenStyles.screen}` : `relative flex flex-col bg-black px-4 py-4 md:px-5 ${square ? 'h-dvh' : presentationMode ? 'h-full min-h-0' : 'min-h-screen'}`}>
      {!presentationMode && <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-xl font-semibold" style={{ color: "#d6ad4f" }}>{square ? '18x18' : 'Presentation'}</h1>
        <span role="status" aria-live="polite" className="w-32 shrink-0 whitespace-nowrap text-xs">
          {saving ? 'Saving boards…' : ''}
        </span>
      </div>}
      {!presentationMode && <><div className={`mt-3 shrink-0 overflow-x-auto pb-1 ${square ? '[&_.app-nav_a]:whitespace-nowrap sm:[&_.app-nav]:flex-wrap' : ''}`}><AppNav /></div>
      {localApp && !square && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <button type="button" disabled={!canEdit || saving || !published} onClick={() => void exportBoards()}
          title="Download the catalog and edited assets for this repository without contacting GitHub"
          className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:'var(--accent-gold)',color:'var(--accent-gold)'}}>
          {exporting ? 'Preparing ZIP…' : 'Export for publication (ZIP)'}
        </button>
        <button type="button" disabled={!canEdit} onClick={() => void syncBoards('save')} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:'var(--line)'}}>Save boards to GitHub</button>
        <button type="button" disabled={!canEdit} onClick={() => void syncBoards('load')} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:'var(--line)'}}>Restore boards from GitHub</button>
        <span role="status" aria-live="polite">{syncing ? 'Connecting to GitHub…' : syncMessage}</span>
      </div>}</>}
      <div ref={ribbonRef} style={square ? undefined : chapterStyle(activeGroup)}
        className={`${square ? '' : screenStyles.ribbon} ${wide && (isPdfBoard || isVerticalVoidBoard) ? "pointer-events-none [&_button]:pointer-events-auto [&_label]:pointer-events-auto absolute inset-x-0 top-10 z-30 px-[40px] pb-3" : ""}`}>
      <div className={`mt-4 flex w-full flex-wrap items-center gap-3 text-xs ${presentationMode ? 'justify-end' : ''}`} aria-label="Board navigation">
        {!presentationMode && pager}
      <div className={`inline-flex max-w-full flex-wrap text-xs ${presentationMode ? screenStyles.strip : 'w-fit'}`} aria-label="Board tabs">
        {tabGroups.map((ids, i) => (presentationMode ? i === activeGroup : i !== TEMP_GROUP || ids.length > 0) &&
        <div key={i} role="group" aria-label={square ? 'Boards' : chapterLabel(i)}
          className={`flex max-w-full flex-wrap items-center gap-2 p-2 ${square ? '' : screenStyles.chapter}`}
          onDragOver={event => {
            const types = event.dataTransfer.types;
            if (!draggedBoard && !types.includes('Files') && !types.includes('application/x-new-board')) return;
            event.preventDefault();
            if (!canEdit) { event.dataTransfer.dropEffect = 'none'; return; }
            event.dataTransfer.dropEffect = draggedBoard ? 'move' : 'copy';
            setDropTarget({ group: i, index: dropIndex(event, ids.length) });
          }}
          onDragLeave={event => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
          }}
          onDrop={event => dropBoards(event, i)}
          style={{
            ...(!square && chapterStyle(i)),
            backgroundColor: square || presentationMode ? '#000' : `color-mix(in srgb, var(--chapter-color, #989ba3) ${dropTarget?.group === i ? 45 : 20}%, transparent)`,
            boxShadow: dropTarget?.group === i ? 'inset 0 0 0 2px var(--accent-gold)' : undefined,
          }}>
          {presentationMode && previousGroup !== undefined && (
            <button type="button" className="stepped-frame presentation-board-tab px-3 py-1"
              aria-label={`Previous chapter, ${chapterLabel(previousGroup)}`}
              onClick={() => selectSlide(groups[previousGroup][0])}>
              ← {chapterLabel(previousGroup)}
            </button>
          )}
          <div className={presentationMode ? screenStyles.slides : 'contents'}>
          {!square && catalogReady && i < TEMP_GROUP && !hiddenPublished.includes(titleIds[i]) && (
            <button type="button" data-group-title draggable={false}
              onClick={() => selectSlide(titleIds[i])} aria-pressed={board === titleIds[i]}
              className="stepped-frame presentation-board-tab shrink-0 px-3 py-1 font-semibold">
              {chapterTitleName(i)}
            </button>
          )}
          {i === TEMP_GROUP && <span className="px-1 font-semibold text-white/80">Temp</span>}
          {ids.map((id, index) => <div key={id} data-tab-index={index} className="relative min-w-0">
            {dropTarget?.group === i && dropTarget.index === index && <span className="pointer-events-none absolute -left-1.5 inset-y-0 w-0.5 bg-[#d6ad4f]" />}
            <button type="button" draggable={canEdit}
              onDragStart={event => {
                setDraggedBoard(id);
                event.dataTransfer.setData('application/x-presentation-board', id);
                event.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={endDrag} onClick={() => selectSlide(id)} aria-pressed={board === id}
              title={presentationMode ? undefined : square ? 'Drag to reorder boards' : 'Drag to move this board within or between chapters'}
              className={`stepped-frame presentation-board-tab max-w-full break-words px-3 py-1 ${canEdit ? 'cursor-grab active:cursor-grabbing' : ''}`}>
              {tabTitle(id)}
            </button>
            {dropTarget?.group === i && dropTarget.index === ids.length && index === ids.length - 1 &&
              <span className="pointer-events-none absolute -right-1.5 inset-y-0 w-0.5 bg-[#d6ad4f]" />}
          </div>)}
          </div>
          {presentationMode && nextGroup !== undefined && (
            <button type="button" className="stepped-frame presentation-board-tab px-3 py-1"
              aria-label={`Next chapter, ${chapterLabel(nextGroup)}`}
              onClick={() => selectSlide(groups[nextGroup][0])}>
              {chapterLabel(nextGroup)} →
            </button>
          )}
          {!square && i !== TEMP_GROUP && !presentationMode && <label
            className="cursor-pointer rounded border border-dashed border-white/80 px-2 py-1 text-white focus-within:outline"
            title="Drop boards here or click to add PDF, WebP, JPEG, or PNG files">
            + {chapterLabel(i)}
            <input type="file" multiple accept={boardFileTypes} disabled={!canEdit}
              aria-label={`Add files to ${chapterLabel(i)}`} className="sr-only"
              onChange={event => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = '';
                if (files.length) void placeBoards(i, ids.length, files);
              }} />
          </label>}
        </div>)}
      </div>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      </div>
      <div className={`mt-3 items-center gap-2 text-xs ${presentationMode ? screenStyles.toolbar : 'flex'}`} aria-label="Board zoom controls">
        {presentationMode && pager}
        <div className={presentationMode ? screenStyles.tools : "contents"}>
        {!title && <label className="flex items-center gap-1">Zoom <select aria-label="Board zoom percentage" value={zoom} onChange={event => (screen ? setScreenZoom : setZoom)(Number(event.target.value))} className="rounded border bg-black px-2 py-1 text-white" style={{borderColor:'var(--line)'}}>{zoomLevels.filter(value => (!square && !screen) || value > 0).map(value => <option key={value} value={value}>{value}%</option>)}</select></label>}
        {!square && published?.press && <>
          <button type="button" className="px-2 py-1 text-white" onClick={() => setGallery(!gallery)} aria-expanded={gallery}>Boards</button>
          {edition && <a className="px-2 py-1 text-[#d6ad4f]" href={edition.full} download
            onClick={() => setDetail(board)} title="Download full-resolution WebP">7407 px ↓</a>}
          {!presentationMode && edition && <button type="button" aria-pressed={detail === board} onClick={() => setDetail(detail === board ? '' : board)}>Full detail</button>}
          {presentationMode && <button type="button" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => setError('Use the browser fullscreen key.'))}>{nativeScreen ? 'Window' : 'Fullscreen'}</button>}
        </>}
        {selectedVideo && <a href={selectedVideo.url} download className="rounded border px-3 py-1" style={{borderColor:'var(--line)',color:'var(--chapter-label)'}}>Download video</a>}
        {board === 'lobby-proofs' && <button type="button" disabled={exportingLobby} onClick={() => void exportLobbyProofPng()} className="rounded border px-3 py-1 disabled:opacity-40" style={{borderColor:'var(--line)',color:'var(--chapter-label)'}}>{exportingLobby ? 'Exporting PNG…' : 'Export PNG · 7407 px'}</button>}
        </div>
        {presentationMode && <button data-board-edit-control type="button" onClick={() => setPresentationMode('off')} className="rounded border px-3 py-1" style={{borderColor:'var(--line)'}}>Exit presentation mode</button>}
      </div></div>
      {!presentationMode && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <label className="flex min-w-0 items-center gap-2">Board <select aria-label="Select board to edit" value={board} onChange={event => setBoard(event.target.value)} className="min-w-0 rounded border bg-black px-2 py-1 text-white" style={{borderColor:'var(--line)'}}>{boardOrder.map(id => <option key={id} value={id}>{tabTitle(id)}</option>)}</select></label>
          {!square && <button data-board-edit-control type="button" onClick={() => setPresentationMode('7407x2160')} className="shrink-0 rounded border px-3 py-1" style={{borderColor:'var(--line)',color:'#d6ad4f'}}>Presentation Wide</button>}
          {!square && <button data-board-edit-control type="button" onClick={() => setPresentationMode('screen')} className="shrink-0 rounded border px-3 py-1" style={{borderColor:'var(--line)',color:'#d6ad4f'}}>Presentation Mode</button>}
        </div>
        {isPdfBoard && <label className="flex items-center gap-2">Title <input aria-label={square ? 'Board title' : 'PDF board title'} disabled={!canEdit} value={currentTitle} onChange={event => updateBoards(pdfBoards.map(item => item.id===board ? {...item,title:event.target.value} : item))} className="rounded border bg-black px-2 py-1 text-white" style={{borderColor:'var(--line)'}} /></label>}
        <div className="flex flex-wrap items-center gap-2">
          {isPdfBoard && !boardLocked && readyBoards[board] && <label className="cursor-pointer rounded border border-[var(--line)] px-3 py-1 focus-within:outline">
            Replace file
            <input type="file" className="sr-only" accept={boardFileTypes} disabled={!canEdit}
              onChange={event => { void addPdf(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
          </label>}
          <button type="button" disabled={!canEdit} draggable={canEdit}
            onDragStart={event => {
              event.dataTransfer.setData('application/x-new-board', 'blank');
              event.dataTransfer.effectAllowed = 'copy';
            }}
            onDragEnd={endDrag} title={square ? 'Add a blank board' : 'Click to add a blank board to Temp or drag into a chapter'}
            onClick={() => void placeBoards(addGroup, tabGroups[addGroup].length)}
            className="rounded border px-3 py-1" style={{borderColor:'var(--line)'}}>Add Board</button>
          <button type="button" disabled={!canEdit || saving} onClick={() => void removeCurrentBoard()}
            className="rounded border border-red-400/50 px-3 py-1 text-red-300 hover:bg-red-950 disabled:opacity-40">Delete board</button>
          {restorable.length > 0 && <select aria-label="Restore deleted board" value="" disabled={!canEdit || saving}
            onChange={event => void restoreBoard(event.target.value)} className="max-w-60 rounded border border-[var(--line)] bg-black px-2 py-1 text-white">
            <option value="" disabled>Restore board…</option>
            {restorable.map(id => <option key={id} value={id}>{published?.boards.find(item => item.id === id)?.title ?? tabTitle(id)}</option>)}
          </select>}
          {canPan && <span role="status" className="text-[var(--accent-light)]">Drag to pan · Files locked above 100%</span>}
        </div>
      </div>}
      {gallery && !square && <div className="fixed inset-0 z-[999] overflow-y-auto bg-black p-6" aria-label="Presentation thumbnails" role="dialog">
        <button className="sticky top-0 bg-black p-3 text-[#d6ad4f]" onClick={() => setGallery(false)}>Close boards ×</button>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {tabOrder.map(id => {
            const tile = published?.press?.[id];
            if (!tile) return null;
            return <button key={id} className="border border-[#303c40] p-3 text-left text-white hover:border-[#d6ad4f]" onClick={() => { selectSlide(id); setGallery(false); }}>
              <img className="w-full" src={tile.thumb} loading="lazy" alt="" />
              <span className="mr-3 text-[#d6ad4f]">{String(tile.number).padStart(2,'0')}</span>{tile.title}
            </button>;
          })}
        </div>
      </div>}
      {!square && <PresentationStrip key={board} board={board} publishedColors={published?.stripColors?.[board]} presenting={presentationMode} ribbonRef={ribbonRef} />}
      {square ? <SquareBoardZone
        key={`square-${board}`} title={currentTitle} image={readyBoards[board]?.url} zoom={zoom}
        loading={!checkedBoards[board]} disabled={!canEdit} error={pdfError} onFiles={importSquareBoards}
      /> : <div ref={viewportRef} data-pan={canPan || undefined}
        onDragStartCapture={boardLocked ? event => event.preventDefault() : undefined}
        onDragEnterCapture={canPan ? blockPresentationDrop : undefined}
        onDragOverCapture={canPan ? blockPresentationDrop : undefined}
        onDropCapture={canPan ? blockPresentationDrop : undefined}
        className={`presentation-board-viewport relative mt-2 flex min-h-0 w-full flex-1 ${isProofBoard && !printedProof ? 'graphic-board-viewport overflow-auto' : 'pdf-board-viewport overflow-hidden'} ${wide && title ? screenStyles.wideTitle : ''}`}
        style={presentationMode ? undefined : {height:'max(16rem, 100dvh - 17rem)', flex: 'none', containerType: title ? 'size' : undefined}}
        aria-label="Presentation board viewport">
      {title && <PresentationTitle group={activeGroup} index={titleIndex(activeGroup, tabGroups[activeGroup])} />}
      <div
        onDragEnter={event => {
          if (!isPdfBoard || !canEdit || !event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setDraggingPdf(true);
        }}
        onDragOver={event => { if (isPdfBoard) event.preventDefault(); }}
        onDragLeave={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingPdf(false);
        }}
        onDrop={event => {
          if (!isPdfBoard) return;
          event.preventDefault();
          setDraggingPdf(false);
          void addPdf(event.dataTransfer.files[0]);
        }}
        className="presentation-pdf-board relative min-h-0 w-full flex-1 overflow-hidden border border-dashed"
        style={isPdfBoard || printedProof ? {borderColor: draggingPdf ? '#d6ad4f' : '#b9bec6', background: '#050709'} : {position:'absolute',inset:0,visibility:'hidden',pointerEvents:'none'}}
        aria-hidden={!isPdfBoard && !printedProof}>
        {printedProof && <img ref={imageRef} alt={edition.title} src={imageUrl} draggable={false} className="absolute inset-0 h-full w-full" style={boardImageStyle} />}
        {[boardOrder[boardIndex - 1], board, boardOrder[boardIndex + 1]].map(id => {
          const item = readyBoards[id];
          if (!item) return null;
          const active = isPdfBoard && id === board;
          return <img key={item.url} ref={active ? imageRef : undefined} draggable={false}
            alt={active ? 'Presentation board' : ''} src={active ? imageUrl : item.url} decoding={active ? 'sync' : 'async'}
            className="absolute inset-0 h-full w-full" style={{...boardImageStyle, visibility: active ? 'visible' : 'hidden'}} />;
        })}
        {isPdfBoard && !readyBoards[board] && (!checkedBoards[board] ? <p className="text-xs text-white">Loading slide…</p>
          : presentationMode ? <p className="text-xs text-white">Blank board</p>
          : <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2 text-center text-xs text-white">
            <span>Drop a PDF, WebP, JPEG, or PNG here</span>
            <span className="text-[#d6ad4f]">PDFs are saved and shown as WebP</span>
            <input type="file" disabled={!canEdit} accept={boardFileTypes} className="sr-only" onChange={event => void addPdf(event.target.files?.[0])}/>
          </label>)}
        {isPdfBoard && pdfError && <p role="alert" className="absolute bottom-2 left-2 bg-black/80 p-2 text-xs text-red-300">{pdfError}</p>}
      </div>
      {[...videoBoards].map(([id, video]) => {
        const active = id === board;
        if (!active && id !== boardOrder[boardIndex - 1] && id !== boardOrder[boardIndex + 1]) return null;
        return <div key={id} hidden={!active} className="relative min-h-0 w-full flex-1 overflow-hidden bg-black">
          <video className="absolute inset-0 h-full w-full object-contain" ref={node => { if (!active) node?.pause(); }} controls preload={active ? 'auto' : 'metadata'} playsInline aria-label={video.description} src={video.url}>Your browser does not support video playback.</video>
        </div>;
      })}
      {!printedProof && board === 'workspace-proofs' && <WorkspaceProofBoard slides={published?.pdfs} key={boardRevision} presenting={boardLocked} zoom={zoom} />}
      {!printedProof && isHybridBoard && <HybridProofBoard published={published?.hybridProofs} presenting={boardLocked} zoom={zoom} />}
      {!printedProof && board === 'lobby-proofs' ? <div className={boardLocked ? 'lobby-proofs-frame' : 'mx-auto'} style={{width: zoom + "%", minWidth: (11 * zoom) + "px"}}>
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
        {verticalVoidGraphic ? <img ref={imageRef} draggable={false}
          alt={`Vertical Void Lobby ${board === 'rules' ? 'graphic rules' : 'geometry views'}`}
          src={imageUrl}
          className="absolute inset-0 h-full w-full"
          style={boardImageStyle}
        /> : <p className="p-2 text-xs text-white">Use {board === 'rules' ? 'Download Graphic Rules to Board' : 'Download Geometry Board'} in Vertical Void Lobby to add this board.</p>}
      </section>}
      </div>}
    </main>
  );
}
