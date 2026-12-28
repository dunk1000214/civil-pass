import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Maximize2,
  Minimize2,
  PenTool,
  RotateCcw,
  Trash2,
  X
} from 'lucide-react';

interface ScratchpadCanvasProps {
  /** Changing this key (e.g. activeEx.id) automatically clears the paper for the next question */
  resetKey: string;
  onClose: () => void;
}

type ToolKind = 'pen' | 'eraser';

interface StrokePoint {
  x: number;
  y: number;
  p: number; // pressure 0..1
}

interface Stroke {
  tool: ToolKind;
  color: string;
  size: number;
  points: StrokePoint[];
}

const PEN_COLORS = [
  { id: 'black', label: '黑筆', hex: '#0f172a' },
  { id: 'blue', label: '藍筆', hex: '#1d4ed8' },
  { id: 'red', label: '紅筆訂正', hex: '#dc2626' }
];

export const ScratchpadCanvas: React.FC<ScratchpadCanvasProps> = ({ resetKey, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [tool, setTool] = useState<ToolKind>('pen');
  const [color, setColor] = useState<string>('#0f172a');
  const [penSize, setPenSize] = useState<number>(2.4);
  const [penOnly, setPenOnly] = useState<boolean>(false);
  const [tall, setTall] = useState<boolean>(false);
  const [strokeCount, setStrokeCount] = useState<number>(0);

  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawStroke = (st: Stroke) => {
      if (st.points.length === 0) return;
      ctx.save();
      if (st.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = st.size * 7;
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
    };

    for (const st of strokesRef.current) {
      drawStroke(st);
    }
    if (activeStrokeRef.current) {
      drawStroke(activeStrokeRef.current);
    }
    ctx.restore();
  }, []);

  const syncCanvasResolution = useCallback(() => {
    const canvas = canvasRef.current;
    const box = containerRef.current;
    if (!canvas || !box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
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
  }, [syncCanvasResolution, tall]);

  // Auto-clear clean grid paper when switching to a new question
  useEffect(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setStrokeCount(0);
    redrawAll();
  }, [resetKey, redrawAll]);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      p: e.pressure && e.pressure > 0 ? e.pressure : 0.5
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Palm rejection: when Apple Pencil / Pen-only mode is active, ignore finger touch so user can rest palm & scroll!
    if (penOnly && e.pointerType === 'touch') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    const pt = getLocalPoint(e);
    activeStrokeRef.current = {
      tool,
      color,
      size: penSize,
      points: [pt]
    };
    redrawAll();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    if (penOnly && e.pointerType === 'touch') return;

    e.preventDefault();
    const pt = getLocalPoint(e);
    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.2) return;
    pts.push(pt);
    redrawAll();
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
      strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
      setStrokeCount(strokesRef.current.length);
    }
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    redrawAll();
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    redrawAll();
  };

  const handleClear = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    redrawAll();
  };

  return (
    <div className="rounded-2xl border-2 border-[var(--primary)]/35 bg-[var(--card)] overflow-hidden shadow-xs">
      {/* Toolbar */}
      <div className="px-3 py-2 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] mr-1">
            <PenTool className="w-3.5 h-3.5" /> 手寫計算草稿紙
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

          {/* Eraser */}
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

          {/* Stroke Width */}
          <button
            type="button"
            onClick={() => setPenSize((s) => (s < 3 ? 3.8 : 2.2))}
            className="tap-scale px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            title="切換筆跡粗細"
          >
            {penSize < 3 ? '細筆' : '粗筆'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Apple Pencil Palm Rejection Toggle */}
          <button
            type="button"
            onClick={() => setPenOnly((v) => !v)}
            className={`tap-scale px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              penOnly
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
            title="iPad 必開：開啟後只感應 Apple Pencil，手掌可放心靠在螢幕上且可用手指上下捲動頁面"
          >
            {penOnly ? '✏️ 僅感應觸控筆 ON' : '防手掌誤觸'}
          </button>

          <button
            type="button"
            disabled={strokeCount === 0}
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

          <button
            type="button"
            onClick={() => setTall((v) => !v)}
            className="tap-scale p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            title={tall ? '縮小高度' : '加大草稿高度'}
            aria-label={tall ? '縮小高度' : '加大草稿高度'}
          >
            {tall ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="tap-scale p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            title="收合草稿紙"
            aria-label="收合草稿紙"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Engineering Grid Paper Surface */}
      <div
        ref={containerRef}
        className={`relative w-full transition-[height] duration-200 ${
          tall ? 'h-[520px]' : 'h-[320px] sm:h-[380px]'
        }`}
        style={{
          backgroundColor: '#fffdf7',
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)',
          backgroundSize: '24px 24px'
        }}
      >
        {strokeCount === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4 text-slate-400 select-none">
            <div className="text-xs sm:text-sm font-semibold">
              看著上方題目直接手寫解題步驟／自由體圖 ✍️
            </div>
            <div className="text-[11px] mt-0.5">
              寫完點下方展開提示與「核對標準答案」，再切紅筆訂正！（換下一題自動清紙）
            </div>
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`w-full h-full block cursor-crosshair ${
            penOnly ? 'touch-pan-y' : 'touch-none'
          }`}
        />
      </div>
    </div>
  );
};
