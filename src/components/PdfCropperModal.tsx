import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileUp,
  Hand,
  KeyRound,
  Loader2,
  Plus,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  X
} from 'lucide-react';
import { getSubjectById, SUBJECTS } from '../data/subjects';
import { autoMatchExampleId, detectQuestionsOnPage } from '../lib/geminiVision';
import { BlindExample, SubjectId } from '../types';

// Belt-and-suspenders polyfill for iOS Safari lacking ES2025 Map.prototype.getOrInsertComputed
if (typeof (Map.prototype as unknown as Record<string, unknown>).getOrInsertComputed !== 'function') {
  Object.defineProperty(Map.prototype, 'getOrInsertComputed', {
    configurable: true,
    writable: true,
    value: function <K, V>(this: Map<K, V>, key: K, callback: (k: K) => V): V {
      if (this.has(key)) return this.get(key) as V;
      const val = callback(key);
      this.set(key, val);
      return val;
    }
  });
}
if (
  typeof (WeakMap.prototype as unknown as Record<string, unknown>).getOrInsertComputed !== 'function'
) {
  Object.defineProperty(WeakMap.prototype, 'getOrInsertComputed', {
    configurable: true,
    writable: true,
    value: function <K extends WeakKey, V>(this: WeakMap<K, V>, key: K, callback: (k: K) => V): V {
      if (this.has(key)) return this.get(key) as V;
      const val = callback(key);
      this.set(key, val);
      return val;
    }
  });
}

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface CropBox {
  id: string;
  pageNum: number;
  label: string;
  /** 0..1000 normalized */
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  /** Existing BlindExample.id, '__new__' to create new, or '' unassigned */
  targetExampleId: string;
  source: 'ai' | 'manual';
}

type DragAction =
  | { kind: 'draw'; startX: number; startY: number; curX: number; curY: number }
  | {
      kind: 'move';
      boxId: string;
      startX: number;
      startY: number;
      orig: { ymin: number; xmin: number; ymax: number; xmax: number };
    }
  | {
      kind: 'resize';
      boxId: string;
      corner: 'nw' | 'ne' | 'sw' | 'se';
      orig: { ymin: number; xmin: number; ymax: number; xmax: number };
    };

export interface BatchImageAttachment {
  exampleId: string;
  imageData: string;
}

interface PdfCropperModalProps {
  open: boolean;
  examples: BlindExample[];
  defaultSubjectId: SubjectId;
  geminiApiKey: string;
  onSaveGeminiKey: (key: string) => void;
  onBatchImport: (attachments: BatchImageAttachment[], newExamples: BlindExample[]) => void;
  onClose: () => void;
}

export const PdfCropperModal: React.FC<PdfCropperModalProps> = ({
  open,
  examples,
  defaultSubjectId,
  geminiApiKey,
  onSaveGeminiKey,
  onBatchImport,
  onClose
}) => {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pdfName, setPdfName] = useState<string>('');
  const [numPages, setNumPages] = useState<number>(0);
  const [pageNum, setPageNum] = useState<number>(1);
  const [loadingPdf, setLoadingPdf] = useState<boolean>(false);
  const [renderingPage, setRenderingPage] = useState<boolean>(false);

  const [subjectId, setSubjectId] = useState<SubjectId>(defaultSubjectId);
  const [boxes, setBoxes] = useState<CropBox[]>([]);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragAction | null>(null);
  const [drawMode, setDrawMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  // API key inline input
  const [keyDraft, setKeyDraft] = useState<string>(geminiApiKey);
  const [showKeyInput, setShowKeyInput] = useState<boolean>(false);

  // AI scanning state
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [aiStatus, setAiStatus] = useState<string>('');
  const [aiError, setAiError] = useState<string>('');
  const [rangeStart, setRangeStart] = useState<number>(1);
  const [rangeEnd, setRangeEnd] = useState<number>(10);
  const [skipUnmatched, setSkipUnmatched] = useState<boolean>(true);
  const abortBatchRef = useRef<boolean>(false);

  // Import state
  const [importing, setImporting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setKeyDraft(geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    setSubjectId(defaultSubjectId);
  }, [defaultSubjectId]);

  const subjectExamples = examples.filter((e) => e.subjectId === subjectId);
  const matchPool = subjectExamples.length > 0 ? subjectExamples : examples;
  const imagedCount = matchPool.filter((e) => Boolean(e.questionImage)).length;
  const missingCount = matchPool.length - imagedCount;
  // Sort dropdown: missing-image examples first so manual assignment is super fast
  const orderedMatchPool = [
    ...matchPool.filter((e) => !e.questionImage),
    ...matchPool.filter((e) => Boolean(e.questionImage))
  ];

  const renderPageToCanvas = useCallback(
    async (doc: pdfjsLib.PDFDocumentProxy, targetPage: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      setRenderingPage(true);
      try {
        const page = await doc.getPage(targetPage);
        const viewport = page.getViewport({ scale: 1.75 });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        }
      } catch (err) {
        setAiError(`頁面顯示失敗：${err instanceof Error ? err.message : '未知錯誤'}`);
      } finally {
        setRenderingPage(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open || !pdfDoc) return;
    renderPageToCanvas(pdfDoc, pageNum);
  }, [open, pdfDoc, pageNum, renderPageToCanvas]);

  if (!open) return null;

  const handleLoadPdf = async (file: File) => {
    setLoadingPdf(true);
    setAiError('');
    setAiStatus('');
    try {
      const buf = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({
        data: buf,
        wasmUrl: '/pdfjs-wasm/',
        cMapUrl: '/pdfjs-cmaps/',
        cMapPacked: true,
        useSystemFonts: true
      }).promise;
      setPdfDoc(doc);
      setPdfName(file.name);
      setNumPages(doc.numPages);
      setPageNum(1);
      setRangeStart(1);
      setRangeEnd(Math.min(doc.numPages, 15));
      setBoxes([]);
      setSelectedBoxId(null);
    } catch (err) {
      setAiError(`無法讀取 PDF：${err instanceof Error ? err.message : '檔案格式異常'}`);
    } finally {
      setLoadingPdf(false);
    }
  };

  /** Renders any page offscreen and returns a JPEG data URL suitable for Gemini Vision or cropping */
  const renderPageOffscreen = async (
    doc: pdfjsLib.PDFDocumentProxy,
    pNum: number,
    scale = 1.6
  ): Promise<HTMLCanvasElement> => {
    const page = await doc.getPage(pNum);
    const viewport = page.getViewport({ scale });
    const off = document.createElement('canvas');
    off.width = viewport.width;
    off.height = viewport.height;
    const ctx = off.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, off.width, off.height);
    await page.render({ canvasContext: ctx, viewport, canvas: off }).promise;
    return off;
  };

  const scanSinglePage = async (
    pNum: number,
    activeKey: string
  ): Promise<{ found: number; matched: number; modelUsed: string }> => {
    if (!pdfDoc) return { found: 0, matched: 0, modelUsed: '' };
    const offCanvas = await renderPageOffscreen(pdfDoc, pNum, 1.35);
    const dataUrl = offCanvas.toDataURL('image/jpeg', 0.8);
    const candidateLabels = matchPool.map((e) => e.exampleLabel);

    let result;
    try {
      result = await detectQuestionsOnPage(activeKey, dataUrl, candidateLabels);
    } catch (err) {
      if (err instanceof Error && err.message === 'RATE_LIMIT') {
        setAiStatus(`第 ${pNum} 頁觸發免費額度節流，自動等待 6 秒後重試...`);
        await new Promise((r) => setTimeout(r, 6000));
        result = await detectQuestionsOnPage(activeKey, dataUrl, candidateLabels);
      } else {
        throw err;
      }
    }

    let matchedCount = 0;
    const newBoxes: CropBox[] = result.boxes.map((d, idx) => {
      const matchedId = autoMatchExampleId(d.label, matchPool);
      if (matchedId) matchedCount += 1;
      const fallbackTarget = skipUnmatched && matchPool.length > 0 ? '' : '__new__';
      return {
        id: `ai_${pNum}_${Date.now()}_${idx}`,
        pageNum: pNum,
        label: d.label || `第 ${pNum} 頁題目 ${idx + 1}`,
        ymin: d.box_2d[0],
        xmin: d.box_2d[1],
        ymax: d.box_2d[2],
        xmax: d.box_2d[3],
        targetExampleId: matchedId || fallbackTarget,
        source: 'ai'
      };
    });

    setBoxes((prev) => [
      // Replace previous AI boxes on this page while keeping manual boxes
      ...prev.filter((b) => !(b.pageNum === pNum && b.source === 'ai')),
      ...newBoxes
    ]);
    return { found: newBoxes.length, matched: matchedCount, modelUsed: result.modelUsed };
  };

  const handleAiScanCurrentPage = async () => {
    const activeKey = (keyDraft || geminiApiKey).trim();
    if (!activeKey) {
      setShowKeyInput(true);
      setAiError('請先貼上免費的 Gemini API Key 才能啟動 AI 自動切題。');
      return;
    }
    if (activeKey !== geminiApiKey) {
      onSaveGeminiKey(activeKey);
    }
    setAiBusy(true);
    setAiError('');
    setAiStatus(`✨ 正在用 Gemini 辨識第 ${pageNum} 頁的題目與圖示...`);
    try {
      const { found, matched, modelUsed } = await scanSinglePage(pageNum, activeKey);
      setAiStatus(
        found > 0
          ? `✓ 第 ${pageNum} 頁辨識完成（${modelUsed}），偵測 ${found} 題、自動配對 ${matched} 題！可直接拖拉框角微調。`
          : `第 ${pageNum} 頁未偵測到新題目（${modelUsed}），也可手動拉框。`
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 辨識失敗');
      setAiStatus('');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiBatchScan = async () => {
    if (!pdfDoc) return;
    const activeKey = (keyDraft || geminiApiKey).trim();
    if (!activeKey) {
      setShowKeyInput(true);
      setAiError('請先貼上免費的 Gemini API Key 才能啟動 AI 批次切題。');
      return;
    }
    if (activeKey !== geminiApiKey) {
      onSaveGeminiKey(activeKey);
    }

    const start = Math.max(1, Math.min(numPages, rangeStart));
    const end = Math.max(start, Math.min(numPages, rangeEnd));
    abortBatchRef.current = false;
    setAiBusy(true);
    setAiError('');
    let totalFound = 0;
    let totalMatched = 0;

    try {
      for (let p = start; p <= end; p++) {
        if (abortBatchRef.current) {
          setAiStatus(`已停止批次掃描，共偵測 ${totalFound} 題（已配對 ${totalMatched} 題）。`);
          break;
        }
        setPageNum(p);
        setAiStatus(
          `🚀 AI 批次掃描中：第 ${p} / ${end} 頁（偵測 ${totalFound} 題・已配對 ${totalMatched} 題）...`
        );
        const res = await scanSinglePage(p, activeKey);
        totalFound += res.found;
        totalMatched += res.matched;
        if (p < end && !abortBatchRef.current) {
          await new Promise((r) => setTimeout(r, 500));
        }
      }
      if (!abortBatchRef.current) {
        setAiStatus(
          `🎉 第 ${start}～${end} 頁掃描完成！共偵測 ${totalFound} 題，自動配對現有題庫 ${totalMatched} 題。`
        );
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '批次辨識中斷');
    } finally {
      setAiBusy(false);
    }
  };

  // Pointer coordinates normalized to 0..1000 relative to overlay box
  const getNormCoords = (e: React.PointerEvent): { x: number; y: number } | null => {
    const el = overlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.max(0, Math.min(1000, Math.round(((e.clientX - rect.left) / rect.width) * 1000)));
    const y = Math.max(0, Math.min(1000, Math.round(((e.clientY - rect.top) / rect.height) * 1000)));
    return { x, y };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent) => {
    if (!pdfDoc || aiBusy || !drawMode) return;
    const pt = getNormCoords(e);
    if (!pt) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ kind: 'draw', startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y });
    setSelectedBoxId(null);
  };

  const handleBoxPointerDown = (e: React.PointerEvent, box: CropBox) => {
    e.stopPropagation();
    const pt = getNormCoords(e);
    if (!pt) return;
    overlayRef.current?.setPointerCapture(e.pointerId);
    setSelectedBoxId(box.id);
    setDrag({
      kind: 'move',
      boxId: box.id,
      startX: pt.x,
      startY: pt.y,
      orig: { ymin: box.ymin, xmin: box.xmin, ymax: box.ymax, xmax: box.xmax }
    });
  };

  const handleResizePointerDown = (
    e: React.PointerEvent,
    box: CropBox,
    corner: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.stopPropagation();
    overlayRef.current?.setPointerCapture(e.pointerId);
    setSelectedBoxId(box.id);
    setDrag({
      kind: 'resize',
      boxId: box.id,
      corner,
      orig: { ymin: box.ymin, xmin: box.xmin, ymax: box.ymax, xmax: box.xmax }
    });
  };

  const handleOverlayPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const pt = getNormCoords(e);
    if (!pt) return;

    if (drag.kind === 'draw') {
      setDrag({ ...drag, curX: pt.x, curY: pt.y });
      return;
    }

    if (drag.kind === 'move') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      const w = drag.orig.xmax - drag.orig.xmin;
      const h = drag.orig.ymax - drag.orig.ymin;
      const nx = Math.max(0, Math.min(1000 - w, drag.orig.xmin + dx));
      const ny = Math.max(0, Math.min(1000 - h, drag.orig.ymin + dy));
      setBoxes((prev) =>
        prev.map((b) =>
          b.id === drag.boxId ? { ...b, xmin: nx, xmax: nx + w, ymin: ny, ymax: ny + h } : b
        )
      );
      return;
    }

    if (drag.kind === 'resize') {
      const minSize = 35;
      setBoxes((prev) =>
        prev.map((b) => {
          if (b.id !== drag.boxId) return b;
          let { ymin, xmin, ymax, xmax } = drag.orig;
          if (drag.corner === 'nw' || drag.corner === 'sw') {
            xmin = Math.min(xmax - minSize, Math.max(0, pt.x));
          }
          if (drag.corner === 'ne' || drag.corner === 'se') {
            xmax = Math.max(xmin + minSize, Math.min(1000, pt.x));
          }
          if (drag.corner === 'nw' || drag.corner === 'ne') {
            ymin = Math.min(ymax - minSize, Math.max(0, pt.y));
          }
          if (drag.corner === 'sw' || drag.corner === 'se') {
            ymax = Math.max(ymin + minSize, Math.min(1000, pt.y));
          }
          return { ...b, ymin, xmin, ymax, xmax };
        })
      );
    }
  };

  const handleOverlayPointerUp = () => {
    if (!drag) return;
    if (drag.kind === 'draw') {
      const xmin = Math.min(drag.startX, drag.curX);
      const xmax = Math.max(drag.startX, drag.curX);
      const ymin = Math.min(drag.startY, drag.curY);
      const ymax = Math.max(drag.startY, drag.curY);
      if (xmax - xmin >= 35 && ymax - ymin >= 25) {
        const countOnPage = boxes.filter((b) => b.pageNum === pageNum).length;
        const usedIds = new Set(boxes.map((b) => b.targetExampleId));
        const nextMissing = orderedMatchPool.find(
          (e) => !e.questionImage && !usedIds.has(e.id)
        );
        const newBox: CropBox = {
          id: `man_${pageNum}_${Date.now()}`,
          pageNum,
          label: nextMissing
            ? nextMissing.exampleLabel.replace(/[【】]/g, '')
            : `第 ${pageNum} 頁・題目 ${countOnPage + 1}`,
          ymin,
          xmin,
          ymax,
          xmax,
          targetExampleId: nextMissing ? nextMissing.id : '__new__',
          source: 'manual'
        };
        setBoxes((prev) => [...prev, newBox]);
        setSelectedBoxId(newBox.id);
      }
    }
    setDrag(null);
  };

  const handleConfirmImport = async () => {
    if (!pdfDoc) return;
    const validBoxes = boxes.filter((b) => b.targetExampleId && b.targetExampleId !== '');
    if (validBoxes.length === 0) return;

    setImporting(true);
    setAiError('');
    try {
      // Group by pageNum so each PDF page is rendered only once at high resolution
      const pageSet = Array.from(new Set(validBoxes.map((b) => b.pageNum)));
      const pageCanvases = new Map<number, HTMLCanvasElement>();
      for (const p of pageSet) {
        pageCanvases.set(p, await renderPageOffscreen(pdfDoc, p, 2.0));
      }

      const attachments: BatchImageAttachment[] = [];
      const newExamples: BlindExample[] = [];
      const now = new Date().toISOString();
      const baseChapter = pdfName.replace(/\.pdf$/i, '') || 'PDF 講義切題';

      validBoxes.forEach((box, idx) => {
        const srcCanvas = pageCanvases.get(box.pageNum);
        if (!srcCanvas) return;
        const sx = Math.round((box.xmin / 1000) * srcCanvas.width);
        const sy = Math.round((box.ymin / 1000) * srcCanvas.height);
        const sw = Math.max(20, Math.round(((box.xmax - box.xmin) / 1000) * srcCanvas.width));
        const sh = Math.max(20, Math.round(((box.ymax - box.ymin) / 1000) * srcCanvas.height));

        const maxW = 960;
        const scale = sw > maxW ? maxW / sw : 1;
        const out = document.createElement('canvas');
        out.width = Math.round(sw * scale);
        out.height = Math.round(sh * scale);
        const ctx = out.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
        const imageData = out.toDataURL('image/jpeg', 0.78);

        if (box.targetExampleId === '__new__') {
          newExamples.push({
            id: `pdf_ex_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            subjectId,
            chapter: baseChapter,
            typeTitle: `${getSubjectById(subjectId).short}・PDF 切題`,
            typeIndex: idx + 1,
            totalTypes: validBoxes.length,
            exampleLabel: box.label.startsWith('【') ? box.label : `【${box.label}】`,
            pageRef: `PDF p.${box.pageNum}`,
            summaryAndAnswer: '（請核對講義解答，或後續從 NotebookLM 補入詳解）',
            hint1Direction: '先辨識結構類型、邊界條件與受力／求解目標。',
            hint2Formulas: '列出本題型核心公式並檢查單位一致性。',
            hint3Sop: '依標準步驟列出平衡、變形相容或規範檢核式。',
            hint4Trap: '檢查正負號、單位換算與規範折減係數。',
            status: 'untested',
            lastMode: null,
            lastPracticed: null,
            questionImage: imageData,
            updatedAt: now
          });
        } else {
          attachments.push({ exampleId: box.targetExampleId, imageData });
        }
      });

      onBatchImport(attachments, newExamples);
      setBoxes([]);
      setSelectedBoxId(null);
      setAiStatus(
        `✓ 已成功匯入 ${validBoxes.length} 題並清空清單！可繼續翻頁框選下一章，或點右上角 ✕ 回去刷題。`
      );
    } catch (err) {
      setAiError(`匯入失敗：${err instanceof Error ? err.message : '未知錯誤'}`);
    } finally {
      setImporting(false);
    }
  };

  const pageBoxes = boxes.filter((b) => b.pageNum === pageNum);
  const readyCount = boxes.filter((b) => b.targetExampleId && b.targetExampleId !== '').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4">
      <div className="w-full max-w-6xl h-[94vh] rounded-2xl bg-[var(--card)] border border-[var(--border)] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="px-4 py-3 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Scissors className="w-5 h-5 text-[var(--primary)] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                PDF 智慧切題（AI 自動辨識 ＋ 手動拉框微調）
              </h3>
              <p className="text-[11px] text-[var(--muted)] truncate">
                講義 PDF 僅在瀏覽器本機處理，切完後只存題目截圖並自動同步雲端
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value as SubjectId)}
              className="px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)]"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  配對科目：{s.name}
                </option>
              ))}
            </select>

            <button
              onClick={() => setShowKeyInput((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                geminiApiKey
                  ? 'bg-[var(--card)] border-[var(--border)] text-[var(--fg)]'
                  : 'bg-[var(--card)] border-[var(--warning)] text-[var(--warning)]'
              }`}
              title="設定 Gemini API Key"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {geminiApiKey ? '已設 API Key' : '設定 API Key'}
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--card)] cursor-pointer"
              aria-label="關閉"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Optional Inline API Key Panel */}
        {showKeyInput && (
          <div className="px-4 py-3 bg-[var(--bg)] border-b border-[var(--border)] space-y-2 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold">
                免費取得 Gemini API Key（30 秒）：登入 Google AI Studio → 點「Create API Key」→ 複製貼上
              </span>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
              >
                開啟 Google AI Studio <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="貼上 AIzaSy... 開頭的 Gemini API Key"
                className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-mono"
              />
              <button
                onClick={() => {
                  onSaveGeminiKey(keyDraft.trim());
                  setShowKeyInput(false);
                  setAiError('');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold cursor-pointer"
              >
                儲存 Key
              </button>
            </div>
          </div>
        )}

        {/* Main Body */}
        {!pdfDoc ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
              {loadingPdf ? <Loader2 className="w-8 h-8 animate-spin" /> : <FileUp className="w-8 h-8" />}
            </div>
            <div className="space-y-1 max-w-md">
              <div className="text-base font-bold">選擇一章講義掃描 PDF 開始切題</div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                匯入後可用 <strong>AI 一鍵自動框出題目與圖示（自動避開解答）</strong>，也能直接在畫面上用滑鼠或手指拉框微調，最後一鍵配對進你的盲測題庫！
              </p>
            </div>
            <label className="tap-scale inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer shadow-sm">
              <FileUp className="w-4 h-4" />
              {loadingPdf ? '載入 PDF 中...' : '選擇 PDF 講義檔'}
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                disabled={loadingPdf}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLoadPdf(f);
                  e.target.value = '';
                }}
              />
            </label>
            {aiError && <div className="text-xs text-[var(--error)]">{aiError}</div>}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:grid lg:grid-cols-12 lg:overflow-hidden">
            {/* Left: PDF Canvas + Interactive Crop Overlay */}
            <div className="lg:col-span-8 flex flex-col lg:min-h-0 bg-[var(--bg)] border-b lg:border-b-0 lg:border-r border-[var(--border)] shrink-0 lg:shrink">
              {/* Page Controls + AI Action Bar */}
              <div className="px-3 py-2 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={pageNum <= 1 || aiBusy}
                    onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-semibold tabular-nums px-1">
                    第{' '}
                    <input
                      type="text"
                      inputMode="numeric"
                      value={pageNum}
                      disabled={aiBusy}
                      onChange={(e) => {
                        const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
                        if (!isNaN(n) && n >= 1 && n <= numPages) setPageNum(n);
                      }}
                      className="w-10 text-center py-0.5 rounded bg-[var(--card)] border border-[var(--border)] font-mono"
                    />{' '}
                    / {numPages} 頁
                  </span>
                  <button
                    disabled={pageNum >= numPages || aiBusy}
                    onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                    className="p-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <label className="ml-1 text-xs text-[var(--primary)] hover:underline cursor-pointer">
                    換 PDF
                    <input
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleLoadPdf(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    disabled={aiBusy}
                    onClick={handleAiScanCurrentPage}
                    className="tap-scale inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {aiBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    AI 偵測本頁
                  </button>

                  {!aiBusy ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs">
                      <span className="text-[var(--muted)]">頁</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rangeStart}
                        onChange={(e) => {
                          const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
                          setRangeStart(isNaN(n) ? 1 : Math.max(1, Math.min(numPages, n)));
                        }}
                        className="w-9 text-center rounded bg-[var(--surface)] border border-[var(--border)] font-mono"
                      />
                      <span>～</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rangeEnd}
                        onChange={(e) => {
                          const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
                          setRangeEnd(isNaN(n) ? numPages : Math.max(1, Math.min(numPages, n)));
                        }}
                        className="w-9 text-center rounded bg-[var(--surface)] border border-[var(--border)] font-mono"
                      />
                      <button
                        onClick={handleAiBatchScan}
                        className="ml-1 px-2 py-0.5 rounded-lg bg-[var(--surface)] border border-[var(--primary)] text-[var(--primary)] font-semibold hover:bg-[var(--primary)] hover:text-[var(--primary-fg)] transition cursor-pointer"
                      >
                        批次掃描
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        abortBatchRef.current = true;
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--error)] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" /> 停止掃描
                    </button>
                  )}
                </div>
              </div>

              {/* Manual Draw vs Scroll Mode Toggle Bar */}
              <div className="px-3 py-1.5 bg-[var(--card)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="inline-flex items-center p-0.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setDrawMode(false)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      !drawMode
                        ? 'bg-[var(--primary)] text-[var(--primary-fg)] shadow-sm'
                        : 'text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    <Hand className="w-3.5 h-3.5" /> 捲動瀏覽
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawMode(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      drawMode
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5" /> 手動拉框
                  </button>
                </div>
                <span className="text-[11px] text-[var(--muted)]">
                  {drawMode
                    ? '✂️ 在題目上按住拖拉畫框（含圖、避開解答），點框上 ✕ 可秒刪'
                    : '👆 目前為捲動模式（不會誤畫框），要自己框題請點左邊「手動拉框」'}
                </span>
              </div>

              {(aiStatus || aiError) && (
                <div
                  className={`px-3 py-1.5 text-xs border-b border-[var(--border)] shrink-0 ${
                    aiError
                      ? 'bg-[var(--surface)] text-[var(--error)] font-medium'
                      : 'bg-[var(--surface)] text-[var(--primary)] font-medium'
                  }`}
                >
                  {aiError || aiStatus}
                </div>
              )}

              {/* Full-Page Canvas Stage (no vertical clipping on mobile!) */}
              <div className="lg:flex-1 lg:overflow-auto p-2 sm:p-3 flex justify-center items-start">
                <div className="relative inline-block w-full lg:w-auto max-w-full shadow-lg border border-[var(--border)] bg-white">
                  <canvas ref={canvasRef} className="block w-full lg:w-auto max-w-full h-auto" />

                  {renderingPage && (
                    <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                      <Loader2 className="w-6 h-6 animate-spin text-[var(--primary)]" />
                    </div>
                  )}

                  {/* Interactive Crop Overlay */}
                  <div
                    ref={overlayRef}
                    onPointerDown={handleOverlayPointerDown}
                    onPointerMove={handleOverlayPointerMove}
                    onPointerUp={handleOverlayPointerUp}
                    className={`absolute inset-0 select-none ${
                      drawMode
                        ? 'touch-none cursor-crosshair pointer-events-auto'
                        : 'pointer-events-none'
                    }`}
                  >
                    {pageBoxes.map((box) => {
                      const isSel = box.id === selectedBoxId;
                      return (
                        <div
                          key={box.id}
                          onPointerDown={(e) => handleBoxPointerDown(e, box)}
                          style={{
                            top: `${box.ymin / 10}%`,
                            left: `${box.xmin / 10}%`,
                            height: `${(box.ymax - box.ymin) / 10}%`,
                            width: `${(box.xmax - box.xmin) / 10}%`
                          }}
                          className={`pointer-events-auto touch-none absolute border-2 cursor-move transition-colors ${
                            isSel
                              ? 'border-emerald-500 bg-emerald-500/15 z-20'
                              : 'border-sky-500 bg-sky-500/10 hover:bg-sky-500/15 z-10'
                          }`}
                        >
                          {/* Label badge + direct 1-tap delete button right on the box */}
                          <div className="absolute -top-6 left-0 flex items-center gap-1 whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold text-white shadow ${
                                isSel ? 'bg-emerald-600' : 'bg-sky-600'
                              }`}
                            >
                              {box.source === 'ai' ? '✨ ' : ''}
                              {box.label}
                            </span>
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                setBoxes((prev) => prev.filter((b) => b.id !== box.id));
                                if (selectedBoxId === box.id) setSelectedBoxId(null);
                              }}
                              title="刪除此框"
                              aria-label="刪除此框"
                              className="w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center justify-center shadow cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>

                          {/* 4 Corner Resize Handles */}
                          {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                            <div
                              key={corner}
                              onPointerDown={(e) => handleResizePointerDown(e, box, corner)}
                              className={`absolute w-4 h-4 rounded-full bg-white border-2 shadow ${
                                isSel ? 'border-emerald-600' : 'border-sky-600'
                              } ${
                                corner === 'nw'
                                  ? '-top-2 -left-2 cursor-nwse-resize'
                                  : corner === 'ne'
                                    ? '-top-2 -right-2 cursor-nesw-resize'
                                    : corner === 'sw'
                                      ? '-bottom-2 -left-2 cursor-nesw-resize'
                                      : '-bottom-2 -right-2 cursor-nwse-resize'
                              }`}
                            />
                          ))}
                        </div>
                      );
                    })}

                    {/* Live Drawing Preview Box */}
                    {drag?.kind === 'draw' && (
                      <div
                        style={{
                          top: `${Math.min(drag.startY, drag.curY) / 10}%`,
                          left: `${Math.min(drag.startX, drag.curX) / 10}%`,
                          height: `${Math.abs(drag.curY - drag.startY) / 10}%`,
                          width: `${Math.abs(drag.curX - drag.startX) / 10}%`
                        }}
                        className="absolute border-2 border-dashed border-emerald-500 bg-emerald-500/15 pointer-events-none z-30"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Detected Boxes & Matching List */}
            <div className="lg:col-span-4 flex flex-col lg:min-h-0 bg-[var(--card)]">
              <div className="px-3.5 py-2.5 border-b border-[var(--border)] space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold">
                    待匯入框 ({boxes.length} 題，預計匯入 {readyCount} 題)
                  </div>
                  {boxes.length > 0 && (
                    <button
                      onClick={() => {
                        if (window.confirm('確定清除所有待匯入的題目框嗎？')) {
                          setBoxes([]);
                          setSelectedBoxId(null);
                        }
                      }}
                      className="text-[11px] text-[var(--error)] hover:underline cursor-pointer shrink-0"
                    >
                      全部清除
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  本科目題庫進度：
                  <span className="font-semibold text-[var(--success)]">✓ 已有圖 {imagedCount} 題</span>
                  {' ／ '}
                  <span className="font-semibold text-[var(--fg)]">尚缺圖 {missingCount} 題</span>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-[var(--muted)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={skipUnmatched}
                    onChange={(e) => setSkipUnmatched(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[var(--primary)]"
                  />
                  <span>AI 未配對到既有例題時預設「略過」（只補圖給現有題庫）</span>
                </label>
              </div>

              <div className="lg:flex-1 lg:overflow-y-auto p-3 space-y-2.5">
                {boxes.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center space-y-1.5">
                    <div className="text-xs font-semibold">目前沒有待匯入的題框</div>
                    <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                      可點「<strong>✂️ 手動拉框</strong>」直接在頁面上自己框題（最快！），或點「<strong>✨ AI 偵測本頁</strong>」。
                    </p>
                  </div>
                ) : (
                  boxes.map((box) => {
                    const isSel = box.id === selectedBoxId;
                    const matchedEx = matchPool.find((e) => e.id === box.targetExampleId);
                    return (
                      <div
                        key={box.id}
                        onClick={() => {
                          setPageNum(box.pageNum);
                          setSelectedBoxId(box.id);
                        }}
                        className={`p-2.5 rounded-xl border space-y-2 cursor-pointer transition ${
                          isSel
                            ? 'bg-[var(--surface)] border-[var(--primary)]'
                            : 'bg-[var(--bg)] border-[var(--border-subtle)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] shrink-0">
                              p.{box.pageNum}
                            </span>
                            <input
                              type="text"
                              value={box.label}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                setBoxes((prev) =>
                                  prev.map((b) =>
                                    b.id === box.id ? { ...b, label: e.target.value } : b
                                  )
                                )
                              }
                              className="w-full min-w-0 px-1.5 py-0.5 rounded bg-transparent hover:bg-[var(--card)] focus:bg-[var(--card)] border border-transparent focus:border-[var(--border)] text-xs font-bold"
                            />
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setBoxes((prev) => prev.filter((b) => b.id !== box.id));
                              if (selectedBoxId === box.id) setSelectedBoxId(null);
                            }}
                            className="p-1 rounded text-[var(--muted)] hover:text-[var(--error)] cursor-pointer shrink-0"
                            title="刪除此框"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-between mb-0.5">
                            <label className="text-[10px] text-[var(--muted)]">
                              配對至盲測題庫：
                            </label>
                            {matchedEx?.questionImage && (
                              <span className="text-[10px] font-semibold text-[var(--warning)]">
                                已有舊圖（匯入將覆蓋）
                              </span>
                            )}
                          </div>
                          <select
                            value={box.targetExampleId}
                            onChange={(e) =>
                              setBoxes((prev) =>
                                prev.map((b) =>
                                  b.id === box.id ? { ...b, targetExampleId: e.target.value } : b
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--fg)]"
                          >
                            <option value="__new__">＋ 建立為新盲測題（{getSubjectById(subjectId).short}）</option>
                            <option value="">（略過，不匯入）</option>
                            {orderedMatchPool.map((ex) => (
                              <option key={ex.id} value={ex.id}>
                                {ex.questionImage ? '✓[已有圖] ' : '○[缺圖] '}
                                {ex.exampleLabel} ({ex.pageRef})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer Import CTA */}
              <div className="p-3 border-t border-[var(--border)] bg-[var(--surface)] shrink-0">
                <button
                  disabled={readyCount === 0 || importing || aiBusy}
                  onClick={handleConfirmImport}
                  className="tap-scale w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  {importing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> 正在裁切並壓縮題圖...
                    </>
                  ) : (
                    <>
                      {readyCount > 0 ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      一鍵匯入全部題圖（{readyCount} 題）
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
