import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  HelpCircle,
  Image as ImageIcon,
  ImagePlus,
  Keyboard,
  Lightbulb,
  Loader2,
  PenTool,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
  ZoomIn
} from 'lucide-react';
import { CARD_TYPE_META, ERROR_TAGS, getSubjectById, SUBJECTS } from '../data/subjects';
import { buildVisualSearchUrls } from '../lib/aiExplain';
import {
  extractScoreOutOf25,
  getMasteryAssessment
} from '../lib/aiGradeHandwriting';
import { todayISO } from '../lib/date';
import { compressImageFile } from '../lib/imageStitch';
import { downloadMarkdownFile, exportCardsToObsidianMd } from '../lib/obsidian';
import { previewNextInterval } from '../lib/srs';
import { CardType, SavedAiGrade, StudyCard, SubjectId, WorkbenchState } from '../types';
import { RichContent } from './RichContent';
import { ScratchpadCanvas } from './ScratchpadCanvas';

interface ReviewViewProps {
  state: WorkbenchState;
  presetFilterType: CardType | 'all';
  presetBanner: string | null;
  onClearBanner: () => void;
  onRateCard: (cardId: string, quality: 1 | 2 | 3 | 4) => void;
  onAddManualCard: (card: Omit<StudyCard, 'id' | 'dueDate' | 'interval' | 'ease' | 'reps'>) => void;
  onUpdateCardVisual: (
    cardId: string,
    patch: {
      imageData?: string | null;
      visualExplain?: string | null;
      lastAiGrade?: SavedAiGrade | null;
    }
  ) => void;
  aiExplainPending: Record<string, string>;
  aiExplainErrors: Record<string, string>;
  onRequestVisualExplain: (card: StudyCard) => void;
  aiGradePending: Record<string, string>;
  aiGradeErrors: Record<string, string>;
  onRequestCardAiGrade: (card: StudyCard, payload: { mode: 'draw' | 'type'; data: string }) => void;
  onChangeCardsSubject: (ids: string[], newSubjectId: SubjectId) => void;
  onDeleteCard: (cardId: string) => void;
  onDeleteCardsBatch: (ids: string[]) => void;
  onSyncStarterPack: () => void;
  onOpenStopLoss: (subjectId: SubjectId, source: string, afterCb?: () => void) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
}

export const ReviewView: React.FC<ReviewViewProps> = ({
  state,
  presetFilterType,
  presetBanner,
  onClearBanner,
  onRateCard,
  onAddManualCard,
  onUpdateCardVisual,
  aiExplainPending,
  aiExplainErrors,
  onRequestVisualExplain,
  aiGradePending,
  aiGradeErrors,
  onRequestCardAiGrade,
  onChangeCardsSubject,
  onDeleteCard,
  onDeleteCardsBatch,
  onSyncStarterPack,
  onOpenStopLoss,
  onOpenSettings,
  onNotify
}) => {
  const [subView, setSubView] = useState<'study' | 'browse'>('study');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<CardType | 'all'>(presetFilterType);
  const [onlyDue, setOnlyDue] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentCardId, setCurrentCardId] = useState<string | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [showScratchpad, setShowScratchpad] = useState<boolean>(false);
  const [showTypedRecall, setShowTypedRecall] = useState<boolean>(false);
  const [typedAnswer, setTypedAnswer] = useState<string>('');
  const [scratchpadFullscreen, setScratchpadFullscreen] = useState<boolean>(false);
  const [splitPaneMode, setSplitPaneMode] = useState<'type' | 'draw'>('draw');
  const [splitLayout, setSplitLayout] = useState<'vertical' | 'horizontal'>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 900 ? 'horizontal' : 'vertical'
  );
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchTargetSubject, setBatchTargetSubject] = useState<SubjectId>('struct_design');

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [draftSubject, setDraftSubject] = useState<SubjectId>('struct_design');
  const [draftType, setDraftType] = useState<CardType>('mistake');
  const [draftFront, setDraftFront] = useState<string>('');
  const [draftBack, setDraftBack] = useState<string>('');
  const [draftGoodnotes, setDraftGoodnotes] = useState<string>('');
  const [draftImage, setDraftImage] = useState<string>('');
  const [draftErrorTags, setDraftErrorTags] = useState<string[]>([]);

  useEffect(() => {
    setTypeFilter(presetFilterType);
    setSubView('study');
    setOnlyDue(true);
    setCurrentCardId(null);
    setFlipped(false);
  }, [presetFilterType, presetBanner]);

  const activeSubjects = SUBJECTS.filter((s) => !state.exemptSubjects[s.id]);
  const today = todayISO();

  const activeCards = state.cards.filter((c) => !state.exemptSubjects[c.subjectId]);
  const studyDeck = activeCards.filter((c) => {
    const matchDue = !onlyDue || !c.dueDate || c.dueDate <= today;
    const matchSub = subjectFilter === 'all' || c.subjectId === subjectFilter;
    const matchType = typeFilter === 'all' || c.type === typeFilter;
    return matchDue && matchSub && matchType;
  });

  const browseList = activeCards.filter((c) => {
    const matchSub = subjectFilter === 'all' || c.subjectId === subjectFilter;
    const matchType = typeFilter === 'all' || c.type === typeFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchQuery =
      !q ||
      c.front.toLowerCase().includes(q) ||
      c.back.toLowerCase().includes(q) ||
      (c.sourceRef || '').toLowerCase().includes(q);
    return matchSub && matchType && matchQuery;
  });

  const currentCard = studyDeck.find((c) => c.id === currentCardId) || studyDeck[0] || null;
  const aiLoading = currentCard ? Boolean(aiExplainPending[currentCard.id]) : false;
  const aiError = currentCard ? aiExplainErrors[currentCard.id] || '' : '';
  const cardAiGrading = currentCard ? Boolean(aiGradePending[currentCard.id]) : false;
  const cardAiGradeError = currentCard ? aiGradeErrors[currentCard.id] || null : null;
  const displayedCardGrade = currentCard?.lastAiGrade || null;
  const cardGradeScore =
    displayedCardGrade?.scoreOutOf25 ??
    (displayedCardGrade ? extractScoreOutOf25(displayedCardGrade.feedbackMarkdown) : undefined);
  const cardMasteryAssess = getMasteryAssessment(cardGradeScore);

  const [peekImage, setPeekImage] = useState<boolean>(false);

  useEffect(() => {
    setTypedAnswer('');
    setPeekImage(false);
  }, [currentCard?.id]);

  const handleAiGradeCard = (canvasDataUrl: string) => {
    if (!currentCard || cardAiGrading) return;
    onRequestCardAiGrade(currentCard, { mode: 'draw', data: canvasDataUrl });
  };

  const handleAiGradeCardText = () => {
    if (!currentCard || cardAiGrading || !typedAnswer.trim()) return;
    onRequestCardAiGrade(currentCard, { mode: 'type', data: typedAnswer });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || subView !== 'study' || flipped || showAddModal || !currentCard) {
        return;
      }
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (!['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) {
        e.preventDefault();
        setFlipped(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subView, flipped, showAddModal, currentCard]);

  // Allow Ctrl+V pasting a field photo / schematic diagram right onto the current study card!
  useEffect(() => {
    if (subView !== 'study' || showAddModal || !currentCard) return;
    const onPaste = async (e: ClipboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (['INPUT', 'TEXTAREA'].includes(tag)) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            const img = await compressImageFile(file, 960);
            onUpdateCardVisual(currentCard.id, { imageData: img });
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [subView, showAddModal, currentCard, onUpdateCardVisual]);

  const handleAttachCardImage = async (file: File, cardId: string) => {
    try {
      const img = await compressImageFile(file, 960);
      onUpdateCardVisual(cardId, { imageData: img });
    } catch {
      onNotify('圖片處理失敗，請重新選擇');
    }
  };

  const handleGenerateVisualExplain = (card: StudyCard) => {
    onRequestVisualExplain(card);
  };

  const handleImageUpload = async (file: File) => {
    try {
      const img = await compressImageFile(file, 900);
      setDraftImage(img);
    } catch {
      onNotify('圖片讀取失敗');
    }
  };

  const handleSaveManual = () => {
    if (!draftFront.trim() || !draftBack.trim()) {
      onNotify('請至少填寫正面題目與背面解答重點');
      return;
    }
    onAddManualCard({
      subjectId: draftSubject,
      type: draftType,
      front: draftFront.trim(),
      back: draftBack.trim(),
      goodnotesRef: draftGoodnotes.trim() || undefined,
      imageData: draftImage || undefined,
      errorTags: draftErrorTags.length ? draftErrorTags : undefined,
      sourceRef: draftGoodnotes.trim() ? `GoodNotes：${draftGoodnotes.trim()}` : '手動建卡'
    });
    setDraftFront('');
    setDraftBack('');
    setDraftGoodnotes('');
    setDraftImage('');
    setDraftErrorTags([]);
    setShowAddModal(false);
    setSubView('study');
    setSubjectFilter('all');
    setTypeFilter('all');
    setOnlyDue(true);
    setCurrentCardId(null);
    setFlipped(false);
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setSubView('study')}
              className={`tap-scale min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer ${
                subView === 'study'
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              翻卡 ({studyDeck.length})
            </button>
            <button
              onClick={() => setSubView('browse')}
              className={`tap-scale min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm font-semibold cursor-pointer ${
                subView === 'browse'
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              牌組 ({activeCards.length})
            </button>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="tap-scale min-h-[40px] inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-medium cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 拍照記錯題
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value as SubjectId | 'all');
              setCurrentCardId(null);
              setFlipped(false);
            }}
            className="flex-1 min-w-[120px] px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--fg)]"
          >
            <option value="all">全部應考科目</option>
            {activeSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as CardType | 'all');
              setCurrentCardId(null);
              setFlipped(false);
            }}
            className="flex-1 min-w-[120px] px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--fg)]"
          >
            <option value="all">全部卡型</option>
            {(Object.keys(CARD_TYPE_META) as CardType[]).map((k) => (
              <option key={k} value={k}>
                {CARD_TYPE_META[k].label}
              </option>
            ))}
          </select>

          {subView === 'study' && (
            <label className="flex items-center gap-1.5 text-sm text-[var(--muted)] cursor-pointer select-none px-1">
              <input
                type="checkbox"
                checked={onlyDue}
                onChange={(e) => {
                  setOnlyDue(e.target.checked);
                  setCurrentCardId(null);
                  setFlipped(false);
                }}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              僅今日到期
            </label>
          )}
        </div>
      </div>

      {presetBanner && subView === 'study' && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm">
          <span className="font-semibold text-[var(--primary)]">{presetBanner}</span>
          <button
            onClick={() => {
              onClearBanner();
              setTypeFilter('all');
              setSubjectFilter('all');
            }}
            className="text-xs text-[var(--muted)] hover:text-[var(--fg)] shrink-0 ml-2 cursor-pointer"
          >
            顯示全部
          </button>
        </div>
      )}

      {subView === 'study' ? (
        !currentCard ? (
          <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--border)] text-center space-y-3">
            <div className="text-base font-bold text-[var(--success)]">這批篩選卡片已全部刷完！</div>
            <p className="text-sm text-[var(--muted)]">
              可以取消勾選「僅今日到期」提前預習，或切換其他科目。
            </p>
            <button
              onClick={() => {
                setOnlyDue(false);
                setTypeFilter('all');
                setCurrentCardId(null);
                setFlipped(false);
              }}
              className="tap-scale min-h-[46px] px-5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
            >
              顯示全部卡片提前預習
            </button>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-hidden">
            <div className="px-4 sm:px-6 py-3 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: getSubjectById(currentCard.subjectId).accentHex }}
                />
                <select
                  value={currentCard.subjectId}
                  onChange={(e) =>
                    onChangeCardsSubject([currentCard.id], e.target.value as SubjectId)
                  }
                  aria-label="修改此卡片科目"
                  title="點擊可直接修改此卡片的科目分類"
                  className="px-2 py-0.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-sm font-bold text-[var(--fg)] cursor-pointer"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)]">
                  {CARD_TYPE_META[currentCard.type]?.label || currentCard.type}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() =>
                    onOpenStopLoss(
                      currentCard.subjectId,
                      currentCard.sourceRef || getSubjectById(currentCard.subjectId).name,
                      () => {
                        setFlipped(false);
                        setCurrentCardId(null);
                      }
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warning)] cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4" /> 待補
                </button>
                <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
                  剩 {studyDeck.length} 張
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-7 space-y-4">
              {currentCard.sourceRef && (
                <div className="text-xs text-[var(--muted)]">{currentCard.sourceRef}</div>
              )}
              <RichContent content={currentCard.front} className="text-base sm:text-lg" />

              {currentCard.imageData && !flipped && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--muted)]">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      已附記憶圖解（防爆雷：翻開答案時顯示）
                    </span>
                    <button
                      type="button"
                      onClick={() => setPeekImage((v) => !v)}
                      className="text-[11px] font-bold text-[var(--primary)] hover:underline cursor-pointer shrink-0"
                    >
                      {peekImage ? '隱藏圖解' : '先偷看圖'}
                    </button>
                  </div>
                  {peekImage && (
                    <div
                      onClick={() => setZoomImg(currentCard.imageData!)}
                      className="relative inline-block max-w-full rounded-xl border border-[var(--border)] bg-white overflow-hidden cursor-zoom-in"
                      title="點擊放大檢視示意圖"
                    >
                      <img
                        src={currentCard.imageData}
                        alt="記憶圖解"
                        className="max-h-72 object-contain"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[11px] font-semibold">
                        <ZoomIn className="w-3 h-3" /> 放大
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Visual Memory Aid Bar: Field Photos + 3D Animation + AI Plain-Language Guide + Attach Image */}
              {(() => {
                const { keyword, googleImagesUrl, youtubeUrl } = buildVisualSearchUrls(currentCard);
                return (
                  <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={googleImagesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--fg)]"
                        title={`Google 圖片搜尋「${keyword}」現場照與剖面圖`}
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-sky-500" /> 看現場圖
                      </a>
                      <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-rose-500 text-xs font-semibold text-[var(--fg)]"
                        title={`YouTube 搜尋「${keyword}」3D 施工動畫`}
                      >
                        <PlayCircle className="w-3.5 h-3.5 text-rose-500" /> 看 3D 動畫
                      </a>
                      <button
                        type="button"
                        disabled={aiLoading}
                        onClick={() => handleGenerateVisualExplain(currentCard)}
                        className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/40 hover:border-amber-500 text-xs font-semibold text-amber-700 dark:text-amber-300 disabled:opacity-50 cursor-pointer"
                        title="用生活白話＋工地災難因果幫你建立畫面感，不再死背文字"
                      >
                        {aiLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Lightbulb className="w-3.5 h-3.5" />
                        )}
                        {aiLoading
                          ? '背景生成中（可先看下一張）...'
                          : currentCard.visualExplain
                            ? '重寫 AI 白話圖解'
                            : '看不懂？AI 白話圖解'}
                      </button>
                      <label
                        className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--fg)] cursor-pointer"
                        title="存下看到的現場示意圖貼進這張卡（電腦可直接 Ctrl+V）"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-emerald-600" />
                        {currentCard.imageData ? '換示意圖' : '貼示意圖'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleAttachCardImage(f, currentCard.id);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {!currentCard.imageData && (
                        <button
                          type="button"
                          onClick={async () => {
                            const topic = keyword || currentCard.front.split('\n')[0].slice(0, 40);
                            const isCalcCard =
                              currentCard.type === 'formula' ||
                              currentCard.type === 'sop' ||
                              ['struct_analysis', 'struct_design', 'geotech'].includes(
                                currentCard.subjectId
                              );
                            const promptText = isCalcCard
                              ? `請根據講義中的「【${topic}】」，製作一張適合台灣土木技師考試背誦的繁體中文視覺化決策流程／圖解比較圖，清楚畫出：\n1. 判斷分叉條件與對應的核心公式／係數（字體要大且清晰，避免密集小字）\n2. 關鍵應力／幾何示意與最容易搞混的考場地雷紅字提醒\n風格：白底黑字、重點用藍紅雙色標示、乾淨簡潔像工程手冊圖解。`
                              : `請根據講義中的「【${topic}】」，製作一張繁體中文工程剖面示意與比較圖，清楚標示關鍵機具／構造名稱、作用原理箭頭、以及適用條件差異，風格乾淨像土木教科書彩色剖面圖，文字精簡不雜亂。`;
                            try {
                              await navigator.clipboard.writeText(promptText);
                              onNotify(`📋 已複製「${topic.slice(0, 14)}」生圖指令！直接貼到 NotebookLM 對話即可生圖`);
                            } catch {
                              window.prompt('請複製以下 NotebookLM 生圖指令：', promptText);
                            }
                          }}
                          className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                          title="自動帶入本卡主題，複製 NotebookLM 生圖提示詞"
                        >
                          <Copy className="w-3.5 h-3.5 text-violet-500" /> 生圖指令
                        </button>
                      )}
                    </div>

                    {aiError && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--error)]/40 text-xs text-[var(--error)]">
                        <span>{aiError}</span>
                        {(aiError.includes('Key') ||
                          aiError.includes('Groq') ||
                          aiError.includes('上限') ||
                          aiError.includes('逾時')) && (
                          <button
                            type="button"
                            onClick={onOpenSettings}
                            className="px-2.5 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] font-semibold cursor-pointer shrink-0"
                          >
                            前往設定 / 切換 Groq
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {currentCard.errorTags && currentCard.errorTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {currentCard.errorTags.map((tag) => (
                    <span
                      key={tag}
                      className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--warning)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Built-in Typed & Hand-Writing Recall + AI Grading for Memorization & Essay Cards */}
              <div className="pt-1 space-y-2.5">
                {showTypedRecall ? (
                  <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--primary)]/40 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
                        <Keyboard className="w-4 h-4" /> 打字默寫區（條列關鍵字即可）
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowTypedRecall(false);
                            setSplitPaneMode('draw');
                            setScratchpadFullscreen(true);
                          }}
                          className="tap-scale inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                        >
                          <PenTool className="w-3 h-3" /> 改畫示意圖
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowTypedRecall(false)}
                          className="text-xs text-[var(--muted)] hover:text-[var(--fg)] px-1.5 py-0.5 cursor-pointer"
                        >
                          收合
                        </button>
                      </div>
                    </div>

                    <textarea
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && typedAnswer.trim() && !cardAiGrading) {
                          e.preventDefault();
                          handleAiGradeCardText();
                        }
                      }}
                      rows={4}
                      placeholder="直接打下你記得的步驟、專有名詞、規範數值或口訣…（Ctrl+Enter 快速送 AI 批改）"
                      className="w-full px-3 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] focus:border-[var(--primary)] focus:outline-none text-sm text-[var(--fg)] leading-relaxed resize-y"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cardAiGrading || !typedAnswer.trim()}
                          onClick={handleAiGradeCardText}
                          className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs sm:text-sm font-bold disabled:opacity-45 cursor-pointer"
                        >
                          {cardAiGrading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                          {cardAiGrading ? 'AI 批改中…' : 'AI 批改默寫'}
                        </button>
                        {typedAnswer && (
                          <button
                            type="button"
                            onClick={() => setTypedAnswer('')}
                            className="px-2.5 py-1.5 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                          >
                            清空
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSplitPaneMode('type');
                          setScratchpadFullscreen(true);
                        }}
                        className="text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--primary)] cursor-pointer"
                      >
                        分割對照模式 ↗
                      </button>
                    </div>
                  </div>
                ) : showScratchpad ? (
                  <ScratchpadCanvas
                    resetKey={currentCard.id}
                    aiGrading={cardAiGrading}
                    onRequestAiGrade={handleAiGradeCard}
                    onToggleFullscreen={() => {
                      setShowScratchpad(false);
                      setSplitPaneMode('draw');
                      setScratchpadFullscreen(true);
                    }}
                    onClose={() => setShowScratchpad(false)}
                  />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTypedRecall(true)}
                      className="tap-scale flex-1 min-w-[165px] min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/50 hover:border-[var(--primary)] text-xs sm:text-sm font-bold text-[var(--primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Keyboard className="w-4 h-4" /> 打字默寫＋AI 批改
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSplitPaneMode('draw');
                        setScratchpadFullscreen(true);
                      }}
                      className="tap-scale flex-1 min-w-[165px] min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs sm:text-sm font-semibold text-[var(--fg)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <PenTool className="w-4 h-4 text-[var(--primary)]" /> 手寫／畫圖（分割）
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowScratchpad(true)}
                      className="tap-scale min-h-[42px] px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--fg)] inline-flex items-center justify-center cursor-pointer"
                    >
                      頁內手寫
                    </button>
                  </div>
                )}

                {(displayedCardGrade || cardAiGradeError) && (
                  <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/35 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-violet-300 flex-wrap">
                        <Sparkles className="w-4 h-4" />
                        AI 默寫批改
                        {displayedCardGrade ? `（${displayedCardGrade.providerLabel}）` : ''}
                        {displayedCardGrade?.gradedAt && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-700 dark:text-violet-300">
                            已存卡 {displayedCardGrade.gradedAt.slice(5, 10)}
                          </span>
                        )}
                        {cardMasteryAssess && typeof cardGradeScore === 'number' && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${cardMasteryAssess.badgeCls}`}>
                            {cardGradeScore}/25 分 · {cardMasteryAssess.label}
                          </span>
                        )}
                      </span>
                      {currentCard?.lastAiGrade && (
                        <button
                          type="button"
                          onClick={() => onUpdateCardVisual(currentCard.id, { lastAiGrade: null })}
                          className="text-xs text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                        >
                          清除紀錄
                        </button>
                      )}
                    </div>
                    {cardAiGradeError ? (
                      <div className="text-xs text-[var(--error)]">{cardAiGradeError}</div>
                    ) : (
                      displayedCardGrade && (
                        <>
                          <RichContent
                            content={displayedCardGrade.feedbackMarkdown}
                            className="text-sm leading-relaxed"
                          />
                          {cardMasteryAssess && (
                            <button
                              type="button"
                              onClick={() => {
                                onRateCard(currentCard.id, cardMasteryAssess.cardQuality);
                                setFlipped(false);
                                setCurrentCardId(null);
                              }}
                              className="tap-scale w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-bold cursor-pointer"
                            >
                              ✨ 套用 AI 判定「{cardMasteryAssess.cardQualityLabel}」（
                              {previewNextInterval(currentCard, cardMasteryAssess.cardQuality).label}
                              ）→ 下一張
                            </button>
                          )}
                        </>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>

            {!flipped ? (
              <div className="px-5 sm:px-7 pb-6">
                <button
                  onClick={() => setFlipped(true)}
                  className="tap-scale w-full min-h-[52px] py-3.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-fg)] text-base font-semibold cursor-pointer"
                >
                  翻開標準答案 / 解題 SOP
                </button>
              </div>
            ) : (
              <div className="card-reveal px-5 sm:px-7 py-5 bg-[var(--surface)] border-t border-[var(--border)] space-y-5">
                {currentCard.imageData && (
                  <div className="space-y-1.5">
                    <div
                      onClick={() => setZoomImg(currentCard.imageData!)}
                      className="relative inline-block max-w-full rounded-xl border border-[var(--border)] bg-white overflow-hidden cursor-zoom-in"
                      title="點擊放大檢視示意圖"
                    >
                      <img
                        src={currentCard.imageData}
                        alt="記憶示意圖"
                        className="max-h-80 object-contain"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/65 text-white text-[11px] font-semibold">
                        <ZoomIn className="w-3 h-3" /> 放大
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                      <span>✓ 記憶示意圖（已自動同步雲端）</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('確定移除這張卡片的示意圖嗎？')) {
                            onUpdateCardVisual(currentCard.id, { imageData: null });
                          }
                        }}
                        className="inline-flex items-center gap-0.5 text-[var(--error)] hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5 shrink-0" /> 移除圖
                      </button>
                    </div>
                  </div>
                )}

                <RichContent content={currentCard.back} className="text-base" />

                {/* Saved AI Plain-Language Visual Explanation */}
                {currentCard.visualExplain && (
                  <div className="p-4 rounded-2xl bg-amber-500/8 border border-amber-500/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                        <Lightbulb className="w-4 h-4" /> AI 白話畫面 ＋ 考場申論寫法（已自動存卡）
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() => handleGenerateVisualExplain(currentCard)}
                          className="inline-flex items-center gap-0.5 text-[11px] text-[var(--muted)] hover:text-[var(--primary)] cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> 重寫
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateCardVisual(currentCard.id, { visualExplain: null })}
                          className="text-[11px] text-[var(--error)] hover:underline cursor-pointer"
                        >
                          清除
                        </button>
                      </div>
                    </div>
                    <RichContent content={currentCard.visualExplain} className="text-sm sm:text-base" />
                  </div>
                )}

                <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
                  <div className="text-xs text-[var(--muted)]">評估回想程度（自動排程下次複習）：</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { q: 1 as const, label: '忘記', color: 'var(--error)' },
                        { q: 2 as const, label: '模糊', color: 'var(--warning)' },
                        { q: 3 as const, label: '記得', color: 'var(--primary)' },
                        { q: 4 as const, label: '秒殺', color: 'var(--success)' }
                      ]
                    ).map((opt) => (
                      <button
                        key={opt.q}
                        onClick={() => {
                          onRateCard(currentCard.id, opt.q);
                          setFlipped(false);
                          setCurrentCardId(null);
                        }}
                        className="tap-scale min-h-[56px] p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-center cursor-pointer"
                      >
                        <div className="text-sm font-bold" style={{ color: opt.color }}>
                          {opt.label}
                        </div>
                        <div className="text-xs text-[var(--muted)] mt-0.5">
                          {previewNextInterval(currentCard, opt.q).label}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋關鍵字（例：連續壁、誤差傳播）..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-[var(--fg)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onSyncStarterPack}
                className="tap-scale min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--card)] border border-[var(--primary)] text-sm font-semibold text-[var(--primary)] cursor-pointer"
              >
                📥 補齊施工／測量包
              </button>
              <button
                onClick={() => {
                  downloadMarkdownFile(
                    `技師破關卡片備份_${today}.md`,
                    exportCardsToObsidianMd(browseList)
                  );
                  onNotify('已匯出卡片為 Obsidian .md 檔！');
                }}
                className="tap-scale min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-sm font-medium cursor-pointer"
              >
                <Download className="w-4 h-4" /> 匯出 .md
              </button>
              {browseList.length > 0 && (
                <button
                  onClick={() => {
                    setSelectMode((v) => !v);
                    setSelectedIds(new Set());
                  }}
                  className={`tap-scale min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-medium cursor-pointer ${
                    selectMode
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                      : 'bg-[var(--card)] border-[var(--border)] text-[var(--fg)]'
                  }`}
                >
                  <CheckSquare className="w-4 h-4" /> {selectMode ? '取消多選' : '批次改科 / 刪除'}
                </button>
              )}
            </div>
          </div>

          {/* Multi-Select Batch Action Bar */}
          {selectMode && browseList.length > 0 && (
            <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => {
                    if (selectedIds.size === browseList.length) {
                      setSelectedIds(new Set());
                    } else {
                      setSelectedIds(new Set(browseList.map((c) => c.id)));
                    }
                  }}
                  className="text-sm font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                >
                  {selectedIds.size === browseList.length ? '取消全選' : `全選目前 ${browseList.length} 張`}
                </button>
                <span className="text-xs text-[var(--muted)]">已勾選 {selectedIds.size} 張</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <select
                    value={batchTargetSubject}
                    onChange={(e) => setBatchTargetSubject(e.target.value as SubjectId)}
                    className="px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-sm text-[var(--fg)]"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        移至：{s.name}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={selectedIds.size === 0}
                    onClick={() => {
                      const ids = Array.from(selectedIds);
                      onChangeCardsSubject(ids, batchTargetSubject);
                      setSelectedIds(new Set());
                      setSelectMode(false);
                    }}
                    className="tap-scale px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    批次改科 ({selectedIds.size})
                  </button>
                </div>

                <button
                  disabled={selectedIds.size === 0}
                  onClick={() => {
                    const ids = Array.from(selectedIds);
                    if (
                      window.confirm(
                        `確定要永久刪除已勾選的 ${ids.length} 張卡片嗎？此操作無法復原。`
                      )
                    ) {
                      onDeleteCardsBatch(ids);
                      setSelectedIds(new Set());
                      setSelectMode(false);
                    }
                  }}
                  className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--error)] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> 刪除 ({selectedIds.size})
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {browseList.map((c) => {
              const sub = getSubjectById(c.subjectId);
              const isChecked = selectedIds.has(c.id);
              const toggleCheck = () => {
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(c.id)) next.delete(c.id);
                  else next.add(c.id);
                  return next;
                });
              };
              return (
                <div
                  key={c.id}
                  onClick={selectMode ? toggleCheck : undefined}
                  className={`p-4 rounded-2xl bg-[var(--card)] border flex flex-col justify-between gap-3 transition ${
                    selectMode ? 'cursor-pointer' : ''
                  } ${
                    selectMode && isChecked
                      ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]'
                      : 'border-[var(--border)]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {selectMode && (
                          <span className="text-[var(--primary)] mr-0.5">
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[var(--primary)]" />
                            ) : (
                              <Square className="w-4 h-4 text-[var(--muted)]" />
                            )}
                          </span>
                        )}
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.accentHex }}
                        />
                        {selectMode ? (
                          <span className="text-sm font-bold">{sub.name}</span>
                        ) : (
                          <select
                            value={c.subjectId}
                            onChange={(e) =>
                              onChangeCardsSubject([c.id], e.target.value as SubjectId)
                            }
                            aria-label="修改卡片科目"
                            title="點擊直接更換科目"
                            className="px-2 py-0.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-bold text-[var(--fg)] cursor-pointer"
                          >
                            {SUBJECTS.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)]">
                          {CARD_TYPE_META[c.type]?.label}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--muted)]">
                        {!c.dueDate || c.dueDate <= today ? '今日到期' : c.dueDate}
                      </span>
                    </div>
                    {c.sourceRef && (
                      <div className="text-xs text-[var(--muted)] truncate">{c.sourceRef}</div>
                    )}
                    <RichContent
                      content={c.front.slice(0, 120) + (c.front.length > 120 ? '…' : '')}
                      className="text-sm"
                    />
                  </div>
                  {!selectMode && (
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        onClick={() => {
                          setSubView('study');
                          setOnlyDue(false);
                          setCurrentCardId(c.id);
                          setFlipped(false);
                        }}
                        className="text-sm font-semibold text-[var(--primary)] cursor-pointer"
                      >
                        單獨練習這張
                      </button>
                      <button
                        onClick={() => {
                          const titleSnippet = c.front.split('\n')[0].slice(0, 30);
                          if (window.confirm(`確定要刪除這張卡片嗎？\n「${titleSnippet}…」`)) {
                            onDeleteCard(c.id);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" /> 刪除
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Manual Card Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 safe-bottom max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">拍照記錯題 / 手動建卡</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">科目</label>
                <select
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value as SubjectId)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
                >
                  {activeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">類型</label>
                <select
                  value={draftType}
                  onChange={(e) => setDraftType(e.target.value as CardType)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
                >
                  {(Object.keys(CARD_TYPE_META) as CardType[]).map((k) => (
                    <option key={k} value={k}>
                      {CARD_TYPE_META[k].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">正面：題目或關鍵情境</label>
              <textarea
                rows={2}
                value={draftFront}
                onChange={(e) => setDraftFront(e.target.value)}
                placeholder="例：112年結分第2題 — 遇到支承沉陷的連續梁第一步要算什麼？"
                className="w-full p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">
                背面：解題 SOP ／ 關鍵公式（支援 $LaTeX$）
              </label>
              <textarea
                rows={3}
                value={draftBack}
                onChange={(e) => setDraftBack(e.target.value)}
                placeholder="寫下公式、步驟或易錯提醒..."
                className="w-full p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">GoodNotes 頁碼（選填）</label>
                <input
                  type="text"
                  value={draftGoodnotes}
                  onChange={(e) => setDraftGoodnotes(e.target.value)}
                  placeholder="例：RC錯題本 p.18"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--muted)] mb-1">附加截圖／照片</label>
                <label className="min-h-[44px] inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm font-medium cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  {draftImage ? '已選取圖片（更換）' : '選擇截圖 / 拍照'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>

            {draftImage && (
              <div className="flex items-start gap-2">
                <img src={draftImage} alt="預覽" className="max-h-24 rounded-lg border border-[var(--border)]" />
                <button
                  onClick={() => setDraftImage('')}
                  className="text-sm text-[var(--error)] hover:underline cursor-pointer"
                >
                  移除圖片
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs text-[var(--muted)]">錯因標籤（可複選）</div>
              <div className="flex flex-wrap gap-1.5">
                {ERROR_TAGS.map((tag) => {
                  const active = draftErrorTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setDraftErrorTags((prev) =>
                          prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-xs border cursor-pointer ${
                        active
                          ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                          : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowAddModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleSaveManual}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
              >
                儲存並排入複習
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pinned Split-Screen Recall Workspace for Memorization & Essay Flashcards */}
      {scratchpadFullscreen && currentCard && (
        <div
          className="fixed inset-0 z-50 bg-[var(--bg)] flex flex-col overflow-hidden"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)'
          }}
        >
          {/* Compact Top Bar */}
          <div className="px-3 sm:px-4 py-2 bg-[var(--surface)] border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: getSubjectById(currentCard.subjectId).accentHex }}
              />
              <span className="font-bold text-sm truncate">
                {getSubjectById(currentCard.subjectId).name}・{CARD_TYPE_META[currentCard.type].label}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setSplitLayout((l) => (l === 'vertical' ? 'horizontal' : 'vertical'))
                }
                className="tap-scale px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-bold text-[var(--fg)] cursor-pointer"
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

          {/* Split Panes */}
          <div
            className={`flex-1 min-h-0 flex gap-2 p-2 sm:p-3 overflow-hidden ${
              splitLayout === 'horizontal' ? 'flex-row' : 'flex-col'
            }`}
          >
            {/* Pane 1: Independent Scrollable Card Front + AI Grade + Standard Answer */}
            <div
              className={`rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-y-auto p-3.5 space-y-3 ${
                splitLayout === 'horizontal' ? 'w-[44%] h-full' : 'h-[40%] w-full'
              }`}
            >
              {currentCard.sourceRef && (
                <div className="text-[11px] text-[var(--muted)]">{currentCard.sourceRef}</div>
              )}
              <RichContent content={currentCard.front} className="text-sm sm:text-base" />

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setFlipped((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    flipped
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-[var(--surface)] border-emerald-600/50 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {flipped ? '✓ 隱藏標準答案' : '翻開標準答案核對'}
                </button>
                {currentCard.imageData && !flipped && (
                  <span className="text-[11px] text-[var(--muted)]">
                    🖼️ 已附圖解（翻開答案時顯示）
                  </span>
                )}
              </div>

              {(displayedCardGrade || cardAiGradeError) && (
                <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/35 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 dark:text-violet-300 flex-wrap">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI 默寫批改
                      {displayedCardGrade ? `（${displayedCardGrade.providerLabel}）` : ''}
                      {displayedCardGrade?.gradedAt && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/15">
                          已存卡
                        </span>
                      )}
                      {cardMasteryAssess && typeof cardGradeScore === 'number' && (
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${cardMasteryAssess.badgeCls}`}>
                          {cardGradeScore}/25 · {cardMasteryAssess.label}
                        </span>
                      )}
                    </span>
                    {currentCard?.lastAiGrade && (
                      <button
                        type="button"
                        onClick={() => onUpdateCardVisual(currentCard.id, { lastAiGrade: null })}
                        className="text-[11px] text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                      >
                        清除紀錄
                      </button>
                    )}
                  </div>
                  {cardAiGradeError ? (
                    <div className="text-xs text-[var(--error)]">{cardAiGradeError}</div>
                  ) : (
                    displayedCardGrade && (
                      <>
                        <RichContent
                          content={displayedCardGrade.feedbackMarkdown}
                          className="text-xs sm:text-sm leading-relaxed"
                        />
                        {cardMasteryAssess && (
                          <button
                            type="button"
                            onClick={() => {
                              onRateCard(currentCard.id, cardMasteryAssess.cardQuality);
                              setFlipped(false);
                              setCurrentCardId(null);
                              setScratchpadFullscreen(false);
                            }}
                            className="tap-scale w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-bold cursor-pointer"
                          >
                            ✨ 套用判定「{cardMasteryAssess.cardQualityLabel}」（
                            {previewNextInterval(currentCard, cardMasteryAssess.cardQuality).label}
                            ）→ 下一張
                          </button>
                        )}
                      </>
                    )
                  )}
                </div>
              )}

              {flipped && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-2">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    標準答案／考場得分重點
                  </div>
                  {currentCard.imageData && (
                    <div
                      onClick={() => setZoomImg(currentCard.imageData!)}
                      className="relative rounded-xl border border-[var(--border)] bg-white overflow-hidden cursor-zoom-in"
                    >
                      <img
                        src={currentCard.imageData}
                        alt="記憶示意圖"
                        className="w-full max-h-56 object-contain"
                      />
                      <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold">
                        <ZoomIn className="w-3 h-3" /> 放大
                      </span>
                    </div>
                  )}
                  <RichContent content={currentCard.back} className="text-xs sm:text-sm" />
                </div>
              )}
            </div>

            {/* Pane 2: Locked Full-Height Scratchpad or Typed Recall */}
            <div
              className={`min-h-0 flex flex-col gap-2 ${
                splitLayout === 'horizontal' ? 'w-[56%] h-full' : 'h-[60%] w-full'
              }`}
            >
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="inline-flex p-0.5 rounded-xl bg-[var(--card)] border border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setSplitPaneMode('type')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                      splitPaneMode === 'type'
                        ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                        : 'text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    <Keyboard className="w-3.5 h-3.5" /> 打字默寫
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitPaneMode('draw')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                      splitPaneMode === 'draw'
                        ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                        : 'text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" /> 手寫／畫圖
                  </button>
                </div>
                {splitPaneMode === 'type' && (
                  <div className="flex items-center gap-1.5">
                    {typedAnswer && (
                      <button
                        type="button"
                        onClick={() => setTypedAnswer('')}
                        className="px-2 py-1 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                      >
                        清空
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={cardAiGrading || !typedAnswer.trim()}
                      onClick={handleAiGradeCardText}
                      className="tap-scale inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                    >
                      {cardAiGrading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {cardAiGrading ? '批改中…' : 'AI 批改默寫'}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 min-h-0">
                {splitPaneMode === 'type' ? (
                  <textarea
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && typedAnswer.trim() && !cardAiGrading) {
                        e.preventDefault();
                        handleAiGradeCardText();
                      }
                    }}
                    placeholder="直接打下你記得的步驟、專有名詞、規範數值或口訣…&#10;（按 Ctrl+Enter 可直接送出 AI 批改；需要畫示意圖時可點上方「手寫／畫圖」）"
                    className="w-full h-full p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--border)] focus:border-[var(--primary)] focus:outline-none text-sm sm:text-base text-[var(--fg)] leading-relaxed resize-none"
                  />
                ) : (
                  <ScratchpadCanvas
                    resetKey={currentCard.id}
                    fillHeight
                    isFullscreen
                    aiGrading={cardAiGrading}
                    onRequestAiGrade={handleAiGradeCard}
                    onToggleFullscreen={() => setScratchpadFullscreen(false)}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {zoomImg && (
        <div
          onClick={() => setZoomImg(null)}
          className="fixed inset-0 z-[60] bg-black/90 flex flex-col items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomImg(null)}
            className="absolute top-4 right-4 p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="關閉放大"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImg}
            alt="示意圖放大檢視"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] object-contain rounded-xl bg-white shadow-2xl"
          />
          <div className="mt-2 text-xs text-white/75">點擊空白處關閉</div>
        </div>
      )}
    </div>
  );
};
