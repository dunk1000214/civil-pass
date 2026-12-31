import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Loader2,
  Maximize2,
  Minimize2,
  PenTool,
  RotateCcw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';

interface ScratchpadCanvasProps {
  /** Changing this key (e.g. activeEx.id) automatically clears the paper for the next question */
  resetKey: string;
  /** When true, fills 100% of parent flex container (used in pinned split-screen workspace) */
  fillHeight?: boolean;
  isFullscreen?: boolean;
  aiGrading?: boolean;
  onRequestAiGrade?: (canvasDataUrl: string) => void;
  onToggleFullscreen?: () => void;
  onClose?: () => void;
}

type ToolKind = 'pen' | 'eraser';
type EraserMode = 'stroke' | 'pixel';

interface StrokePoint {
  x: number;
  y: number;
  p: number;
}

interface Stroke {
  tool: ToolKind;
  color: string;
  size: number;
  points: StrokePoint[];
}

/**
 * Keeps handwritten strokes alive in memory per question/card ID so closing split-screen,
 * minimizing, or switching tabs NEVER wipes out the user's unfinished scratchpad!
 */
const draftStrokesCache = new Map<string, Stroke[]>();

function saveDraftStrokes(key: string, strokes: Stroke[]) {
  if (!key) return;
  if (strokes.length === 0) {
    draftStrokesCache.delete(key);
    return;
  }
  draftStrokesCache.set(key, strokes);
  if (draftStrokesCache.size > 24) {
    const oldestKey = draftStrokesCache.keys().next().value;
    if (oldestKey !== undefined) draftStrokesCache.delete(oldestKey);
  }
}

const PEN_COLORS = [
  { id: 'black', label: '黑筆', hex: '#0f172a' },
  { id: 'blue', label: '藍筆', hex: '#1d4ed8' },
  { id: 'red', label: '紅筆', hex: '#dc2626' }
];

const ERASER_SIZES = [
  { id: 'sm', label: '小', radius: 10 },
  { id: 'md', label: '中', radius: 20 },
  { id: 'lg', label: '大', radius: 34 }
] as const;

/** Exact Euclidean distance from point (px, py) to segment (ax, ay)-(bx, by) */
function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function strokeHitByCircle(st: Stroke, cx: number, cy: number, radius: number): boolean {
  if (st.tool === 'eraser' || st.points.length === 0) return false;
  const hitR = radius + st.size * 0.6;
  const pts = st.points;
  if (pts.length === 1) {
    return Math.hypot(cx - pts[0].x, cy - pts[0].y) <= hitR;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    if (distToSegment(cx, cy, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= hitR) {
      return true;
    }
  }
  return false;
}

export const ScratchpadCanvas: React.FC<ScratchpadCanvasProps> = ({
  resetKey,
  fillHeight = false,
  isFullscreen = false,
  aiGrading = false,
  onRequestAiGrade,
  onToggleFullscreen,
  onClose
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [tool, setTool] = useState<ToolKind>('pen');
  const [color, setColor] = useState<string>('#0f172a');
  const [penSize, setPenSize] = useState<number>(2.4);
  const [eraserMode, setEraserMode] = useState<EraserMode>('stroke');
  const [eraserRadius, setEraserRadius] = useState<number>(20);
  const [autoReturnPen, setAutoReturnPen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('civil_pass_auto_return_pen_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [penOnly, setPenOnly] = useState<boolean>(() => {
    try {
      return localStorage.getItem('civil_pass_pen_only_v1') === '1';
    } catch {
      return false;
    }
  });
  const [historyLen, setHistoryLen] = useState<number>(0);
  const [strokeCount, setStrokeCount] = useState<number>(0);
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);

  const strokesRef = useRef<Stroke[]>([]);
  const historyRef = useRef<Stroke[][]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const erasedInDragRef = useRef<boolean>(false);
  const prevEraserPtRef = useRef<StrokePoint | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const canvasRectRef = useRef<{ left: number; top: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('civil_pass_auto_return_pen_v1', autoReturnPen ? '1' : '0');
    } catch {
      // ignore
    }
  }, [autoReturnPen]);

  useEffect(() => {
    try {
      localStorage.setItem('civil_pass_pen_only_v1', penOnly ? '1' : '0');
    } catch {
      // ignore
    }
  }, [penOnly]);

  const getCtx = useCallback((): CanvasRenderingContext2D | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    if (!ctxRef.current || ctxRef.current.canvas !== canvas) {
      ctxRef.current =
        canvas.getContext('2d', { desynchronized: true } as CanvasRenderingContext2DSettings) ||
        canvas.getContext('2d');
    }
    return ctxRef.current;
  }, []);

  const pushHistory = (snapshot: Stroke[]) => {
    const next = [...historyRef.current, snapshot];
    if (next.length > 40) next.shift();
    historyRef.current = next;
    setHistoryLen(next.length);
  };

  const drawSingleStroke = useCallback((ctx: CanvasRenderingContext2D, st: Stroke) => {
    if (st.points.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (st.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineWidth = st.size;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.size;
    }

    const pts = st.points;
    ctx.beginPath();
    if (pts.length === 1) {
      ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = st.tool === 'eraser' ? 'rgba(0,0,0,1)' : st.color;
      ctx.fill();
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
    ctx.restore();
  }, []);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    for (const st of strokesRef.current) {
      drawSingleStroke(ctx, st);
    }
    if (activeStrokeRef.current) {
      drawSingleStroke(ctx, activeStrokeRef.current);
    }
    ctx.restore();
  }, [drawSingleStroke, getCtx]);

  /** Fast O(1) incremental segment draw so 120Hz Apple Pencil never lags or drops strokes */
  const drawIncrementalSegment = useCallback(
    (st: Stroke, prevPt: StrokePoint, nextPt: StrokePoint, prevPrevPt?: StrokePoint) => {
      const ctx = getCtx();
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (st.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = st.size;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = st.color;
        ctx.lineWidth = st.size;
      }
      ctx.beginPath();
      if (prevPrevPt) {
        const mid1x = (prevPrevPt.x + prevPt.x) / 2;
        const mid1y = (prevPrevPt.y + prevPt.y) / 2;
        const mid2x = (prevPt.x + nextPt.x) / 2;
        const mid2y = (prevPt.y + nextPt.y) / 2;
        ctx.moveTo(mid1x, mid1y);
        ctx.quadraticCurveTo(prevPt.x, prevPt.y, mid2x, mid2y);
      } else {
        ctx.moveTo(prevPt.x, prevPt.y);
        ctx.lineTo(nextPt.x, nextPt.y);
      }
      ctx.stroke();
      ctx.restore();
    },
    [getCtx]
  );

  const syncCanvasResolution = useCallback(() => {
    const canvas = canvasRef.current;
    const box = containerRef.current;
    if (!canvas || !box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    canvasRectRef.current = { left: rect.left, top: rect.top };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.round(rect.width * dpr);
    const nextH = Math.round(rect.height * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
      redrawAll();
    }
  }, [redrawAll]);

  useEffect(() => {
    syncCanvasResolution();
    const ro = new ResizeObserver(() => syncCanvasResolution());
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [syncCanvasResolution, fillHeight, isFullscreen]);

  // Native non-passive touch blockers on the canvas so iOS/iPadOS Safari NEVER triggers text highlight, callout, or accidental scroll while drawing!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blockTouch = (e: TouchEvent) => {
      e.preventDefault();
    };
    canvas.addEventListener('touchstart', blockTouch, { passive: false });
    canvas.addEventListener('touchmove', blockTouch, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', blockTouch);
      canvas.removeEventListener('touchmove', blockTouch);
    };
  }, []);

  // Restore cached strokes for this question/card (so closing split-screen or switching tabs NEVER wipes drafts!)
  useEffect(() => {
    const cached = draftStrokesCache.get(resetKey);
    strokesRef.current = cached ? [...cached] : [];
    historyRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    prevEraserPtRef.current = null;
    setStrokeCount(strokesRef.current.length);
    setHistoryLen(0);
    redrawAll();
  }, [resetKey, redrawAll]);

  const toLocalPoint = (clientX: number, clientY: number, pressure: number): StrokePoint => {
    const rect = canvasRectRef.current || canvasRef.current!.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
      p: pressure > 0 ? pressure : 0.5
    };
  };

  const applyStrokeEraserSweep = (pt: StrokePoint) => {
    const before = strokesRef.current;
    if (before.length === 0) {
      prevEraserPtRef.current = pt;
      return;
    }
    const prev = prevEraserPtRef.current;
    const samples: StrokePoint[] = [pt];
    if (prev) {
      const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      const step = Math.max(6, eraserRadius * 0.55);
      if (dist > step) {
        const count = Math.min(12, Math.ceil(dist / step));
        for (let i = 1; i < count; i++) {
          const t = i / count;
          samples.push({
            x: prev.x + (pt.x - prev.x) * t,
            y: prev.y + (pt.y - prev.y) * t,
            p: pt.p
          });
        }
      }
    }
    prevEraserPtRef.current = pt;

    const remaining = before.filter(
      (st) => !samples.some((s) => strokeHitByCircle(st, s.x, s.y, eraserRadius))
    );
    if (remaining.length !== before.length) {
      if (!erasedInDragRef.current) {
        pushHistory(before);
        erasedInDragRef.current = true;
      }
      strokesRef.current = remaining;
      saveDraftStrokes(resetKey, remaining);
      setStrokeCount(remaining.length);
      redrawAll();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // True Palm Rejection: when Pen-Only mode is ON, ignore finger/palm touches completely while keeping touch-action: none so Apple Pencil NEVER scrolls!
    if (penOnly && e.pointerType === 'touch') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Smart Pen-Priority Takeover: if Apple Pencil touches down while an accidental palm/touch stroke is in progress, immediately cancel the accidental touch!
    if (
      activePointerIdRef.current !== null &&
      e.pointerType === 'pen' &&
      activePointerTypeRef.current === 'touch'
    ) {
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      activePointerTypeRef.current = null;
      redrawAll();
    } else if (activePointerIdRef.current !== null) {
      return;
    }

    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    canvasRectRef.current = { left: rect.left, top: rect.top };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore on unsupported browsers
    }
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;
    erasedInDragRef.current = false;
    prevEraserPtRef.current = null;

    const pt = toLocalPoint(e.clientX, e.clientY, e.pressure);

    if (tool === 'eraser' && eraserMode === 'stroke') {
      setEraserCursor({ x: pt.x, y: pt.y });
      applyStrokeEraserSweep(pt);
      return;
    }

    if (tool === 'eraser') {
      setEraserCursor({ x: pt.x, y: pt.y });
    }

    const stroke: Stroke = {
      tool,
      color,
      size: tool === 'eraser' ? eraserRadius * 2 : penSize,
      points: [pt]
    };
    activeStrokeRef.current = stroke;

    // Draw initial dot immediately so short taps / punctuation always appear
    const ctx = getCtx();
    if (ctx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSingleStroke(ctx, stroke);
      ctx.restore();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (penOnly && e.pointerType === 'touch') return;

    e.preventDefault();
    const nativeEv = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof nativeEv.getCoalescedEvents === 'function' ? nativeEv.getCoalescedEvents() : [];
    const eventsToProcess = coalesced.length > 0 ? coalesced : [nativeEv];

    if (tool === 'eraser' && eraserMode === 'stroke') {
      let lastPt: StrokePoint | null = null;
      for (const ev of eventsToProcess) {
        const pt = toLocalPoint(ev.clientX, ev.clientY, ev.pressure);
        applyStrokeEraserSweep(pt);
        lastPt = pt;
      }
      if (lastPt) setEraserCursor({ x: lastPt.x, y: lastPt.y });
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    for (const ev of eventsToProcess) {
      const pt = toLocalPoint(ev.clientX, ev.clientY, ev.pressure);
      const pts = active.points;
      const prev = pts[pts.length - 1];
      // Ultra-sensitive 0.35px threshold so fine Chinese hooks, dots, and fast turns never drop
      if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.35) continue;
      const prevPrev = pts.length >= 2 ? pts[pts.length - 2] : undefined;
      pts.push(pt);
      drawIncrementalSegment(active, prev, pt, prevPrev);
      if (tool === 'eraser') {
        setEraserCursor({ x: pt.x, y: pt.y });
      }
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const wasEraser = tool === 'eraser';
    if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
      pushHistory(strokesRef.current);
      strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
      saveDraftStrokes(resetKey, strokesRef.current);
      setStrokeCount(strokesRef.current.length);
    }
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    erasedInDragRef.current = false;
    prevEraserPtRef.current = null;
    setEraserCursor(null);

    // GoodNotes-style Auto-Deselect: jump right back to pen after finishing an eraser stroke!
    if (wasEraser && autoReturnPen) {
      setTool('pen');
    }
  };

  const handleUndo = () => {
    if (historyRef.current.length === 0) return;
    const prevSnapshot = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    strokesRef.current = prevSnapshot;
    saveDraftStrokes(resetKey, prevSnapshot);
    setHistoryLen(historyRef.current.length);
    setStrokeCount(prevSnapshot.length);
    redrawAll();
  };

  const handleClear = () => {
    if (strokesRef.current.length === 0) return;
    pushHistory(strokesRef.current);
    strokesRef.current = [];
    activeStrokeRef.current = null;
    saveDraftStrokes(resetKey, []);
    setStrokeCount(0);
    redrawAll();
  };

  const handleTriggerAiGrade = () => {
    if (!onRequestAiGrade || !canvasRef.current || strokesRef.current.length === 0) return;
    const src = canvasRef.current;
    // Composite white paper background behind transparent canvas strokes so Vision AI reads ink clearly
    const out = document.createElement('canvas');
    const maxW = 1024;
    const scale = src.width > maxW ? maxW / src.width : 1;
    out.width = Math.max(1, Math.round(src.width * scale));
    out.height = Math.max(1, Math.round(src.height * scale));
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0, out.width, out.height);
    const dataUrl = out.toDataURL('image/jpeg', 0.82);
    out.width = 0;
    out.height = 0;
    onRequestAiGrade(dataUrl);
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
      className={`select-none rounded-2xl border-2 border-[var(--primary)]/35 bg-[var(--card)] overflow-hidden shadow-xs flex flex-col ${
        fillHeight ? 'h-full' : ''
      }`}
    >
      {/* Toolbar */}
      <div className="px-2.5 sm:px-3 py-2 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] mr-0.5">
            <PenTool className="w-3.5 h-3.5" /> 草稿紙
          </span>

          {/* Color Dots */}
          {PEN_COLORS.map((c) => {
            const active = tool === 'pen' && color === c.hex;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setTool('pen');
                  setColor(c.hex);
                }}
                title={c.label}
                className={`tap-scale inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  active
                    ? 'bg-[var(--card)] border-[var(--primary)] ring-1 ring-[var(--primary)] text-[var(--fg)]'
                    : 'bg-transparent border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: c.hex }}
                />
                <span className="hidden sm:inline">{c.label}</span>
              </button>
            );
          })}

          {/* Pen Width */}
          {tool === 'pen' && (
            <button
              type="button"
              onClick={() => setPenSize((s) => (s < 3 ? 3.8 : 2.2))}
              className="tap-scale px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              title="切換筆跡粗細"
            >
              {penSize < 3 ? '細筆' : '粗筆'}
            </button>
          )}

          {/* Eraser Toggle */}
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`tap-scale inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              tool === 'eraser'
                ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                : 'bg-[var(--card)] border-[var(--border)] text-[var(--fg)]'
            }`}
            title="橡皮擦"
          >
            <Eraser className="w-3.5 h-3.5" /> 擦
          </button>

          {/* Eraser Sub-Controls: GoodNotes Stroke Eraser vs Pixel + Size */}
          {tool === 'eraser' && (
            <div className="inline-flex items-center gap-1 bg-[var(--card)] border border-[var(--border)] rounded-lg px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setEraserMode((m) => (m === 'stroke' ? 'pixel' : 'stroke'))}
                className="text-[11px] font-bold text-[var(--primary)] px-1 py-0.5 rounded hover:bg-[var(--surface)] cursor-pointer"
                title="切換橡皮擦模式：整筆擦（碰到就刪整條線）或局部擦"
              >
                {eraserMode === 'stroke' ? '整筆擦' : '局部擦'}
              </button>
              <span className="text-[var(--border)]">|</span>
              {ERASER_SIZES.map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => setEraserRadius(sz.radius)}
                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded cursor-pointer ${
                    eraserRadius === sz.radius
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
              <span className="text-[var(--border)]">|</span>
              <button
                type="button"
                onClick={() => setAutoReturnPen((v) => !v)}
                className={`text-[11px] font-bold px-1.5 py-0.5 rounded cursor-pointer ${
                  autoReturnPen
                    ? 'bg-emerald-600 text-white'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
                title="橡皮擦畫完一筆放開後自動跳回原本的筆（GoodNotes 模式）"
              >
                {autoReturnPen ? '擦完回筆 ON' : '連續擦'}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {onRequestAiGrade && (
            <button
              type="button"
              disabled={strokeCount === 0 || aiGrading}
              onClick={handleTriggerAiGrade}
              className="tap-scale inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-[11px] font-bold shadow-xs disabled:opacity-40 cursor-pointer"
              title="把手寫算式傳給 AI，自動抓出哪一行公式／符號算錯"
            >
              {aiGrading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> 批改中…
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" /> AI 批改
                </>
              )}
            </button>
          )}

          {/* True Apple Pencil Palm Rejection Toggle */}
          <button
            type="button"
            onClick={() => setPenOnly((v) => !v)}
            className={`tap-scale px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              penOnly
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
            title="開啟後只感應 Apple Pencil，手掌靠在螢幕上不會畫到也不會滑動頁面"
          >
            {penOnly ? '✏️ 僅觸控筆 ON' : '防手掌誤觸'}
          </button>

          <button
            type="button"
            disabled={historyLen === 0}
            onClick={handleUndo}
            className="tap-scale p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[var(--fg)] disabled:opacity-35 cursor-pointer"
            title="上一步"
            aria-label="上一步"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={strokeCount === 0}
            onClick={handleClear}
            className="tap-scale p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[var(--error)] disabled:opacity-35 cursor-pointer"
            title="清空草稿紙"
            aria-label="清空草稿紙"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="tap-scale inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--primary)]/50 text-[var(--primary)] text-[11px] font-bold cursor-pointer"
              title={isFullscreen ? '退出全螢幕對照' : '開啟「題目固定＋全幅手寫」分割視窗'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" /> 退出分割
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" /> 分割對照
                </>
              )}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="tap-scale p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              title="收合草稿紙"
              aria-label="收合草稿紙"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Engineering Grid Paper Surface */}
      <div
        ref={containerRef}
        className={`relative w-full select-none ${
          fillHeight ? 'flex-1 min-h-[220px]' : 'h-[340px] sm:h-[400px]'
        }`}
        style={{
          backgroundColor: '#fffdf7',
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          touchAction: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none'
        }}
      >
        {strokeCount === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4 text-slate-400 select-none">
            <div className="text-xs sm:text-sm font-semibold">
              看著題目直接手寫解題步驟／自由體圖 ✍️
            </div>
            <div className="text-[11px] mt-0.5">
              {penOnly
                ? '已開啟僅感應觸控筆：手掌可直接靠在紙上安心寫！'
                : 'iPad 建議開啟「防手掌誤觸」＋「分割對照」，看題手寫免捲動！'}
            </div>
          </div>
        )}

        {/* Eraser visual ring while dragging */}
        {tool === 'eraser' && eraserCursor && (
          <div
            className="pointer-events-none absolute rounded-full border-2 border-rose-500/75 bg-rose-400/15"
            style={{
              width: eraserRadius * 2,
              height: eraserRadius * 2,
              left: eraserCursor.x - eraserRadius,
              top: eraserCursor.y - eraserRadius
            }}
          />
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            touchAction: 'none',
            WebkitUserSelect: 'none',
            userSelect: 'none',
            WebkitTouchCallout: 'none'
          }}
          className="w-full h-full block cursor-crosshair select-none touch-none"
        />
      </div>
    </div>
  );
};
