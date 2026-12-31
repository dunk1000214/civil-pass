import React, { useEffect, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  CheckSquare,
  Clock,
  Flame,
  HelpCircle,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Scissors,
  Search,
  Shuffle,
  Smartphone,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Unlock,
  X,
  Zap,
  ZoomIn
} from 'lucide-react';
import {
  detectExampleSubSubject,
  getSubjectById,
  resolveDisplayChapter,
  SUB_SUBJECT_OPTIONS,
  SUBJECTS
} from '../data/subjects';
import {
  COMMON_ERROR_TAGS,
  extractScoreOutOf25,
  getMasteryAssessment,
  parseSopSteps
} from '../lib/aiGradeHandwriting';
import { daysUntil, todayISO } from '../lib/date';
import { compressImageFile, encodeCanvasCompact, stitchImagesVertically } from '../lib/imageStitch';
import {
  getBossExamples,
  isExampleDue,
  pickSmartExample,
  previewExampleSchedule
} from '../lib/srs';
import { BlindExample, PracticeMode, SavedAiGrade, SubjectId, WorkbenchState } from '../types';
import { InlineRichContent, RichContent } from './RichContent';
import { ScratchpadCanvas } from './ScratchpadCanvas';

interface PracticeViewProps {
  state: WorkbenchState;
  initialMode: PracticeMode;
  initialBossOnly?: boolean;
  onRateExample: (
    exampleId: string,
    maxHintLevel: number,
    failed: boolean,
    mode: PracticeMode
  ) => void;
  onChangeExamplesSubject: (
    ids: string[],
    newSubjectId: SubjectId,
    newSubSubject?: string
  ) => void;
  onChangeExamplesChapter: (ids: string[], newChapter: string) => void;
  onUpdateExampleImage: (exampleId: string, imageData: string | undefined) => void;
  onUpdateExampleNote: (exampleId: string, note: string) => void;
  onUpdateExampleAiGrade: (exampleId: string, grade: SavedAiGrade | null) => void;
  aiGradePending: Record<string, string>;
  aiGradeErrors: Record<string, string>;
  onRequestExampleAiGrade: (ex: BlindExample, canvasDataUrl: string) => void;
  onOpenPdfCropper: (defaultSubjectId: SubjectId) => void;
  onDeleteExample: (exampleId: string) => void;
  onDeleteExamplesBatch: (ids: string[]) => void;
  onOpenStopLoss: (subjectId: SubjectId, source: string, afterCallback?: () => void) => void;
  onGotoConvert: () => void;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  state,
  initialMode,
  initialBossOnly = false,
  onRateExample,
  onChangeExamplesSubject,
  onChangeExamplesChapter,
  onUpdateExampleImage,
  onUpdateExampleNote,
  onUpdateExampleAiGrade,
  aiGradePending,
  aiGradeErrors,
  onRequestExampleAiGrade,
  onOpenPdfCropper,
  onDeleteExample,
  onDeleteExamplesBatch,
  onOpenStopLoss,
  onGotoConvert
}) => {
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [onlyReady, setOnlyReady] = useState<boolean>(false);
  const [bossOnly, setBossOnly] = useState<boolean>(initialBossOnly);
  const [showScratchpad, setShowScratchpad] = useState<boolean>(false);
  const [scratchpadFullscreen, setScratchpadFullscreen] = useState<boolean>(false);
  const [splitLayout, setSplitLayout] = useState<'vertical' | 'horizontal'>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 900 ? 'horizontal' : 'vertical'
  );
  const [activeId, setActiveId] = useState<string | null>(() => {
    const picked = pickSmartExample(
      state.examples,
      state.exemptSubjects,
      'all',
      null,
      true,
      false,
      initialBossOnly
    );
    return picked ? picked.id : null;
  });
  const [hintLevel, setHintLevel] = useState<number>(0); // 0..4 max hint layer opened
  const [answerRevealed, setAnswerRevealed] = useState<boolean>(false);
  const [zoomImage, setZoomImage] = useState<{ src: string; title: string } | null>(null);
  const [zoomScale, setZoomScale] = useState<1 | 1.5 | 2>(1.5);
  const [trimModal, setTrimModal] = useState<{ exampleId: string; src: string; title: string } | null>(null);
  const [trimTopPct, setTrimTopPct] = useState<number>(0);
  const [trimBottomPct, setTrimBottomPct] = useState<number>(18);
  const [trimBusy, setTrimBusy] = useState<boolean>(false);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [noteOpen, setNoteOpen] = useState<boolean>(false);
  const [noteEditing, setNoteEditing] = useState<boolean>(false);
  const [noteExpanded, setNoteExpanded] = useState<boolean>(false);
  const [checkedFlaws, setCheckedFlaws] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [poolSearch, setPoolSearch] = useState<string>('');
  const [poolGroupFilter, setPoolGroupFilter] = useState<string>('all');
  const [poolChapterFilter, setPoolChapterFilter] = useState<string>('all');
  const [batchTarget, setBatchTarget] = useState<string>('struct_design::鋼構');
  const [batchChapter, setBatchChapter] = useState<string>('CH2');

  const defaultSeconds = mode === 'skeleton' ? 10 * 60 : 25 * 60;
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultSeconds);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  useEffect(() => {
    setMode(initialMode);
    setTimerRunning(false);
    setSecondsLeft(initialMode === 'skeleton' ? 10 * 60 : 25 * 60);
  }, [initialMode]);

  useEffect(() => {
    if (initialBossOnly) {
      setBossOnly(true);
      const picked = pickSmartExample(
        state.examples,
        state.exemptSubjects,
        subjectFilter,
        null,
        true,
        onlyReady,
        true
      );
      setActiveId(picked ? picked.id : null);
      setHintLevel(0);
      setAnswerRevealed(false);
    }
  }, [initialBossOnly]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const activeSubjects = SUBJECTS.filter((s) => !state.exemptSubjects[s.id]);
  const basePool = state.examples.filter(
    (ex) =>
      !state.exemptSubjects[ex.subjectId] &&
      (subjectFilter === 'all' || ex.subjectId === subjectFilter)
  );
  const bossPool = getBossExamples(state.examples, state.exemptSubjects, subjectFilter, 20);
  const readyCountInSubject = (bossOnly ? bossPool : basePool).filter((ex) =>
    Boolean(ex.questionImage || ex.questionText)
  ).length;
  const sourcePool = bossOnly ? bossPool : basePool;
  const pool = onlyReady
    ? sourcePool.filter((ex) => Boolean(ex.questionImage || ex.questionText))
    : sourcePool;
  const getExampleGroupKey = (ex: BlindExample) => {
    const sub = detectExampleSubSubject(ex);
    return sub ? `${ex.subjectId}::${sub}` : `${ex.subjectId}::`;
  };
  const getGroupLabel = (groupKey: string) => {
    const [sid, sub] = groupKey.split('::');
    const name = getSubjectById(sid as SubjectId).name;
    return sub ? `${name}・${sub}` : name;
  };
  const availableGroups = Array.from(new Set(pool.map(getExampleGroupKey))).sort((a, b) =>
    getGroupLabel(a).localeCompare(getGroupLabel(b), 'zh-Hant')
  );
  const effectiveGroupFilter =
    poolGroupFilter === 'all' || availableGroups.includes(poolGroupFilter)
      ? poolGroupFilter
      : 'all';
  const groupFilteredPool =
    effectiveGroupFilter === 'all'
      ? pool
      : pool.filter((ex) => getExampleGroupKey(ex) === effectiveGroupFilter);
  const availableChapters = Array.from(
    new Set(groupFilteredPool.map((ex) => resolveDisplayChapter(ex)).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true }));
  const effectiveChapterFilter =
    poolChapterFilter === 'all' || availableChapters.includes(poolChapterFilter)
      ? poolChapterFilter
      : 'all';

  const q = poolSearch.trim().toLowerCase();
  const displayedPool = groupFilteredPool.filter((ex) => {
    const subTag = detectExampleSubSubject(ex);
    const displayCh = resolveDisplayChapter(ex);
    if (effectiveChapterFilter !== 'all' && displayCh !== effectiveChapterFilter) {
      return false;
    }
    if (!q) return true;
    const subjName = getSubjectById(ex.subjectId).name.toLowerCase();
    return (
      ex.exampleLabel.toLowerCase().includes(q) ||
      ex.pageRef.toLowerCase().includes(q) ||
      displayCh.toLowerCase().includes(q) ||
      ex.typeTitle.toLowerCase().includes(q) ||
      subjName.includes(q) ||
      (subTag ? subTag.toLowerCase().includes(q) : false)
    );
  });

  const activeEx = pool.find((ex) => ex.id === activeId) || pool[0] || null;

  useEffect(() => {
    setNoteDraft(activeEx?.personalNote || '');
    setNoteOpen(Boolean(activeEx?.personalNote));
    setCheckedFlaws(new Set());
    setNoteEditing(false);
    setNoteExpanded(false);
  }, [activeEx?.id, activeEx?.personalNote]);

  const appendMemoLine = (newLines: string[]) => {
    if (!activeEx || newLines.length === 0) return;
    const existing = (activeEx.personalNote || '').trim();
    const filtered = newLines.filter((l) => l && !existing.includes(l));
    if (filtered.length === 0) return;
    const merged = existing ? `${existing}\n${filtered.join('\n')}` : filtered.join('\n');
    onUpdateExampleNote(activeEx.id, merged);
    setNoteDraft(merged);
    setNoteOpen(true);
    setNoteEditing(false);
  };

  const toggleFlawTag = (tag: string) => {
    setCheckedFlaws((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const handleSaveCheckedFlaws = () => {
    if (checkedFlaws.size === 0) return;
    const tags = Array.from(checkedFlaws).map((t) => `• 【卡點】${t}`);
    appendMemoLine(tags);
    setCheckedFlaws(new Set());
  };

  const aiGrading = activeEx ? Boolean(aiGradePending[activeEx.id]) : false;
  const aiGradeError = activeEx ? aiGradeErrors[activeEx.id] || null : null;
  const displayedExGrade = activeEx?.lastAiGrade || null;
  const exGradeScore =
    displayedExGrade?.scoreOutOf25 ??
    (displayedExGrade ? extractScoreOutOf25(displayedExGrade.feedbackMarkdown) : undefined);
  const exMasteryAssess = getMasteryAssessment(exGradeScore);

  const handleAiGradeScratchpad = (canvasDataUrl: string) => {
    if (!activeEx || aiGrading) return;
    onRequestExampleAiGrade(activeEx, canvasDataUrl);
  };

  const handleRateAndNext = (ratedHintLevel: number, failed: boolean) => {
    if (!activeEx) return;
    onRateExample(activeEx.id, ratedHintLevel, failed, mode);
    handleDrawNext();
  };

  const compressAndAttachImage = async (file: File, targetId: string) => {
    const dataUrl = await compressImageFile(file, 960);
    onUpdateExampleImage(targetId, dataUrl);
  };

  const appendPageImage = async (file: File, target: BlindExample) => {
    const nextImg = await compressImageFile(file, 960);
    if (target.questionImage) {
      const merged = await stitchImagesVertically([target.questionImage, nextImg], 960);
      onUpdateExampleImage(target.id, merged);
    } else {
      onUpdateExampleImage(target.id, nextImg);
    }
  };

  const handleApplyTrim = async () => {
    if (!trimModal || trimBusy) return;
    if (trimTopPct + trimBottomPct >= 90) return;
    setTrimBusy(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('圖片載入失敗，無法裁切'));
        el.src = trimModal.src;
      });
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const sy = Math.round((h * trimTopPct) / 100);
      const sh = Math.max(20, Math.round((h * (100 - trimTopPct - trimBottomPct)) / 100));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = sh;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, sh);
      ctx.drawImage(img, 0, sy, w, sh, 0, 0, w, sh);
      const croppedUrl = encodeCanvasCompact(canvas, 0.72);
      canvas.width = 0;
      canvas.height = 0;
      onUpdateExampleImage(trimModal.exampleId, croppedUrl);
      setTrimModal(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '裁切失敗，請改用「更換截圖」');
    } finally {
      setTrimBusy(false);
    }
  };

  useEffect(() => {
    if (!activeEx) return;
    const onPaste = (e: ClipboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (['INPUT', 'TEXTAREA'].includes(tag)) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            compressAndAttachImage(file, activeEx.id);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [activeEx]);

  const handleModeSwitch = (nextMode: PracticeMode) => {
    setMode(nextMode);
    setTimerRunning(false);
    setSecondsLeft(nextMode === 'skeleton' ? 10 * 60 : 25 * 60);
  };

  const handleDrawNext = (
    nextSubjectFilter: SubjectId | 'all' = subjectFilter,
    nextOnlyReady: boolean = onlyReady,
    nextBossOnly: boolean = bossOnly
  ) => {
    const picked = pickSmartExample(
      state.examples,
      state.exemptSubjects,
      nextSubjectFilter,
      activeEx ? activeEx.id : null,
      true,
      nextOnlyReady,
      nextBossOnly
    );
    setActiveId(picked ? picked.id : null);
    setHintLevel(0);
    setAnswerRevealed(false);
    setTimerRunning(false);
    setSecondsLeft(mode === 'skeleton' ? 10 * 60 : 25 * 60);
  };

  const formatClock = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const ratio = state.weeklyPracticeRatio;
  const ratioTotal = Math.max(1, ratio.skeletonCount + ratio.fullCalcCount);
  const skelPct = Math.round((ratio.skeletonCount / ratioTotal) * 100);
  const calcPct = ratio.skeletonCount + ratio.fullCalcCount === 0 ? 0 : 100 - skelPct;
  const isSkel = mode === 'skeleton';

  return (
    <div className="space-y-4">
      {/* Mode Switch + Timer Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => handleModeSwitch('skeleton')}
            className={`tap-scale min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
              isSkel
                ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" /> 步驟速刷 10分
          </button>
          <button
            onClick={() => handleModeSwitch('fullcalc')}
            className={`tap-scale min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
              !isSkel
                ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
            }`}
          >
            <Calculator className="w-4 h-4 shrink-0" /> 實算到底 25分
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 flex-wrap flex-1">
            <select
              value={subjectFilter}
              onChange={(e) => {
                const v = e.target.value as SubjectId | 'all';
                setSubjectFilter(v);
                handleDrawNext(v);
              }}
              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--fg)]"
            >
              <option value="all">
                全部科目 ({state.examples.filter((x) => !state.exemptSubjects[x.subjectId]).length}題)
              </option>
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({state.examples.filter((x) => x.subjectId === s.id).length}題)
                </option>
              ))}
            </select>

            <button
              onClick={() => handleDrawNext()}
              className="tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-medium cursor-pointer"
            >
              <Shuffle className="w-4 h-4" /> 盲抽下一題
            </button>

            <button
              onClick={() =>
                onOpenPdfCropper(
                  subjectFilter !== 'all'
                    ? subjectFilter
                    : activeEx?.subjectId || activeSubjects[0]?.id || 'struct_analysis'
                )
              }
              className="tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--primary-fg)] transition text-sm font-semibold cursor-pointer"
            >
              <Scissors className="w-4 h-4" /> PDF 智慧切題
            </button>

            <button
              onClick={() => {
                const next = !onlyReady;
                setOnlyReady(next);
                handleDrawNext(subjectFilter, next, bossOnly);
              }}
              className={`tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer ${
                onlyReady
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)] hover:border-[var(--primary)]'
              }`}
              title="外出無講義時開啟：只抽已附截圖或題幹的題目"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              僅抽有圖/題幹 ({readyCountInSubject})
            </button>

            <button
              onClick={() => {
                const next = !bossOnly;
                setBossOnly(next);
                handleDrawNext(subjectFilter, onlyReady, next);
              }}
              className={`tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer ${
                bossOnly
                  ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                  : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)] hover:border-rose-500'
              }`}
              title="考前專刷最常卡在第 3～4 層或答錯的前 20 題大魔王"
            >
              <Flame className="w-4 h-4 shrink-0" />
              大魔王集訓 ({bossPool.length})
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 font-mono text-sm font-bold tabular-nums px-2.5 py-2 rounded-xl bg-[var(--surface)] border ${
                secondsLeft === 0 ? 'border-[var(--error)] text-[var(--error)]' : 'border-[var(--border)]'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatClock(secondsLeft)}
            </span>
            <button
              onClick={() => setTimerRunning((r) => !r)}
              className="tap-scale min-h-[40px] inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs sm:text-sm font-medium cursor-pointer"
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {timerRunning ? '暫停' : '選用計時'}
            </button>
            <button
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(defaultSeconds);
              }}
              className="tap-scale w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] cursor-pointer"
              title="重置"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="text-xs text-[var(--muted)]">
          本週 70/30 比例：速刷 {skelPct}% ／ 實算 {calcPct}%
          {ratio.skeletonCount >= 3 && calcPct < 25 && (
            <span className="text-[var(--warning)] font-medium ml-1">（週末記得實算 1 題）</span>
          )}
        </div>
      </div>

      {!activeEx ? (
        <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--border)] text-center space-y-3">
          {bossOnly && basePool.length > 0 ? (
            <>
              <div className="text-base font-bold">目前還沒有大魔王題目！</div>
              <p className="text-sm text-[var(--muted)]">
                開始刷題後，只要有題目「展開到第 3～4 層」或按「還是不會／算錯」，系統就會自動把它收進考前大魔王清單（前 20 題）。
              </p>
              <button
                onClick={() => {
                  setBossOnly(false);
                  handleDrawNext(subjectFilter, onlyReady, false);
                }}
                className="tap-scale min-h-[44px] px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
              >
                切回一般盲測題庫
              </button>
            </>
          ) : onlyReady && basePool.length > 0 ? (
            <>
              <div className="text-base font-bold">此科目目前還沒有已附截圖／題幹的題目</div>
              <p className="text-sm text-[var(--muted)]">
                可點上方「PDF 智慧切題」先幫幾題貼上題圖，或先切回全部題目。
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() =>
                    onOpenPdfCropper(
                      subjectFilter !== 'all'
                        ? subjectFilter
                        : activeSubjects[0]?.id || 'struct_analysis'
                    )
                  }
                  className="tap-scale min-h-[44px] px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
                >
                  開啟 PDF 智慧切題
                </button>
                <button
                  onClick={() => {
                    setOnlyReady(false);
                    handleDrawNext(subjectFilter, false, bossOnly);
                  }}
                  className="tap-scale min-h-[44px] px-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm font-semibold cursor-pointer"
                >
                  顯示全部題目
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-base font-bold">此科目尚未匯入講義例題</div>
              <p className="text-sm text-[var(--muted)]">
                到「轉化」頁貼上 NotebookLM 筆記，系統會自動把所有【例題】與講義頁碼拆進來！
              </p>
              <button
                onClick={onGotoConvert}
                className="tap-scale min-h-[46px] px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
              >
                前往匯入 NotebookLM 筆記
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Main Practice Stage */}
          <div className="lg:col-span-2 rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-hidden">
            <div className="px-4 sm:px-5 py-3 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: getSubjectById(activeEx.subjectId).accentHex }}
                />
                <select
                  value={activeEx.subjectId}
                  onChange={(e) =>
                    onChangeExamplesSubject([activeEx.id], e.target.value as SubjectId)
                  }
                  aria-label="修改此題科目"
                  title="點擊可直接修改此題的科目分類"
                  className="px-2 py-0.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-sm font-bold text-[var(--fg)] cursor-pointer"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {SUB_SUBJECT_OPTIONS[activeEx.subjectId] && (
                  <select
                    value={detectExampleSubSubject(activeEx) || ''}
                    onChange={(e) =>
                      onChangeExamplesSubject([activeEx.id], activeEx.subjectId, e.target.value)
                    }
                    aria-label="修改此題分科"
                    title="點擊可直接切換 RC／鋼構、結構學／材料力學、土壤力學／基礎工程"
                    className="px-2 py-0.5 rounded-lg bg-[var(--card)] border border-[var(--primary)]/50 text-xs font-bold text-[var(--primary)] cursor-pointer"
                  >
                    <option value="">分科：未指定</option>
                    {SUB_SUBJECT_OPTIONS[activeEx.subjectId]!.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={resolveDisplayChapter(activeEx)}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      const typed = window.prompt(
                        '請輸入自訂章節名稱（例如：CH2、CH5 剪力設計）：',
                        resolveDisplayChapter(activeEx)
                      );
                      if (typed && typed.trim()) {
                        onChangeExamplesChapter([activeEx.id], typed.trim());
                      }
                    } else {
                      onChangeExamplesChapter([activeEx.id], val);
                    }
                  }}
                  aria-label="修改此題章節"
                  title="點擊可直接修改此題所屬章節（如 CH2）"
                  className="px-2 py-0.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)] cursor-pointer max-w-[140px]"
                >
                  {Array.from(
                    new Set([
                      resolveDisplayChapter(activeEx),
                      'CH1',
                      'CH2',
                      'CH3',
                      'CH4',
                      'CH5',
                      'CH6',
                      'CH7',
                      'CH8',
                      'CH9',
                      'CH10',
                      'CH11',
                      'CH12',
                      '歷屆考題',
                      '綜合題型',
                      ...availableChapters
                    ])
                  ).map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                  <option value="__custom__">＋ 自訂章節名稱...</option>
                </select>
                {activeEx.typeIndex > activeEx.totalTypes / 2 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)] text-[var(--primary)] font-medium">
                    後段防盲點
                  </span>
                )}
              </div>

              <button
                onClick={() =>
                  onOpenStopLoss(
                    activeEx.subjectId,
                    `${activeEx.exampleLabel} (${activeEx.pageRef})`,
                    () => handleDrawNext()
                  )
                }
                className="tap-scale inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--warning)] text-[var(--warning)] font-semibold cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" /> 卡超 10 分鐘・停損
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
                <div className="text-sm font-medium text-[var(--primary)] leading-snug">
                  {isSkel
                    ? '⚡ 步驟速刷：遮住解答，只需寫出「公式＋參數代換＋步驟」，不用按計算機！'
                    : '🧮 實算到底：遮住解答，按計算機算到最終數值並核對單位！'}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xl font-bold tracking-tight">{activeEx.exampleLabel}</span>
                    <span className="text-sm font-semibold px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)]">
                      講義頁碼：{activeEx.pageRef}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="tap-scale inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--fg)] cursor-pointer">
                      <ImagePlus className="w-4 h-4 text-[var(--primary)]" />
                      {activeEx.questionImage ? '更換截圖' : '附題目截圖'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) compressAndAttachImage(f, activeEx.id);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {activeEx.questionImage && (
                      <label
                        className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-emerald-600/50 text-emerald-700 dark:text-emerald-400 text-xs font-semibold cursor-pointer"
                        title="跨頁題專用：選擇第二張圖片，自動上下拼接成一張長圖"
                      >
                        <Layers className="w-3.5 h-3.5" /> ＋ 合併續頁圖
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) appendPageImage(f, activeEx);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>

                {activeEx.questionText && (
                  <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-1">
                    <div className="text-[11px] font-bold text-[var(--primary)]">題目條件（免翻講義）</div>
                    <RichContent content={activeEx.questionText} className="text-sm sm:text-base" />
                  </div>
                )}

                {activeEx.questionImage ? (
                  <div className="pt-1 space-y-2">
                    <div
                      onClick={() => {
                        setZoomScale(1.5);
                        setZoomImage({
                          src: activeEx.questionImage!,
                          title: `${activeEx.exampleLabel} (${activeEx.pageRef})`
                        });
                      }}
                      className="relative -mx-2 sm:mx-0 rounded-xl border border-[var(--border)] bg-white overflow-hidden cursor-zoom-in group"
                      title="點擊放大檢視題目"
                    >
                      <img
                        src={activeEx.questionImage}
                        alt={`${activeEx.exampleLabel} 題目截圖`}
                        className="w-full max-h-[440px] object-contain"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/65 text-white text-[11px] font-semibold backdrop-blur-xs">
                        <ZoomIn className="w-3.5 h-3.5" /> 點圖放大
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                      <span className="truncate">✓ 已附題圖・已同步雲端</span>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setTrimTopPct(0);
                            setTrimBottomPct(18);
                            setTrimModal({
                              exampleId: activeEx.id,
                              src: activeEx.questionImage!,
                              title: `${activeEx.exampleLabel} (${activeEx.pageRef})`
                            });
                          }}
                          className="inline-flex items-center gap-1 text-[var(--primary)] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                          title="把截圖多餘的上緣或下緣（例如【解】）快速裁掉"
                        >
                          <Scissors className="w-3.5 h-3.5 shrink-0" /> 裁切微調
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm('確定移除這題的題目截圖嗎？')) {
                              onUpdateExampleImage(activeEx.id, undefined);
                            }
                          }}
                          className="inline-flex items-center gap-0.5 text-[var(--error)] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5 shrink-0" /> 移除截圖
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-[var(--muted)]">
                    💡 可點上方「<strong>PDF 智慧切題</strong>」一次框整章講義，或直接點右邊「附題目截圖」（電腦可直接 <code>Ctrl+V</code> 貼上）。
                  </div>
                )}
              </div>

              {/* Built-in Hand-Writing Scratchpad */}
              {showScratchpad ? (
                <ScratchpadCanvas
                  resetKey={activeEx.id}
                  aiGrading={aiGrading}
                  onRequestAiGrade={handleAiGradeScratchpad}
                  onToggleFullscreen={() => {
                    setShowScratchpad(false);
                    setScratchpadFullscreen(true);
                  }}
                  onClose={() => setShowScratchpad(false)}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setScratchpadFullscreen(true)}
                    className="tap-scale flex-1 min-w-[220px] min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/50 hover:border-[var(--primary)] text-sm font-bold text-[var(--primary)] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <PenTool className="w-4 h-4" /> 開啟手寫草稿（題目固定＋分割對照）
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScratchpad(true)}
                    className="tap-scale min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--fg)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    頁內展開
                  </button>
                </div>
              )}

              {/* AI Handwriting Grade Feedback (when triggered from inline scratchpad or saved) */}
              {(displayedExGrade || aiGradeError) && (
                <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/35 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-violet-300 flex-wrap">
                      <Sparkles className="w-4 h-4" />
                      AI 手寫草稿批改{displayedExGrade ? `（${displayedExGrade.providerLabel}）` : ''}
                      {displayedExGrade?.gradedAt && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/15">
                          已存題 {displayedExGrade.gradedAt.slice(5, 10)}
                        </span>
                      )}
                      {exMasteryAssess && typeof exGradeScore === 'number' && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${exMasteryAssess.badgeCls}`}>
                          {exGradeScore}/25 分 · {exMasteryAssess.label}
                        </span>
                      )}
                    </span>
                    {activeEx?.lastAiGrade && (
                      <button
                        type="button"
                        onClick={() => onUpdateExampleAiGrade(activeEx.id, null)}
                        className="text-xs text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                      >
                        清除紀錄
                      </button>
                    )}
                  </div>
                  {aiGradeError ? (
                    <div className="text-xs text-[var(--error)]">{aiGradeError}</div>
                  ) : (
                    displayedExGrade && (
                      <>
                        <RichContent
                          content={displayedExGrade.feedbackMarkdown}
                          className="text-sm leading-relaxed"
                        />
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {exMasteryAssess && activeEx && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRateAndNext(
                                  exMasteryAssess.exampleHintLevel,
                                  exMasteryAssess.exampleFailed
                                )
                              }
                              className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-bold cursor-pointer"
                            >
                              ✨ {exMasteryAssess.shortAction}（
                              {
                                previewExampleSchedule(
                                  activeEx,
                                  exMasteryAssess.exampleHintLevel,
                                  exMasteryAssess.exampleFailed
                                ).label
                              }
                              ）
                            </button>
                          )}
                          {displayedExGrade.memoSuggestion && (
                            <button
                              type="button"
                              onClick={() =>
                                appendMemoLine([`• 【AI訂正】${displayedExGrade.memoSuggestion}`])
                              }
                              className="tap-scale inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold cursor-pointer"
                            >
                              📌 一鍵存進防呆備忘
                            </button>
                          )}
                        </div>
                      </>
                    )
                  )}
                </div>
              )}

              {/* 4-Layer Progressive Hints */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-[var(--muted)]">
                    卡住時依序剝開提示（系統會依展開層數自動安排下次複習）：
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--primary)]">
                    {hintLevel === 0 ? '未展開提示（最熟）' : `已展開至第 ${hintLevel} 層`}
                  </span>
                </div>

                {[
                  {
                    lv: 1,
                    btn: '第 1 層：這題屬於哪種題型與方向？',
                    label: '第 1 層・題型與方向',
                    content: activeEx.hint1Direction,
                    accent: 'var(--primary)'
                  },
                  {
                    lv: 2,
                    btn: '第 2 層：必背公式與參數單位速查',
                    label: '第 2 層・必背公式與參數單位',
                    content: activeEx.hint2Formulas,
                    accent: 'var(--primary)'
                  },
                  {
                    lv: 3,
                    btn: '第 3 層：標準解題步驟 (SOP) 骨架',
                    label: '第 3 層・標準解題步驟 (SOP)',
                    content: activeEx.hint3Sop,
                    accent: 'var(--primary)'
                  },
                  {
                    lv: 4,
                    btn: '第 4 層：考場易錯地雷與正負號檢核',
                    label: '第 4 層・考場避雷檢核',
                    content: activeEx.hint4Trap,
                    accent: 'var(--warning)'
                  }
                ].map((h) => (
                  <div key={h.lv} className="rounded-xl border border-[var(--border)] overflow-hidden">
                    {hintLevel >= h.lv ? (
                      <div className="card-reveal p-4 bg-[var(--surface)] space-y-1.5">
                        <div className="text-xs font-bold" style={{ color: h.accent }}>
                          {h.label}
                        </div>
                        <RichContent content={h.content} className="text-base" />
                      </div>
                    ) : (
                      <button
                        onClick={() => setHintLevel((prev) => Math.max(prev, h.lv))}
                        className="tap-scale w-full min-h-[48px] px-4 py-3 text-left text-sm font-medium hover:bg-[var(--surface)] transition flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Unlock className="w-4 h-4 text-[var(--muted)] shrink-0" />
                          {h.btn}
                        </span>
                        <span className="text-xs text-[var(--muted)] shrink-0">展開</span>
                      </button>
                    )}
                  </div>
                ))}

                {/* Independent Final Answer Check (does NOT affect hintLevel!) */}
                <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                  {answerRevealed ? (
                    <div className="card-reveal p-4 bg-[var(--surface)] space-y-3">
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-[var(--success)]">
                          題目簡述與最終答案核對（核對答案不計入提示層數）
                        </div>
                        <RichContent content={activeEx.summaryAndAnswer} className="text-base" />
                      </div>

                      {/* Scheme C (Part A): 3-Second SOP Mistake Checklist */}
                      <div className="pt-2.5 border-t border-[var(--border)] space-y-2">
                        <div className="text-xs font-bold text-[var(--fg)]">
                          ⚡ 3 秒免紅筆抓漏（有算錯才勾・一鍵存進防呆備忘）：
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            ...parseSopSteps(activeEx.hint3Sop, activeEx.hint4Trap),
                            ...COMMON_ERROR_TAGS
                          ].map((tag) => {
                            const active = checkedFlaws.has(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => toggleFlawTag(tag)}
                                className={`px-2.5 py-1 rounded-lg border text-xs font-medium text-left transition cursor-pointer ${
                                  active
                                    ? 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300 font-bold'
                                    : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
                                }`}
                              >
                                {active ? '✓ ' : '+ '}
                                <InlineRichContent content={tag} />
                              </button>
                            );
                          })}
                        </div>
                        {checkedFlaws.size > 0 && (
                          <button
                            type="button"
                            onClick={handleSaveCheckedFlaws}
                            className="tap-scale inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                          >
                            📌 將已勾選的 {checkedFlaws.size} 個卡點存入防呆備忘
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAnswerRevealed(true)}
                      className="tap-scale w-full min-h-[48px] px-4 py-3 text-left text-sm font-medium hover:bg-[var(--surface)] transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                        寫完了！核對題目簡述與最終答案
                      </span>
                      <span className="text-xs text-[var(--muted)] shrink-0">核對</span>
                    </button>
                  )}
                </div>

                {/* Feature 1: Personal Mistake Memo / Exam Reminder (with Markdown + KaTeX rendering & expandable editor) */}
                <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                  {noteOpen ? (
                    <div className="p-3.5 bg-[var(--surface)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--warning)]">
                          <StickyNote className="w-3.5 h-3.5" /> 個人防呆備忘（錯因／考場提醒）
                        </span>
                        <div className="flex items-center gap-1.5">
                          {noteEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setNoteExpanded((v) => !v)}
                                className="text-xs font-semibold px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                              >
                                {noteExpanded ? '縮小欄位' : '放大編輯'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const cleaned = noteDraft.trim();
                                  onUpdateExampleNote(activeEx.id, cleaned);
                                  setNoteEditing(false);
                                  if (!cleaned) setNoteOpen(false);
                                }}
                                className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] cursor-pointer"
                              >
                                儲存並預覽
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setNoteEditing(true)}
                              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--fg)] cursor-pointer"
                            >
                              ✏️ 編輯備忘
                            </button>
                          )}
                        </div>
                      </div>

                      {noteEditing || !noteDraft.trim() ? (
                        <textarea
                          rows={noteExpanded ? 9 : 4}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          onBlur={() => {
                            if (noteDraft.trim() !== (activeEx.personalNote || '').trim()) {
                              onUpdateExampleNote(activeEx.id, noteDraft.trim());
                            }
                          }}
                          placeholder="例：別忘記先檢核最外層拉力筋應變 $\varepsilon_t$，壓力筋未降伏時要用 $f_s' = 6120(c-d')/c$！"
                          className="w-full px-3 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] focus:border-[var(--primary)] focus:outline-none text-sm text-[var(--fg)] leading-relaxed resize-y"
                        />
                      ) : (
                        <div
                          onClick={() => setNoteEditing(true)}
                          title="點擊可編輯內容"
                          className="px-3.5 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition cursor-text"
                        >
                          <RichContent content={noteDraft} className="text-sm leading-relaxed" />
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setNoteOpen(true);
                        setNoteEditing(true);
                      }}
                      className="tap-scale w-full min-h-[44px] px-4 py-2.5 text-left text-xs sm:text-sm font-medium text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface)] transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <StickyNote className="w-4 h-4 text-[var(--warning)] shrink-0" />
                        新增個人防呆備忘（記錄這題最常算錯的地方）
                      </span>
                      <span className="text-xs shrink-0">撰寫</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Automatic Hint-Layer SRS Completion */}
              {(() => {
                const solvedSched = previewExampleSchedule(activeEx, hintLevel, false);
                const failedSched = previewExampleSchedule(activeEx, hintLevel, true);
                return (
                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        onClick={() => {
                          onRateExample(activeEx.id, hintLevel, false, mode);
                          handleDrawNext();
                        }}
                        className="tap-scale sm:col-span-2 min-h-[58px] px-4 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-center cursor-pointer shadow-sm"
                      >
                        <div className="text-sm sm:text-base font-bold">
                          {hintLevel >= 4 ? '看懂了，記錄並跳下一題' : '解出來了！進入下一題'}
                        </div>
                        <div className="text-xs opacity-90 mt-0.5">
                          {solvedSched.familiarityLabel} → {solvedSched.label}
                        </div>
                      </button>

                      <button
                        onClick={() => {
                          onRateExample(activeEx.id, hintLevel, true, mode);
                          handleDrawNext();
                        }}
                        className="tap-scale min-h-[58px] px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--error)] text-center cursor-pointer"
                      >
                        <div className="text-sm font-bold text-[var(--error)]">還是不會／算錯</div>
                        <div className="text-xs text-[var(--muted)] mt-0.5">{failedSched.label}</div>
                      </button>
                    </div>
                    <div className="text-xs text-[var(--muted)]">
                      💡 獨立解出的題目不會永久移除，系統會拉長間隔（7→14→25天…）到期自動再抽出來防遺忘。
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Side Pool List */}
          <div className="rounded-2xl bg-[var(--card)] border border-[var(--border)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">講義盲測題庫 ({displayedPool.length} 題)</h3>
              {pool.length > 0 && (
                <button
                  onClick={() => {
                    setSelectMode((v) => !v);
                    setSelectedIds(new Set());
                  }}
                  className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border cursor-pointer ${
                    selectMode
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                      : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" /> {selectMode ? '取消多選' : '批次改科 / 刪除'}
                </button>
              )}
            </div>

            {pool.length > 0 && (
              <div className="space-y-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={poolSearch}
                    onChange={(e) => setPoolSearch(e.target.value)}
                    placeholder="搜尋分科/章節/例題（例：鋼構、RC、CH2）..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg)]"
                  />
                </div>
                {/* 2-Step Cascade Filter: Step 1 Subject/Sub-Subject -> Step 2 Chapters of that group only */}
                {(availableGroups.length > 1 || availableChapters.length > 1) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                    {availableGroups.length > 1 && (
                      <select
                        value={effectiveGroupFilter}
                        onChange={(e) => {
                          setPoolGroupFilter(e.target.value);
                          setPoolChapterFilter('all');
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)]"
                      >
                        <option value="all">① 全部科目／分科（{pool.length} 題）</option>
                        {availableGroups.map((gk) => (
                          <option key={gk} value={gk}>
                            {getGroupLabel(gk)}（
                            {pool.filter((x) => getExampleGroupKey(x) === gk).length} 題）
                          </option>
                        ))}
                      </select>
                    )}

                    {(effectiveGroupFilter !== 'all' || availableGroups.length <= 1) &&
                      availableChapters.length > 1 && (
                        <select
                          value={effectiveChapterFilter}
                          onChange={(e) => setPoolChapterFilter(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--primary)]/45 text-xs font-medium text-[var(--primary)]"
                        >
                          <option value="all">
                            ② 全部章節（{groupFilteredPool.length} 題）
                          </option>
                          {availableChapters.map((ch) => (
                            <option key={ch} value={ch}>
                              {ch}（
                              {
                                groupFilteredPool.filter((x) => resolveDisplayChapter(x) === ch)
                                  .length
                              }{' '}
                              題）
                            </option>
                          ))}
                        </select>
                      )}
                  </div>
                )}
              </div>
            )}

            {selectMode && displayedPool.length > 0 && (
              <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => {
                      if (selectedIds.size === displayedPool.length) setSelectedIds(new Set());
                      else setSelectedIds(new Set(displayedPool.map((x) => x.id)));
                    }}
                    className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    {selectedIds.size === displayedPool.length
                      ? '取消全選'
                      : `全選目前 ${displayedPool.length} 題`}
                  </button>
                  <span className="text-xs text-[var(--muted)]">已選 {selectedIds.size} 題</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={batchTarget}
                    onChange={(e) => setBatchTarget(e.target.value)}
                    className="flex-1 min-w-[130px] px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--fg)]"
                  >
                    {SUBJECTS.flatMap((s) => {
                      const subs = SUB_SUBJECT_OPTIONS[s.id];
                      if (subs && subs.length > 0) {
                        return subs.map((sub) => (
                          <option key={`${s.id}::${sub}`} value={`${s.id}::${sub}`}>
                            移至：{s.name}・{sub}
                          </option>
                        ));
                      }
                      return [
                        <option key={`${s.id}::`} value={`${s.id}::`}>
                          移至：{s.name}
                        </option>
                      ];
                    })}
                  </select>
                  <button
                    disabled={selectedIds.size === 0}
                    onClick={() => {
                      const ids = Array.from(selectedIds);
                      const [targetSid, targetSub] = batchTarget.split('::');
                      onChangeExamplesSubject(
                        ids,
                        targetSid as SubjectId,
                        targetSub || undefined
                      );
                      setSelectedIds(new Set());
                      setSelectMode(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    改科
                  </button>
                  <button
                    disabled={selectedIds.size === 0}
                    onClick={() => {
                      const ids = Array.from(selectedIds);
                      if (
                        window.confirm(`確定要刪除已勾選的 ${ids.length} 題盲測例題嗎？此操作無法復原。`)
                      ) {
                        onDeleteExamplesBatch(ids);
                        setSelectedIds(new Set());
                        setSelectMode(false);
                        setActiveId(null);
                        setHintLevel(0);
                        setAnswerRevealed(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--error)] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 刪除
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border)]/60">
                  <select
                    value={batchChapter}
                    onChange={(e) => setBatchChapter(e.target.value)}
                    className="flex-1 min-w-[130px] px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--fg)]"
                  >
                    {Array.from(
                      new Set([
                        'CH1',
                        'CH2',
                        'CH3',
                        'CH4',
                        'CH5',
                        'CH6',
                        'CH7',
                        'CH8',
                        'CH9',
                        'CH10',
                        'CH11',
                        'CH12',
                        '歷屆考題',
                        '綜合題型',
                        ...availableChapters
                      ])
                    ).map((ch) => (
                      <option key={ch} value={ch}>
                        改至章節：{ch}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={selectedIds.size === 0}
                    onClick={() => {
                      const ids = Array.from(selectedIds);
                      onChangeExamplesChapter(ids, batchChapter);
                      setSelectedIds(new Set());
                      setSelectMode(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--primary)] text-[var(--primary)] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    改章節
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5 max-h-[420px] lg:max-h-[540px] overflow-y-auto pr-1">
              {displayedPool.map((ex) => {
                const isSel = ex.id === activeEx.id;
                const isChecked = selectedIds.has(ex.id);
                const subjMeta = getSubjectById(ex.subjectId);
                const subTag = detectExampleSubSubject(ex);
                const today = todayISO();
                const dueNow = isExampleDue(ex, today);
                const daysLeft = ex.dueDate ? daysUntil(ex.dueDate) : 0;
                const dueLabel =
                  ex.status === 'untested'
                    ? '未測'
                    : dueNow
                      ? '待複習'
                      : `${daysLeft}天後`;
                const dotColor =
                  ex.status === 'mastered'
                    ? 'var(--success)'
                    : ex.status === 'stuck'
                      ? 'var(--error)'
                      : ex.status === 'hinted'
                        ? 'var(--warning)'
                        : 'var(--muted)';
                const toggleCheck = () => {
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(ex.id)) next.delete(ex.id);
                    else next.add(ex.id);
                    return next;
                  });
                };
                return (
                  <div
                    key={ex.id}
                    className={`w-full rounded-xl border transition flex items-center justify-between gap-1.5 pr-2 ${
                      selectMode && isChecked
                        ? 'bg-[var(--surface)] border-[var(--error)]'
                        : isSel
                          ? 'bg-[var(--surface)] border-[var(--primary)]'
                          : 'bg-[var(--bg)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <button
                      onClick={() => {
                        if (selectMode) {
                          toggleCheck();
                        } else {
                          setActiveId(ex.id);
                          setHintLevel(0);
                          setAnswerRevealed(false);
                        }
                      }}
                      className="tap-scale flex-1 min-w-0 text-left p-2.5 sm:p-3 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {selectMode && (
                          <span className="shrink-0">
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[var(--error)]" />
                            ) : (
                              <Square className="w-4 h-4 text-[var(--muted)]" />
                            )}
                          </span>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                              style={{ backgroundColor: subjMeta.accentHex }}
                            >
                              {subjMeta.name}
                              {subTag ? `・${subTag}` : ''}
                            </span>
                            <span className="text-sm font-semibold truncate">
                              {ex.exampleLabel}
                            </span>
                            <span className="text-[11px] font-normal text-[var(--muted)] shrink-0">
                              {ex.pageRef}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--muted)] truncate">
                            {resolveDisplayChapter(ex)} · {ex.typeTitle.split('：')[0]}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {ex.personalNote && (
                          <span title="有個人防呆備忘">
                            <StickyNote className="w-3.5 h-3.5 text-[var(--warning)]" />
                          </span>
                        )}
                        {ex.questionImage && (
                          <span title="已附題目截圖">
                            <ImageIcon className="w-3.5 h-3.5 text-[var(--primary)]" />
                          </span>
                        )}
                        <span className="text-[11px] text-[var(--muted)]">{dueLabel}</span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                      </div>
                    </button>
                    {!selectMode && (
                      <button
                        onClick={() => {
                          if (window.confirm(`確定刪除「${ex.exampleLabel} (${ex.pageRef})」嗎？`)) {
                            onDeleteExample(ex.id);
                            if (ex.id === activeEx.id) {
                              setActiveId(null);
                              setHintLevel(0);
                              setAnswerRevealed(false);
                            }
                          }
                        }}
                        className="p-2 rounded-lg text-[var(--muted)] hover:text-[var(--error)] hover:bg-[var(--card)] transition shrink-0 cursor-pointer"
                        title="刪除此題"
                        aria-label="刪除此題"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Zoomable Question Image Lightbox */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-[60] bg-black/90 flex flex-col"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="px-4 py-3 bg-black/70 text-white flex items-center justify-between gap-2 shrink-0 border-b border-white/15"
          >
            <span className="text-sm font-bold truncate">{zoomImage.title}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {([1, 1.5, 2] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setZoomScale(sc)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    zoomScale === sc
                      ? 'bg-white text-slate-900'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {Math.round(sc * 100)}%
                </button>
              ))}
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                className="ml-1 p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                aria-label="關閉放大檢視"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 overflow-auto p-3 flex items-start justify-start sm:justify-center"
          >
            <img
              src={zoomImage.src}
              alt={zoomImage.title}
              style={{ width: `${zoomScale * 100}%`, maxWidth: 'none' }}
              className="rounded-xl bg-white shadow-2xl"
            />
          </div>
          <div className="px-4 py-2 text-center text-[11px] text-white/70 shrink-0">
            左右滑動可看放大細節・點上方按鈕切換倍率或關閉
          </div>
        </div>
      )}

      {/* Pinned Split-Screen Hand-Writing Workspace (Question stays locked while writing!) */}
      {scratchpadFullscreen && activeEx && (
        <div
          className="fixed inset-0 z-50 bg-[var(--bg)] flex flex-col overflow-hidden"
          style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {/* Compact Top Bar */}
          <div className="px-3 sm:px-4 py-2 bg-[var(--surface)] border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: getSubjectById(activeEx.subjectId).accentHex }}
              />
              <span className="font-bold text-sm truncate">{activeEx.exampleLabel}</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--primary)]/15 text-[var(--primary)] shrink-0">
                {activeEx.pageRef}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setSplitLayout((l) => (l === 'vertical' ? 'horizontal' : 'vertical'))
                }
                className="tap-scale px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-bold text-[var(--fg)] cursor-pointer"
                title="切換上下分割或左右分割"
              >
                {splitLayout === 'vertical' ? '⇄ 改左右分割' : '⇅ 改上下分割'}
              </button>
              <button
                type="button"
                onClick={() => setScratchpadFullscreen(false)}
                className="tap-scale inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-bold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> 完成收合
              </button>
            </div>
          </div>

          {/* Split Panes: Independent Scrollable Question/Hints + Locked Full-Height Scratchpad */}
          <div
            className={`flex-1 min-h-0 flex gap-2 p-2 sm:p-3 overflow-hidden ${
              splitLayout === 'horizontal' ? 'flex-row' : 'flex-col'
            }`}
          >
            {/* Pane 1: Independent Scrollable Question + Hints + Answer */}
            <div
              className={`rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-y-auto p-3 space-y-2.5 ${
                splitLayout === 'horizontal' ? 'w-[44%] h-full' : 'h-[38%] w-full'
              }`}
            >
              {activeEx.questionImage && (
                <div
                  onClick={() => {
                    setZoomScale(1.5);
                    setZoomImage({
                      src: activeEx.questionImage!,
                      title: `${activeEx.exampleLabel} (${activeEx.pageRef})`
                    });
                  }}
                  className="relative rounded-xl border border-[var(--border)] bg-white overflow-hidden cursor-zoom-in"
                >
                  <img
                    src={activeEx.questionImage}
                    alt={`${activeEx.exampleLabel} 題目截圖`}
                    className="w-full h-auto object-contain"
                  />
                  <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold">
                    <ZoomIn className="w-3 h-3" /> 點圖放大
                  </span>
                </div>
              )}

              {activeEx.questionText && (
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <RichContent content={activeEx.questionText} className="text-sm" />
                </div>
              )}

              {!activeEx.questionImage && !activeEx.questionText && (
                <div className="text-xs text-[var(--muted)] p-2">
                  此題尚未附題目截圖，可對照講義 {activeEx.pageRef} 作答。
                </div>
              )}

              {/* Quick Hint & Answer Peeks right inside Split Mode */}
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border)]">
                {[1, 2, 3, 4].map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setHintLevel((prev) => Math.max(prev, lv))}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      hintLevel >= lv
                        ? 'bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--primary)]'
                        : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
                    }`}
                  >
                    提示{lv}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAnswerRevealed((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    answerRevealed
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-[var(--surface)] border-emerald-600/50 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {answerRevealed ? '✓ 隱藏答案' : '核對答案'}
                </button>
              </div>

              {hintLevel >= 1 && (
                <div className="space-y-1.5">
                  {[
                    { lv: 1, title: '第 1 層・題型方向', content: activeEx.hint1Direction },
                    { lv: 2, title: '第 2 層・必背公式', content: activeEx.hint2Formulas },
                    { lv: 3, title: '第 3 層・SOP 步驟', content: activeEx.hint3Sop },
                    { lv: 4, title: '第 4 層・考場地雷', content: activeEx.hint4Trap }
                  ]
                    .filter((h) => hintLevel >= h.lv)
                    .map((h) => (
                      <div
                        key={h.lv}
                        className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
                      >
                        <div className="text-[11px] font-bold text-[var(--primary)] mb-0.5">
                          {h.title}
                        </div>
                        <RichContent content={h.content} className="text-xs sm:text-sm" />
                      </div>
                    ))}
                </div>
              )}

              {/* AI Handwriting Grade Feedback right inside Split Mode */}
              {(displayedExGrade || aiGradeError) && (
                <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/35 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 dark:text-violet-300 flex-wrap">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI 手寫批改{displayedExGrade ? `（${displayedExGrade.providerLabel}）` : ''}
                      {displayedExGrade?.gradedAt && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/15">
                          已存題
                        </span>
                      )}
                      {exMasteryAssess && typeof exGradeScore === 'number' && (
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${exMasteryAssess.badgeCls}`}>
                          {exGradeScore}/25 · {exMasteryAssess.label}
                        </span>
                      )}
                    </span>
                    {activeEx?.lastAiGrade && (
                      <button
                        type="button"
                        onClick={() => onUpdateExampleAiGrade(activeEx.id, null)}
                        className="text-[11px] text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                      >
                        清除紀錄
                      </button>
                    )}
                  </div>
                  {aiGradeError ? (
                    <div className="text-xs text-[var(--error)]">{aiGradeError}</div>
                  ) : (
                    displayedExGrade && (
                      <>
                        <RichContent
                          content={displayedExGrade.feedbackMarkdown}
                          className="text-xs sm:text-sm leading-relaxed"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {exMasteryAssess && activeEx && (
                            <button
                              type="button"
                              onClick={() => {
                                setScratchpadFullscreen(false);
                                handleRateAndNext(
                                  exMasteryAssess.exampleHintLevel,
                                  exMasteryAssess.exampleFailed
                                );
                              }}
                              className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-[11px] font-bold cursor-pointer"
                            >
                              ✨ {exMasteryAssess.shortAction}
                            </button>
                          )}
                          {displayedExGrade.memoSuggestion && (
                            <button
                              type="button"
                              onClick={() =>
                                appendMemoLine([`• 【AI訂正】${displayedExGrade.memoSuggestion}`])
                              }
                              className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              📌 存成防呆備忘
                            </button>
                          )}
                        </div>
                      </>
                    )
                  )}
                </div>
              )}

              {answerRevealed && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-2">
                  <div>
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-0.5">
                      最終答案與簡述
                    </div>
                    <RichContent content={activeEx.summaryAndAnswer} className="text-xs sm:text-sm" />
                  </div>
                  <div className="pt-2 border-t border-emerald-500/25 space-y-1.5">
                    <div className="text-[11px] font-bold text-[var(--fg)]">
                      ⚡ 3 秒抓漏（點選卡點存入備忘）：
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[
                        ...parseSopSteps(activeEx.hint3Sop, activeEx.hint4Trap),
                        ...COMMON_ERROR_TAGS
                      ].map((tag) => {
                        const active = checkedFlaws.has(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleFlawTag(tag)}
                            className={`px-2 py-0.5 rounded-md border text-[11px] text-left cursor-pointer ${
                              active
                                ? 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300 font-bold'
                                : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted)]'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            <InlineRichContent content={tag} />
                          </button>
                        );
                      })}
                    </div>
                    {checkedFlaws.size > 0 && (
                      <button
                        type="button"
                        onClick={handleSaveCheckedFlaws}
                        className="tap-scale px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        📌 存入 {checkedFlaws.size} 個卡點到備忘
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Pane 2: Locked Full-Height Scratchpad */}
            <div
              className={`min-h-0 ${
                splitLayout === 'horizontal' ? 'w-[56%] h-full' : 'h-[62%] w-full'
              }`}
            >
              <ScratchpadCanvas
                resetKey={activeEx.id}
                fillHeight
                isFullscreen
                aiGrading={aiGrading}
                onRequestAiGrade={handleAiGradeScratchpad}
                onToggleFullscreen={() => setScratchpadFullscreen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* 3-Second Quick Trim Modal for trimming excess top/bottom (e.g. leaked 【解】) */}
      {trimModal && (
        <div
          onClick={() => !trimBusy && setTrimModal(null)}
          className="fixed inset-0 z-[65] bg-black/75 flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-[var(--card)] border border-[var(--border)] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 bg-[var(--surface)] border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  ✂️ 快速裁切微調 — {trimModal.title}
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  拉動下方滑桿把多餘的「【解】」或空白遮成紅色即可直接裁掉
                </div>
              </div>
              <button
                type="button"
                disabled={trimBusy}
                onClick={() => setTrimModal(null)}
                className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                aria-label="關閉"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 flex items-center justify-center bg-[var(--bg)]">
              <div className="relative inline-block max-w-full rounded-xl overflow-hidden border border-[var(--border)] bg-white shadow">
                <img
                  src={trimModal.src}
                  alt={trimModal.title}
                  className="block max-w-full max-h-[52vh] w-auto h-auto select-none"
                />
                {trimTopPct > 0 && (
                  <div
                    style={{ height: `${trimTopPct}%` }}
                    className="pointer-events-none absolute top-0 left-0 right-0 bg-rose-600/45 border-b-2 border-dashed border-rose-500 flex items-end justify-center pb-0.5"
                  >
                    <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                      裁掉上緣 {trimTopPct}%
                    </span>
                  </div>
                )}
                {trimBottomPct > 0 && (
                  <div
                    style={{ height: `${trimBottomPct}%` }}
                    className="pointer-events-none absolute bottom-0 left-0 right-0 bg-rose-600/45 border-t-2 border-dashed border-rose-500 flex items-start justify-center pt-0.5"
                  >
                    <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                      裁掉下緣 {trimBottomPct}%
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="px-4 py-3 bg-[var(--surface)] border-t border-[var(--border)] space-y-2.5 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>裁掉下緣（清掉【解】）</span>
                    <span className="text-rose-600 tabular-nums">{trimBottomPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, 85 - trimTopPct)}
                    value={trimBottomPct}
                    onChange={(e) => setTrimBottomPct(Number(e.target.value))}
                    className="w-full accent-rose-600"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>裁掉上緣（清掉多餘頁首）</span>
                    <span className="text-rose-600 tabular-nums">{trimTopPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, 85 - trimBottomPct)}
                    value={trimTopPct}
                    onChange={(e) => setTrimTopPct(Number(e.target.value))}
                    className="w-full accent-rose-600"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={trimBusy}
                  onClick={() => setTrimModal(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={trimBusy || (trimTopPct === 0 && trimBottomPct === 0)}
                  onClick={handleApplyTrim}
                  className="tap-scale px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  {trimBusy ? '裁切儲存中...' : '✂️ 套用裁切並同步'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
