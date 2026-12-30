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
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  X
} from 'lucide-react';
import {
  detectExampleSubSubject,
  getSubjectById,
  resolveDisplayChapter,
  SUBJECTS
} from '../data/subjects';
import {
  AI_PROVIDER_META,
  autoMatchExampleId,
  detectQuestionsBatch,
  VisionPageInput
} from '../lib/geminiVision';
import { encodeCanvasCompact, stitchImagesVertically } from '../lib/imageStitch';
import { AiVisionProvider, BlindExample, SubjectId, UserSettings } from '../types';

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
  /** When target example already has an image: 'append' stitches below, 'replace' overwrites */
  mergeMode?: 'append' | 'replace';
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
  settings: UserSettings;
  onSaveAiConfig: (patch: {
    aiVisionProvider?: AiVisionProvider;
    geminiApiKey?: string;
    groqApiKey?: string;
    openrouterApiKey?: string;
  }) => void;
  onBatchImport: (attachments: BatchImageAttachment[], newExamples: BlindExample[]) => void;
  onClose: () => void;
}

export const PdfCropperModal: React.FC<PdfCropperModalProps> = ({
  open,
  examples,
  defaultSubjectId,
  settings,
  onSaveAiConfig,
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
  // Explicit manual target picker so manual boxes NEVER randomly guess a wrong chapter!
  const [manualTargetId, setManualTargetId] = useState<string>('');

  // Multi-provider AI state
  const [provider, setProvider] = useState<AiVisionProvider>(
    settings.aiVisionProvider || 'gemini'
  );
  const [geminiDraft, setGeminiDraft] = useState<string>(settings.geminiApiKey || '');
  const [groqDraft, setGroqDraft] = useState<string>(settings.groqApiKey || '');
  const [openrouterDraft, setOpenrouterDraft] = useState<string>(settings.openrouterApiKey || '');
  const [showKeyInput, setShowKeyInput] = useState<boolean>(false);

  // AI scanning state
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [aiStatus, setAiStatus] = useState<string>('');
  const [aiError, setAiError] = useState<string>('');
  const [rangeStart, setRangeStart] = useState<number>(1);
  const [rangeEnd, setRangeEnd] = useState<number>(12);
  const [pageInput, setPageInput] = useState<string>('1');
  const [rangeStartInput, setRangeStartInput] = useState<string>('1');
  const [rangeEndInput, setRangeEndInput] = useState<string>('12');
  const [skipUnmatched, setSkipUnmatched] = useState<boolean>(true);
  const [skipAlreadyImaged, setSkipAlreadyImaged] = useState<boolean>(true);
  const [autoSaveOnBatch, setAutoSaveOnBatch] = useState<boolean>(true);
  const [minimized, setMinimized] = useState<boolean>(false);

  useEffect(() => {
    setPageInput(String(pageNum));
  }, [pageNum]);

  useEffect(() => {
    setRangeStartInput(String(rangeStart));
  }, [rangeStart]);

  useEffect(() => {
    setRangeEndInput(String(rangeEnd));
  }, [rangeEnd]);
  const abortBatchRef = useRef<boolean>(false);
  const batchAbortControllerRef = useRef<AbortController | null>(null);

  const readPdfLastPage = (fileName: string, totalPages: number): number | null => {
    try {
      const raw = localStorage.getItem('civil_pass_pdf_progress_v1');
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<string, number>;
      const val = map[`${fileName}::${totalPages}`];
      return typeof val === 'number' && val >= 1 && val < totalPages ? val : null;
    } catch {
      return null;
    }
  };

  const savePdfLastPage = (fileName: string, totalPages: number, lastPage: number) => {
    if (!fileName || totalPages <= 0) return;
    try {
      const raw = localStorage.getItem('civil_pass_pdf_progress_v1');
      const map: Record<string, number> = raw ? JSON.parse(raw) : {};
      map[`${fileName}::${totalPages}`] = lastPage;
      localStorage.setItem('civil_pass_pdf_progress_v1', JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
  };

  // Import state
  const [importing, setImporting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const releaseCanvas = (c: HTMLCanvasElement) => {
    c.width = 0;
    c.height = 0;
  };

  useEffect(() => {
    setProvider(settings.aiVisionProvider || 'gemini');
    setGeminiDraft(settings.geminiApiKey || '');
    setGroqDraft(settings.groqApiKey || '');
    setOpenrouterDraft(settings.openrouterApiKey || '');
  }, [
    settings.aiVisionProvider,
    settings.geminiApiKey,
    settings.groqApiKey,
    settings.openrouterApiKey
  ]);

  const [scopeFilter, setScopeFilter] = useState<string>('all');

  useEffect(() => {
    setSubjectId(defaultSubjectId);
    setScopeFilter('all');
  }, [defaultSubjectId]);

  const subjectExamples = examples.filter((e) => e.subjectId === subjectId);
  const availableSubTags = Array.from(
    new Set(subjectExamples.map((e) => detectExampleSubSubject(e)).filter(Boolean) as string[])
  );
  const availableChapters = Array.from(
    new Set(subjectExamples.map((e) => resolveDisplayChapter(e)).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true }));
  const scopedSubjectExamples = subjectExamples.filter((e) => {
    if (scopeFilter.startsWith('sub:')) {
      return detectExampleSubSubject(e) === scopeFilter.slice(4);
    }
    if (scopeFilter !== 'all') {
      return resolveDisplayChapter(e) === scopeFilter;
    }
    return true;
  });
  const matchPool =
    scopedSubjectExamples.length > 0
      ? scopedSubjectExamples
      : subjectExamples.length > 0
        ? subjectExamples
        : examples;
  const imagedCount = matchPool.filter((e) => Boolean(e.questionImage)).length;
  const missingCount = matchPool.length - imagedCount;
  const orderedMatchPool = [
    ...matchPool.filter((e) => !e.questionImage),
    ...matchPool.filter((e) => Boolean(e.questionImage))
  ];

  const activeApiKey =
    provider === 'groq'
      ? groqDraft.trim()
      : provider === 'openrouter'
        ? openrouterDraft.trim()
        : geminiDraft.trim();

  const renderPageToCanvas = useCallback(
    async (doc: pdfjsLib.PDFDocumentProxy, targetPage: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      setRenderingPage(true);
      let page: pdfjsLib.PDFPageProxy | null = null;
      try {
        page = await doc.getPage(targetPage);
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
        const viewport = page.getViewport({ scale: isMobile ? 1.35 : 1.65 });
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        }
      } catch (err) {
        setAiError(`頁面顯示失敗：${err instanceof Error ? err.message : '未知錯誤'}`);
      } finally {
        try {
          page?.cleanup();
        } catch {
          // ignore
        }
        setRenderingPage(false);
      }
    },
    []
  );

  // Skip preview canvas rendering while batch AI scan is running to save iOS Safari GPU RAM!
  useEffect(() => {
    if (!open || !pdfDoc || aiBusy) return;
    renderPageToCanvas(pdfDoc, pageNum);
  }, [open, pdfDoc, pageNum, aiBusy, renderPageToCanvas]);

  if (!open) return null;

  const handleLoadPdf = async (file: File) => {
    setLoadingPdf(true);
    setAiError('');
    setAiStatus('');
    try {
      if (pdfDoc) {
        try {
          await pdfDoc.cleanup();
        } catch {
          // ignore
        }
      }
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

      // Smart start-page detection:
      // 1) Resume from saved last-scanned page for this exact PDF file
      // 2) Otherwise if some questions in current scope already have images, estimate start page with safe -2 buffer
      const savedLast = readPdfLastPage(file.name, doc.numPages);
      let smartStart = 1;
      let startHint = '';
      if (savedLast && savedLast < doc.numPages) {
        smartStart = savedLast + 1;
        startHint = `📌 已自動續接上次進度：從第 ${smartStart} 頁開始（上次掃至第 ${savedLast} 頁）`;
      } else if (imagedCount > 0 && missingCount > 0 && matchPool.length > 0) {
        const est = Math.max(
          1,
          Math.min(doc.numPages, Math.floor((imagedCount / matchPool.length) * doc.numPages) - 2)
        );
        if (est > 1) {
          smartStart = est;
          startHint = `🎯 偵測本範圍已有 ${imagedCount}/${matchPool.length} 題有圖，自動建議從第 ${smartStart} 頁起掃（可自行微調）`;
        }
      }

      setPageNum(smartStart);
      setRangeStart(smartStart);
      setRangeEnd(doc.numPages);
      if (startHint) setAiStatus(startHint);
      setBoxes([]);
      setSelectedBoxId(null);
    } catch (err) {
      setAiError(`無法讀取 PDF：${err instanceof Error ? err.message : '檔案格式異常'}`);
    } finally {
      setLoadingPdf(false);
    }
  };

  /**
   * Produces a lightweight 700px-wide JPEG (~35KB) for fast AI bounding-box detection
   * and immediately frees both canvas GPU RAM and pdf.js page buffers to prevent iOS Safari OOM crashes.
   */
  const renderPageForAi = async (
    doc: pdfjsLib.PDFDocumentProxy,
    pNum: number
  ): Promise<VisionPageInput> => {
    let page: pdfjsLib.PDFPageProxy | null = null;
    const off = document.createElement('canvas');
    try {
      page = await doc.getPage(pNum);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(1.05, 700 / Math.max(1, baseVp.width));
      const viewport = page.getViewport({ scale });
      off.width = Math.round(viewport.width);
      off.height = Math.round(viewport.height);
      const ctx = off.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, off.width, off.height);
      await page.render({ canvasContext: ctx, viewport, canvas: off }).promise;
      return {
        pageNum: pNum,
        dataUrl: off.toDataURL('image/jpeg', 0.54)
      };
    } finally {
      releaseCanvas(off);
      try {
        page?.cleanup();
      } catch {
        // ignore
      }
    }
  };

  /**
   * Memory-safe single-page streaming cropper:
   * Renders ONLY ONE PDF page at a time, crops all boxes on that page to JPEG strings,
   * and IMMEDIATELY releases GPU canvas + pdf.js page memory before moving to the next page!
   * Peak GPU RAM stays ~10 MB even when importing 50+ pages on iPhone Safari.
   */
  const cropBoxesSafely = async (
    doc: pdfjsLib.PDFDocumentProxy,
    targetBoxes: CropBox[]
  ): Promise<{ attachments: BatchImageAttachment[]; newExamples: BlindExample[] }> => {
    // Group boxes by pageNum so each PDF page is rendered & disposed exactly once
    const boxesByPage = new Map<number, CropBox[]>();
    targetBoxes.forEach((b) => {
      const list = boxesByPage.get(b.pageNum) || [];
      list.push(b);
      boxesByPage.set(b.pageNum, list);
    });

    const boxDataUrlMap = new Map<string, string>();
    const sortedPages = Array.from(boxesByPage.keys()).sort((a, b) => a - b);

    for (const pNum of sortedPages) {
      const pageBoxList = boxesByPage.get(pNum) || [];
      let page: pdfjsLib.PDFPageProxy | null = null;
      const pageCanvas = document.createElement('canvas');
      try {
        page = await doc.getPage(pNum);
        const baseVp = page.getViewport({ scale: 1 });
        // Target ~1150px wide (~scale 1.5-1.7) for sharp text without blowing iOS GPU memory
        const scale = Math.min(1.75, Math.max(1.3, 1150 / Math.max(1, baseVp.width)));
        const viewport = page.getViewport({ scale });
        pageCanvas.width = Math.round(viewport.width);
        pageCanvas.height = Math.round(viewport.height);
        const ctx = pageCanvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas: pageCanvas }).promise;

        // Helper: counts real dark-ink pixels (luminance < 160, ignoring light-gray watermarks like 九華)
        const countDarkPixelsInRow = (
          imgData: Uint8ClampedArray,
          rowWidth: number,
          rowIdx: number
        ): number => {
          const offset = rowIdx * rowWidth * 4;
          let dark = 0;
          for (let x = 0; x < rowWidth; x += 2) {
            const i = offset + x * 4;
            const lum = imgData[i] * 0.299 + imgData[i + 1] * 0.587 + imgData[i + 2] * 0.114;
            if (lum < 160) dark++;
          }
          return dark;
        };

        for (const box of pageBoxList) {
          const sx = Math.round((box.xmin / 1000) * pageCanvas.width);
          const sy = Math.round((box.ymin / 1000) * pageCanvas.height);
          const sw = Math.max(20, Math.round(((box.xmax - box.xmin) / 1000) * pageCanvas.width));
          let sh = Math.max(20, Math.round(((box.ymax - box.ymin) / 1000) * pageCanvas.height));

          // Pixel-level Diagram Guard: if bottom edge slices through dark ink (e.g. a T-beam / shear diagram),
          // scan downward until a clean whitespace gap (14 consecutive blank rows) so diagrams are never cut in half!
          if (box.source === 'ai') {
            const nextBoxTopPx = pageBoxList
              .filter((other) => other.id !== box.id && other.ymin > box.ymin)
              .reduce(
                (minY, other) => Math.min(minY, Math.round((other.ymin / 1000) * pageCanvas.height) - 8),
                pageCanvas.height - 6
              );
            const curBottom = Math.min(pageCanvas.height - 1, sy + sh);
            const maxScanBottom = Math.min(
              nextBoxTopPx,
              Math.min(pageCanvas.height - 4, curBottom + Math.round(pageCanvas.height * 0.24))
            );
            const scanStart = Math.max(sy, curBottom - 4);
            const scanH = maxScanBottom - scanStart;
            // If a solid horizontal frame border exists in the bottom 40px of the box (e.g. 九華 framed question box),
            // do NOT extend downward past it into 【解】!
            let hasFrameBorderAbove = false;
            const checkH = Math.min(40, curBottom - sy);
            if (checkH > 8) {
              try {
                const aboveStrip = ctx.getImageData(sx, curBottom - checkH, sw, checkH);
                for (let r = 0; r < checkH; r++) {
                  // countDarkPixelsInRow steps by 2px, so sw * 0.28 ≈ 56% solid horizontal black line
                  if (countDarkPixelsInRow(aboveStrip.data, sw, r) > sw * 0.28) {
                    hasFrameBorderAbove = true;
                    break;
                  }
                }
              } catch {
                // ignore
              }
            }
            if (!hasFrameBorderAbove && scanH > 16) {
              try {
                const strip = ctx.getImageData(sx, scanStart, sw, scanH);
                const borderHitsInk =
                  countDarkPixelsInRow(strip.data, sw, 0) >= 3 ||
                  countDarkPixelsInRow(strip.data, sw, 2) >= 3 ||
                  countDarkPixelsInRow(strip.data, sw, 4) >= 3;
                if (borderHitsInk) {
                  let cleanRun = 0;
                  let bestEndRow = scanH - 1;
                  for (let r = 4; r < scanH; r++) {
                    if (countDarkPixelsInRow(strip.data, sw, r) < 2) {
                      cleanRun++;
                      if (cleanRun >= 14) {
                        bestEndRow = r - 6; // keep subtle bottom margin
                        break;
                      }
                    } else {
                      cleanRun = 0;
                    }
                  }
                  const extendedBottom = scanStart + bestEndRow;
                  if (extendedBottom > curBottom) {
                    sh = extendedBottom - sy;
                  }
                }
              } catch {
                // ignore getImageData errors
              }
            }
          }

          const maxW = 860;
          const outScale = sw > maxW ? maxW / sw : 1;
          const out = document.createElement('canvas');
          try {
            out.width = Math.round(sw * outScale);
            out.height = Math.round(sh * outScale);
            const octx = out.getContext('2d')!;
            octx.fillStyle = '#ffffff';
            octx.fillRect(0, 0, out.width, out.height);
            octx.drawImage(pageCanvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
            boxDataUrlMap.set(box.id, encodeCanvasCompact(out, 0.7));
          } finally {
            releaseCanvas(out);
          }
        }
      } finally {
        releaseCanvas(pageCanvas);
        try {
          page?.cleanup();
        } catch {
          // ignore
        }
      }
    }

    // Group boxes by targetExampleId so multi-page crops for the SAME question auto-stitch!
    const groupedByTarget = new Map<string, CropBox[]>();
    const newBoxes: CropBox[] = [];
    targetBoxes.forEach((b) => {
      if (b.targetExampleId === '__new__') {
        newBoxes.push(b);
      } else if (b.targetExampleId) {
        const list = groupedByTarget.get(b.targetExampleId) || [];
        list.push(b);
        groupedByTarget.set(b.targetExampleId, list);
      }
    });

    const attachments: BatchImageAttachment[] = [];
    for (const [exampleId, group] of groupedByTarget.entries()) {
      const sorted = [...group].sort((a, b) =>
        a.pageNum !== b.pageNum ? a.pageNum - b.pageNum : a.ymin - b.ymin
      );
      const crops = sorted.map((b) => boxDataUrlMap.get(b.id) || '').filter(Boolean);
      if (crops.length === 0) continue;

      const existingEx = examples.find((e) => e.id === exampleId);
      const shouldAppendToOld =
        Boolean(existingEx?.questionImage) && sorted.some((b) => b.mergeMode === 'append');

      const toStitch = shouldAppendToOld ? [existingEx!.questionImage!, ...crops] : crops;
      const finalImg =
        toStitch.length > 1 ? await stitchImagesVertically(toStitch, 960) : toStitch[0];
      attachments.push({ exampleId, imageData: finalImg });
    }

    const now = new Date().toISOString();
    const baseChapter = pdfName.replace(/\.pdf$/i, '') || 'PDF 講義切題';
    const newExamples: BlindExample[] = newBoxes
      .map((box, idx): BlindExample | null => {
        const img = boxDataUrlMap.get(box.id);
        if (!img) return null;
        return {
          id: `pdf_ex_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          subjectId,
          chapter: baseChapter,
          typeTitle: `${getSubjectById(subjectId).short}・PDF 切題`,
          typeIndex: idx + 1,
          totalTypes: newBoxes.length,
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
          questionImage: img,
          updatedAt: now
        };
      })
      .filter((x): x is BlindExample => x !== null);

    return { attachments, newExamples };
  };

  /**
   * 0ms, 0-quota local check: if the PDF contains embedded OCR text inside the user's manual box,
   * extract the question label (e.g. "例題2-14") automatically!
   */
  const tryMatchManualBoxFromPdfText = async (
    pNum: number,
    ymin: number,
    xmin: number,
    ymax: number,
    xmax: number
  ): Promise<{ matchedId: string; label: string } | null> => {
    if (!pdfDoc) return null;
    try {
      const page = await pdfDoc.getPage(pNum);
      const vp = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      if (!textContent.items || textContent.items.length === 0) return null;

      const snippets: string[] = [];
      for (const rawItem of textContent.items) {
        if (!('str' in rawItem) || !rawItem.str.trim()) continue;
        const tx = rawItem.transform;
        const xNorm = (tx[4] / vp.width) * 1000;
        const yNorm = ((vp.height - tx[5]) / vp.height) * 1000;
        if (xNorm >= xmin - 30 && xNorm <= xmax + 30 && yNorm >= ymin - 30 && yNorm <= ymax + 30) {
          snippets.push(rawItem.str);
        }
      }
      const joined = snippets.join(' ');
      if (!joined) return null;
      const m = joined.match(/(?:例題|範例|習題|考題)\s*\d+(?:\s*[-–.]\s*\d+)?/);
      if (!m) return null;
      const label = m[0].replace(/\s+/g, '');
      const matchedId = autoMatchExampleId(label, matchPool);
      if (matchedId) {
        return { matchedId, label };
      }
    } catch {
      // Pure scanned PDF without text layer — safely ignore
    }
    return null;
  };

  const sleepAbortable = (ms: number, signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error('USER_ABORTED'));
        return;
      }
      const timer = window.setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        window.clearTimeout(timer);
        reject(new Error('USER_ABORTED'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });

  const handleStopAiScan = () => {
    abortBatchRef.current = true;
    batchAbortControllerRef.current?.abort();
  };

  const scanPagesChunk = async (
    pageNums: number[],
    activeKey: string,
    autoSaveMatched = false,
    signal?: AbortSignal,
    filledIdsSet?: Set<string>
  ): Promise<{
    found: number;
    matched: number;
    autoSaved: number;
    skippedImaged: number;
    newlyFilledIds: string[];
    modelUsed: string;
  }> => {
    if (!pdfDoc || pageNums.length === 0) {
      return {
        found: 0,
        matched: 0,
        autoSaved: 0,
        skippedImaged: 0,
        newlyFilledIds: [],
        modelUsed: ''
      };
    }
    // Render SEQUENTIALLY (1 page at a time, NOT Promise.all) to keep iOS Safari GPU RAM tiny!
    const pageInputs: VisionPageInput[] = [];
    for (const p of pageNums) {
      if (signal?.aborted) throw new Error('USER_ABORTED');
      pageInputs.push(await renderPageForAi(pdfDoc, p));
    }
    if (signal?.aborted) throw new Error('USER_ABORTED');

    const alreadyImagedIds =
      filledIdsSet || new Set(matchPool.filter((e) => Boolean(e.questionImage)).map((e) => e.id));
    const activeTargetPool = skipAlreadyImaged
      ? matchPool.filter((e) => !alreadyImagedIds.has(e.id))
      : matchPool;
    const candidateLabels = (activeTargetPool.length > 0 ? activeTargetPool : matchPool).map(
      (e) => e.exampleLabel
    );

    let result;
    try {
      result = await detectQuestionsBatch(
        { provider, apiKey: activeKey },
        pageInputs,
        candidateLabels,
        signal
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'RATE_LIMIT') {
        setAiStatus(`觸發免費額度節流，自動等待 5 秒後重試（可按停止立刻取消）...`);
        await sleepAbortable(5000, signal);
        result = await detectQuestionsBatch(
          { provider, apiKey: activeKey },
          pageInputs,
          candidateLabels,
          signal
        );
      } else {
        throw err;
      }
    }

    if (signal?.aborted) throw new Error('USER_ABORTED');

    const pageSet = new Set(pageNums);
    let matchedCount = 0;
    let skippedImaged = 0;
    const newBoxes: CropBox[] = [];
    result.boxes
      .filter((d) => pageSet.has(d.pageNum))
      .forEach((d, idx) => {
        const matchedId = autoMatchExampleId(d.label, matchPool);
        if (matchedId && skipAlreadyImaged && alreadyImagedIds.has(matchedId)) {
          skippedImaged += 1;
          return;
        }
        if (matchedId) matchedCount += 1;
        const fallbackTarget = skipUnmatched && matchPool.length > 0 ? '' : '__new__';
        newBoxes.push({
          id: `ai_${d.pageNum}_${Date.now()}_${idx}`,
          pageNum: d.pageNum,
          label: d.label || `第 ${d.pageNum} 頁題目 ${idx + 1}`,
          ymin: d.box_2d[0],
          xmin: d.box_2d[1],
          ymax: d.box_2d[2],
          xmax: d.box_2d[3],
          targetExampleId: matchedId || fallbackTarget,
          mergeMode: 'replace',
          source: 'ai'
        });
      });

    let autoSaved = 0;
    const newlyFilledIds: string[] = [];
    let remainingBoxes = newBoxes;
    if (autoSaveMatched) {
      const toSaveNow = newBoxes.filter(
        (b) => b.targetExampleId && b.targetExampleId !== '' && b.targetExampleId !== '__new__'
      );
      if (toSaveNow.length > 0) {
        const { attachments } = await cropBoxesSafely(pdfDoc, toSaveNow);
        if (attachments.length > 0) {
          onBatchImport(attachments, []);
          autoSaved = attachments.length;
          attachments.forEach((att) => newlyFilledIds.push(att.exampleId));
        }
        const savedBoxIds = new Set(toSaveNow.map((b) => b.id));
        remainingBoxes = newBoxes.filter((b) => !savedBoxIds.has(b.id));
      }
    }

    if (remainingBoxes.length > 0 || !autoSaveMatched) {
      setBoxes((prev) => [
        ...prev.filter((b) => !(pageSet.has(b.pageNum) && b.source === 'ai')),
        ...remainingBoxes
      ]);
    }
    return {
      found: newBoxes.length,
      matched: matchedCount,
      autoSaved,
      skippedImaged,
      newlyFilledIds,
      modelUsed: result.modelUsed
    };
  };

  const ensureProviderSaved = () => {
    onSaveAiConfig({
      aiVisionProvider: provider,
      geminiApiKey: geminiDraft.trim(),
      groqApiKey: groqDraft.trim(),
      openrouterApiKey: openrouterDraft.trim()
    });
  };

  const handleAiScanCurrentPage = async () => {
    if (!activeApiKey) {
      setShowKeyInput(true);
      setAiError(`請先貼上免費的 ${AI_PROVIDER_META[provider].short} API Key 才能啟動 AI 自動切題。`);
      return;
    }
    ensureProviderSaved();
    const controller = new AbortController();
    batchAbortControllerRef.current = controller;
    abortBatchRef.current = false;
    setAiBusy(true);
    setAiError('');
    setAiStatus(`✨ 正在用 ${AI_PROVIDER_META[provider].short} 極速辨識第 ${pageNum} 頁...`);
    try {
      const { found, matched, skippedImaged, modelUsed } = await scanPagesChunk(
        [pageNum],
        activeApiKey,
        false,
        controller.signal
      );
      const skipNote = skippedImaged > 0 ? `（自動略過 ${skippedImaged} 題已有圖）` : '';
      setAiStatus(
        found > 0
          ? `✓ 第 ${pageNum} 頁辨識完成（${modelUsed}），偵測 ${found} 題、配對 ${matched} 題${skipNote}！`
          : `第 ${pageNum} 頁沒有新的缺圖題目（${modelUsed}）${skipNote}，可切「手動拉框」自行框選。`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI 辨識失敗';
      if (msg === 'USER_ABORTED') {
        setAiStatus('已立即停止本頁辨識。');
      } else {
        setAiError(
          msg === 'RATE_LIMIT'
            ? `${AI_PROVIDER_META[provider].short} 免費額度已達上限！建議點上方「AI 引擎設定」改切 Groq（免費 1,000 次/天）或改用「手動拉框」。`
            : msg
        );
        setAiStatus('');
      }
    } finally {
      batchAbortControllerRef.current = null;
      setAiBusy(false);
    }
  };

  const handleAiBatchScan = async () => {
    if (!pdfDoc) return;
    if (!activeApiKey) {
      setShowKeyInput(true);
      setAiError(`請先貼上免費的 ${AI_PROVIDER_META[provider].short} API Key 才能啟動 AI 批次切題。`);
      return;
    }
    if (skipAlreadyImaged && missingCount === 0 && matchPool.length > 0) {
      setAiStatus('🎉 本範圍內所有題目都已經有題圖了，無須重複掃描！（若要重覆蓋請取消勾選「自動跳過已有圖」）');
      return;
    }
    ensureProviderSaved();

    const start = Math.max(1, Math.min(numPages, rangeStart));
    const end = Math.max(start, Math.min(numPages, rangeEnd));
    const chunkSize = AI_PROVIDER_META[provider].batchSize;

    const controller = new AbortController();
    batchAbortControllerRef.current = controller;
    abortBatchRef.current = false;
    setAiBusy(true);
    setAiError('');
    let totalFound = 0;
    let totalMatched = 0;
    let totalAutoSaved = 0;
    let totalSkippedImaged = 0;
    let lastCompletedPage = start;
    let stoppedEarlyAllFilled = false;
    const filledIdsSet = new Set(
      matchPool.filter((e) => Boolean(e.questionImage)).map((e) => e.id)
    );

    try {
      for (let p = start; p <= end; p += chunkSize) {
        if (abortBatchRef.current || controller.signal.aborted) {
          break;
        }
        const chunk: number[] = [];
        for (let k = p; k < p + chunkSize && k <= end; k++) chunk.push(k);
        const chunkLast = chunk[chunk.length - 1];
        const remainingMissing = matchPool.filter((e) => !filledIdsSet.has(e.id)).length;
        setAiStatus(
          chunk.length > 1
            ? `⚡ ${AI_PROVIDER_META[provider].short} 極速打包掃描第 ${chunk[0]}～${chunkLast} / ${end} 頁（已存 ${totalAutoSaved} 題${totalSkippedImaged > 0 ? ` · 略過已有圖 ${totalSkippedImaged}` : ''} · 尚缺 ${remainingMissing}）...`
            : `⚡ ${AI_PROVIDER_META[provider].short} 掃描第 ${chunk[0]} / ${end} 頁（已存 ${totalAutoSaved} 題 · 尚缺 ${remainingMissing}）...`
        );
        const res = await scanPagesChunk(
          chunk,
          activeApiKey,
          autoSaveOnBatch,
          controller.signal,
          filledIdsSet
        );
        totalFound += res.found;
        totalMatched += res.matched;
        totalAutoSaved += res.autoSaved;
        totalSkippedImaged += res.skippedImaged;
        res.newlyFilledIds.forEach((id) => filledIdsSet.add(id));
        lastCompletedPage = chunkLast;
        savePdfLastPage(pdfName, numPages, chunkLast);
        if (chunkLast < end) {
          setRangeStart(chunkLast + 1);
        }

        if (
          skipAlreadyImaged &&
          autoSaveOnBatch &&
          matchPool.length > 0 &&
          matchPool.every((e) => filledIdsSet.has(e.id))
        ) {
          stoppedEarlyAllFilled = true;
          break;
        }

        if (p + chunkSize <= end && !abortBatchRef.current) {
          await sleepAbortable(80, controller.signal);
        }
      }
      const skipText = totalSkippedImaged > 0 ? `（自動略過 ${totalSkippedImaged} 題已有圖）` : '';
      if (stoppedEarlyAllFilled) {
        setAiStatus(
          `🎉 本範圍缺圖已於第 ${lastCompletedPage} 頁全部補齊，自動提前結束！本次新存入 ${totalAutoSaved} 題${skipText}。`
        );
      } else if (abortBatchRef.current || controller.signal.aborted) {
        setAiStatus(
          autoSaveOnBatch
            ? `已立即停止（已掃至第 ${lastCompletedPage} 頁）：共自動存入 ${totalAutoSaved} 題${skipText}！下次打開這份 PDF 會自動從第 ${Math.min(numPages, lastCompletedPage + 1)} 頁續掃。`
            : `已立即停止批次掃描，共偵測 ${totalFound} 題（已配對 ${totalMatched} 題）${skipText}。`
        );
      } else {
        setAiStatus(
          autoSaveOnBatch
            ? `🎉 第 ${start}～${end} 頁掃描完成！本次新存入 ${totalAutoSaved} 題${skipText}，並已同步雲端！`
            : `🎉 第 ${start}～${end} 頁掃描完成！共偵測 ${totalFound} 題，配對 ${totalMatched} 題${skipText}。`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '批次辨識中斷';
      if (msg === 'USER_ABORTED') {
        setAiStatus(
          autoSaveOnBatch
            ? `已立即停止（已掃至第 ${lastCompletedPage} 頁）：前面已自動存入 ${totalAutoSaved} 題皆已保留！`
            : `已立即停止批次掃描，共偵測 ${totalFound} 題（已配對 ${totalMatched} 題）。`
        );
      } else {
        const savedNote =
          totalAutoSaved > 0 ? `（前面已自動存檔 ${totalAutoSaved} 題，不會遺失！）` : '';
        setAiError(
          msg === 'RATE_LIMIT'
            ? `${AI_PROVIDER_META[provider].short} 免費額度已達上限${savedNote} 建議切 Groq 或稍後從第 ${Math.min(numPages, lastCompletedPage + 1)} 頁續掃。`
            : `${msg}${savedNote}`
        );
      }
    } finally {
      batchAbortControllerRef.current = null;
      setPageNum(lastCompletedPage);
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

  const handleOverlayPointerUp = async () => {
    if (!drag) return;
    const finishedDrag = drag;
    setDrag(null);

    if (finishedDrag.kind !== 'draw') return;
    const xmin = Math.min(finishedDrag.startX, finishedDrag.curX);
    const xmax = Math.max(finishedDrag.startX, finishedDrag.curX);
    const ymin = Math.min(finishedDrag.startY, finishedDrag.curY);
    const ymax = Math.max(finishedDrag.startY, finishedDrag.curY);
    if (xmax - xmin < 35 || ymax - ymin < 25) return;

    const countOnPage = boxes.filter((b) => b.pageNum === pageNum).length;

    // 1. Check if user explicitly selected a target question in the manual quick-picker
    let chosenTargetId = manualTargetId;
    let chosenLabel = `第 ${pageNum} 頁・手動框 ${countOnPage + 1}`;
    let chosenMerge: 'append' | 'replace' = 'replace';

    if (chosenTargetId && chosenTargetId !== '__new__') {
      const pickedEx = matchPool.find((e) => e.id === chosenTargetId);
      if (pickedEx) {
        chosenLabel = pickedEx.exampleLabel.replace(/[【】]/g, '');
        if (pickedEx.questionImage) chosenMerge = 'append';
        // Auto-advance the manual picker to the very next example in order!
        const idx = matchPool.findIndex((e) => e.id === chosenTargetId);
        const nextEx = idx >= 0 ? matchPool[idx + 1] : undefined;
        setManualTargetId(nextEx ? nextEx.id : '');
      }
    } else if (!chosenTargetId) {
      // 2. Try 0ms local PDF text-layer match (if PDF has OCR text) — never guess an unrelated chapter!
      const textMatched = await tryMatchManualBoxFromPdfText(pageNum, ymin, xmin, ymax, xmax);
      if (textMatched) {
        chosenTargetId = textMatched.matchedId;
        chosenLabel = textMatched.label;
        const pickedEx = matchPool.find((e) => e.id === chosenTargetId);
        if (pickedEx?.questionImage) chosenMerge = 'append';
      } else {
        chosenTargetId = ''; // Leave clearly unassigned so user picks in dropdown without mislabeling
      }
    }

    const newBox: CropBox = {
      id: `man_${pageNum}_${Date.now()}`,
      pageNum,
      label: chosenLabel,
      ymin,
      xmin,
      ymax,
      xmax,
      targetExampleId: chosenTargetId,
      mergeMode: chosenMerge,
      source: 'manual'
    };
    setBoxes((prev) => [...prev, newBox]);
    setSelectedBoxId(newBox.id);
  };

  const handleConfirmImport = async () => {
    if (!pdfDoc) return;
    const validBoxes = boxes.filter((b) => b.targetExampleId && b.targetExampleId !== '');
    if (validBoxes.length === 0) return;

    setImporting(true);
    setAiError('');
    try {
      const { attachments, newExamples } = await cropBoxesSafely(pdfDoc, validBoxes);
      onBatchImport(attachments, newExamples);
      setBoxes([]);
      setSelectedBoxId(null);
      setAiStatus(
        `✓ 已成功匯入 ${attachments.length + newExamples.length} 題並清空清單！可繼續翻頁框選，或點右上角 ✕ 回去刷題。`
      );
    } catch (err) {
      setAiError(`匯入失敗：${err instanceof Error ? err.message : '未知錯誤'}`);
    } finally {
      setImporting(false);
    }
  };

  const pageBoxes = boxes.filter((b) => b.pageNum === pageNum);
  const readyCount = boxes.filter((b) => b.targetExampleId && b.targetExampleId !== '').length;

  if (minimized) {
    return (
      <div className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:right-auto z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--primary)] text-[var(--primary-fg)] shadow-xl border border-white/15 max-w-md">
        {aiBusy ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          <Check className="w-4 h-4 text-emerald-300 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold truncate">
            {aiBusy ? 'PDF AI 背景掃描中…' : 'PDF 切題視窗已縮小'}
          </div>
          {aiStatus && (
            <div className="text-[11px] opacity-85 truncate">{aiStatus}</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="tap-scale shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-bold cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" /> 展開
        </button>
        {aiBusy && (
          <button
            type="button"
            onClick={handleStopAiScan}
            className="tap-scale shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer"
            title="立即停止掃描"
          >
            <Square className="w-3 h-3 fill-current" /> 停
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4">
      <div className="w-full max-w-6xl h-[94vh] rounded-2xl bg-[var(--card)] border border-[var(--border)] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="px-4 py-3 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Scissors className="w-5 h-5 text-[var(--primary)] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                PDF 智慧切題（AI 極速批次 ＋ 手動拉框 ＋ 跨頁合併）
              </h3>
              <p className="text-[11px] text-[var(--muted)] truncate">
                講義 PDF 僅在瀏覽器本機處理，切完後只存題目截圖並自動同步雲端
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value as SubjectId);
                setScopeFilter('all');
                setManualTargetId('');
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)]"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  配對科目：{s.name}
                </option>
              ))}
            </select>

            {(availableSubTags.length > 1 || availableChapters.length > 1) && (
              <select
                value={scopeFilter}
                onChange={(e) => {
                  setScopeFilter(e.target.value);
                  setManualTargetId('');
                }}
                title="鎖定只配對 RC、鋼構或特定章節，防止 AI 切題混配到同題號的其他分科"
                className="px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--primary)]/50 text-xs font-semibold text-[var(--primary)] max-w-[200px]"
              >
                <option value="all">鎖定範圍：全部（{subjectExamples.length} 題）</option>
                {availableSubTags.map((tag) => (
                  <option key={`sub:${tag}`} value={`sub:${tag}`}>
                    僅配對：{tag}（
                    {subjectExamples.filter((x) => detectExampleSubSubject(x) === tag).length} 題）
                  </option>
                ))}
                {availableChapters.map((ch) => (
                  <option key={ch} value={ch}>
                    僅配對章節：{ch}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => setShowKeyInput((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                activeApiKey
                  ? 'bg-[var(--card)] border-[var(--border)] text-[var(--fg)]'
                  : 'bg-[var(--card)] border-[var(--warning)] text-[var(--warning)]'
              }`}
              title="切換 AI 引擎與 API Key"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {AI_PROVIDER_META[provider].short}
              {activeApiKey ? ' ✓' : ' 設定'}
            </button>

            {pdfDoc && (
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--fg)] cursor-pointer"
                title="縮小到背景繼續掃描，可先回去刷題"
              >
                <Minimize2 className="w-3.5 h-3.5" /> 縮小
              </button>
            )}

            <button
              onClick={() => {
                if (aiBusy) {
                  if (
                    window.confirm(
                      'AI 正在掃描中！按「確定」會停止並關閉視窗；若想讓它繼續跑，請按「取消」並點旁邊的「縮小」。'
                    )
                  ) {
                    handleStopAiScan();
                    setMinimized(false);
                    onClose();
                  }
                  return;
                }
                setMinimized(false);
                onClose();
              }}
              className="p-2 rounded-xl text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--card)] cursor-pointer"
              aria-label="關閉"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multi-Provider AI Engine & Key Panel */}
        {showKeyInput && (
          <div className="px-4 py-3 bg-[var(--bg)] border-b border-[var(--border)] space-y-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['gemini', 'groq', 'openrouter'] as AiVisionProvider[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    provider === p
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                      : 'bg-[var(--card)] text-[var(--fg)] border-[var(--border)]'
                  }`}
                >
                  {AI_PROVIDER_META[p].short}
                  {p === 'groq' ? '（推薦・1000次/天）' : p === 'gemini' ? '（4頁合1）' : ''}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--muted)]">{AI_PROVIDER_META[provider].quotaHint}</span>
              <a
                href={AI_PROVIDER_META[provider].keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline shrink-0"
              >
                免費取得 {AI_PROVIDER_META[provider].short} Key <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="password"
                value={
                  provider === 'groq'
                    ? groqDraft
                    : provider === 'openrouter'
                      ? openrouterDraft
                      : geminiDraft
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (provider === 'groq') setGroqDraft(v);
                  else if (provider === 'openrouter') setOpenrouterDraft(v);
                  else setGeminiDraft(v);
                }}
                placeholder={AI_PROVIDER_META[provider].keyPlaceholder}
                className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-mono"
              />
              <button
                onClick={() => {
                  ensureProviderSaved();
                  setShowKeyInput(false);
                  setAiError('');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold cursor-pointer"
              >
                儲存設定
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
              <div className="text-base font-bold">選擇講義掃描 PDF 開始切題</div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                支援 <strong>手動拉框依序貼題</strong>（最快、免額度）與 <strong>AI 極速批次偵測</strong>（Gemini 4頁合1／Groq 免費 1,000 次/天），還支援跨頁例題自動上下合併！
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
                      value={pageInput}
                      disabled={aiBusy}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '');
                        setPageInput(raw);
                        if (raw !== '') {
                          const n = parseInt(raw, 10);
                          if (!isNaN(n) && n >= 1 && n <= numPages) setPageNum(n);
                        }
                      }}
                      onBlur={() => {
                        const n = parseInt(pageInput, 10);
                        if (isNaN(n)) {
                          setPageInput(String(pageNum));
                        } else {
                          const clamped = Math.max(1, Math.min(numPages || 1, n));
                          setPageNum(clamped);
                          setPageInput(String(clamped));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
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
                    {AI_PROVIDER_META[provider].short} 偵測本頁
                  </button>

                  {!aiBusy ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs">
                      <span className="text-[var(--muted)]">頁</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rangeStartInput}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '');
                          setRangeStartInput(raw);
                          if (raw !== '') {
                            const n = parseInt(raw, 10);
                            if (!isNaN(n) && n >= 1 && n <= (numPages || 9999)) setRangeStart(n);
                          }
                        }}
                        onBlur={() => {
                          const n = parseInt(rangeStartInput, 10);
                          if (isNaN(n)) {
                            setRangeStartInput(String(rangeStart));
                          } else {
                            const clamped = Math.max(1, Math.min(numPages || 1, n));
                            setRangeStart(clamped);
                            setRangeStartInput(String(clamped));
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                        }}
                        className="w-10 text-center rounded bg-[var(--surface)] border border-[var(--border)] font-mono"
                      />
                      <span>～</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={rangeEndInput}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '');
                          setRangeEndInput(raw);
                          if (raw !== '') {
                            const n = parseInt(raw, 10);
                            if (!isNaN(n) && n >= 1 && n <= (numPages || 9999)) setRangeEnd(n);
                          }
                        }}
                        onBlur={() => {
                          const n = parseInt(rangeEndInput, 10);
                          if (isNaN(n)) {
                            setRangeEndInput(String(rangeEnd));
                          } else {
                            const clamped = Math.max(1, Math.min(numPages || 1, n));
                            setRangeEnd(clamped);
                            setRangeEndInput(String(clamped));
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                        }}
                        className="w-10 text-center rounded bg-[var(--surface)] border border-[var(--border)] font-mono"
                      />
                      <button
                        onClick={handleAiBatchScan}
                        className="ml-1 px-2 py-0.5 rounded-lg bg-[var(--surface)] border border-[var(--primary)] text-[var(--primary)] font-semibold hover:bg-[var(--primary)] hover:text-[var(--primary-fg)] transition cursor-pointer"
                      >
                        批次掃描
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleStopAiScan}
                        className="tap-scale inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--error)] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" /> 立即停止
                      </button>
                      <button
                        type="button"
                        onClick={() => setMinimized(true)}
                        className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--primary)] text-[var(--primary)] text-xs font-semibold cursor-pointer"
                      >
                        <Minimize2 className="w-3.5 h-3.5" /> 縮小背景掃
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Manual Draw vs Scroll Mode Toggle + Manual Target Quick-Picker */}
              <div className="px-3 py-2 bg-[var(--card)] border-b border-[var(--border)] space-y-2 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                      ? '✂️ 框完會自動跳下一題，點框上 ✕ 可秒刪'
                      : '👆 捲動模式不會誤畫框，點「手動拉框」即可自己框題'}
                  </span>
                </div>

                {drawMode && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      下一框配對至：
                    </span>
                    <select
                      value={manualTargetId}
                      onChange={(e) => setManualTargetId(e.target.value)}
                      className="flex-1 min-w-[180px] px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg)]"
                    >
                      <option value="">（畫完後再手動選題 — 不自動亂猜）</option>
                      <option value="__new__">＋ 直接建立為新盲測題</option>
                      {matchPool.map((ex) => {
                        const sub = detectExampleSubSubject(ex);
                        return (
                          <option key={ex.id} value={ex.id}>
                            {ex.questionImage ? '✓[已有圖] ' : '○[缺圖] '}
                            {sub ? `[${sub}] ` : ''}
                            {ex.exampleLabel} ({ex.pageRef}) · {resolveDisplayChapter(ex)}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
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
                    待匯入框 ({boxes.length} 框，預計匯入 {readyCount} 框)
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
                  本科目進度：
                  <span className="font-semibold text-[var(--success)]">✓ 已有圖 {imagedCount} 題</span>
                  {' ／ '}
                  <span className="font-semibold text-[var(--fg)]">尚缺圖 {missingCount} 題</span>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoSaveOnBatch}
                    onChange={(e) => setAutoSaveOnBatch(e.target.checked)}
                    className="w-3.5 h-3.5 accent-emerald-600"
                  />
                  <span>💾 批次掃描邊掃邊自動存入已配對題（防閃退・可續掃）</span>
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-sky-700 dark:text-sky-400 font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={skipAlreadyImaged}
                    onChange={(e) => setSkipAlreadyImaged(e.target.checked)}
                    className="w-3.5 h-3.5 accent-sky-600"
                  />
                  <span>⚡ 自動跳過已有圖的題目（加速＋不覆蓋原圖＋補齊即自動停）</span>
                </label>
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
                      建議點「<strong>✂️ 手動拉框</strong>」選好起始題號後依序畫框（最快、無額度限制）；或點上方 AI 偵測。跨頁題只要兩個框選同一題，系統會<strong>自動上下合併成一張圖</strong>！
                    </p>
                  </div>
                ) : (
                  boxes.map((box) => {
                    const isSel = box.id === selectedBoxId;
                    const matchedEx = matchPool.find((e) => e.id === box.targetExampleId);
                    const sameTargetCount =
                      box.targetExampleId && box.targetExampleId !== '__new__'
                        ? boxes.filter((b) => b.targetExampleId === box.targetExampleId).length
                        : 0;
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

                        <div onClick={(e) => e.stopPropagation()} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-1">
                            <label className="text-[10px] text-[var(--muted)]">
                              配對至盲測題庫：
                            </label>
                            {sameTargetCount >= 2 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600">
                                <Layers className="w-3 h-3" /> 跨頁自動上下合併（{sameTargetCount}框）
                              </span>
                            )}
                          </div>
                          <select
                            value={box.targetExampleId}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              const nextEx = matchPool.find((x) => x.id === nextId);
                              setBoxes((prev) =>
                                prev.map((b) =>
                                  b.id === box.id
                                    ? {
                                        ...b,
                                        targetExampleId: nextId,
                                        label: nextEx
                                          ? nextEx.exampleLabel.replace(/[【】]/g, '')
                                          : b.label,
                                        mergeMode: nextEx?.questionImage ? 'append' : 'replace'
                                      }
                                    : b
                                )
                              );
                            }}
                            className="w-full px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--fg)]"
                          >
                            <option value="">（尚未選題 — 請選擇要貼給哪一題）</option>
                            <option value="__new__">＋ 建立為新盲測題（{getSubjectById(subjectId).short}）</option>
                            {orderedMatchPool.map((ex) => {
                              const sub = detectExampleSubSubject(ex);
                              return (
                                <option key={ex.id} value={ex.id}>
                                  {ex.questionImage ? '✓[已有圖] ' : '○[缺圖] '}
                                  {sub ? `[${sub}] ` : ''}
                                  {ex.exampleLabel} ({ex.pageRef})
                                  {ex.chapter ? ` · ${ex.chapter}` : ''}
                                </option>
                              );
                            })}
                          </select>

                          {/* When target already has an image, let user choose Append (cross-page merge) vs Replace */}
                          {matchedEx?.questionImage && (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setBoxes((prev) =>
                                    prev.map((b) =>
                                      b.id === box.id ? { ...b, mergeMode: 'append' } : b
                                    )
                                  )
                                }
                                className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                  box.mergeMode !== 'replace'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-[var(--card)] text-[var(--muted)] border-[var(--border)]'
                                }`}
                              >
                                📎 合併到舊圖下方
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setBoxes((prev) =>
                                    prev.map((b) =>
                                      b.id === box.id ? { ...b, mergeMode: 'replace' } : b
                                    )
                                  )
                                }
                                className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                  box.mergeMode === 'replace'
                                    ? 'bg-[var(--warning)] text-white border-[var(--warning)]'
                                    : 'bg-[var(--card)] text-[var(--muted)] border-[var(--border)]'
                                }`}
                              >
                                覆蓋舊圖
                              </button>
                            </div>
                          )}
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
                      <Loader2 className="w-4 h-4 animate-spin" /> 正在裁切並合併題圖...
                    </>
                  ) : (
                    <>
                      {readyCount > 0 ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      一鍵匯入全部題圖（{readyCount} 框）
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
