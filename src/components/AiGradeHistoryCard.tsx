import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FileText, History, Sparkles, ZoomIn } from 'lucide-react';
import {
  extractScoreOutOf25,
  getMasteryAssessment,
  MasteryAssessment
} from '../lib/aiGradeHandwriting';
import { SavedAiGrade } from '../types';
import { RichContent } from './RichContent';

interface AiGradeHistoryCardProps {
  /** Unique ID of the current question or flashcard */
  itemKey: string;
  /** Title label, e.g. "AI 手寫草稿批改" or "AI 默寫批改" */
  title: string;
  /** Saved history array (newest first) */
  history?: SavedAiGrade[];
  /** Legacy fallback single record */
  lastGrade?: SavedAiGrade;
  /** Current error message if grading failed */
  error?: string | null;
  /** Compact mode for split-screen left pane */
  compact?: boolean;
  /** Label for the one-tap mastery apply button */
  getApplyButtonLabel?: (assess: MasteryAssessment, score: number) => string;
  onApplyMastery?: (assess: MasteryAssessment) => void;
  /** Optional "save memo" action (used by PracticeView) */
  onSaveMemo?: (memoSuggestion: string) => void;
  /** Clear all saved AI grade history for this item */
  onClearHistory?: () => void;
  /** Optional image zoom callback for handwritten draft thumbnail */
  onZoomImage?: (src: string) => void;
}

export const AiGradeHistoryCard: React.FC<AiGradeHistoryCardProps> = ({
  itemKey,
  title,
  history,
  lastGrade,
  error,
  compact = false,
  getApplyButtonLabel,
  onApplyMastery,
  onSaveMemo,
  onClearHistory,
  onZoomImage
}) => {
  // Normalize history list (newest first)
  const records: SavedAiGrade[] =
    history && history.length > 0 ? history : lastGrade ? [lastGrade] : [];

  const latestAt = records[0]?.gradedAt || '';
  const prevItemRef = useRef<string>(itemKey);
  const prevLatestAtRef = useRef<string>(latestAt);

  // Anti-spoiler default: collapsed when opening an item that already has old history!
  const [expanded, setExpanded] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [showMyAnswer, setShowMyAnswer] = useState<boolean>(false);

  useEffect(() => {
    if (prevItemRef.current !== itemKey) {
      // Switched to a different question/card -> collapse old history so it doesn't spoil!
      prevItemRef.current = itemKey;
      prevLatestAtRef.current = latestAt;
      setExpanded(false);
      setActiveIdx(0);
      setShowMyAnswer(false);
    } else if (latestAt && latestAt !== prevLatestAtRef.current) {
      // A brand-new AI grade just arrived for THIS item -> auto-open to show result!
      prevLatestAtRef.current = latestAt;
      setExpanded(true);
      setActiveIdx(0);
      setShowMyAnswer(false);
    }
  }, [itemKey, latestAt]);

  if (records.length === 0 && !error) return null;

  const safeIdx = Math.min(activeIdx, Math.max(0, records.length - 1));
  const selected = records[safeIdx] || null;
  const selectedScore =
    selected?.scoreOutOf25 ?? (selected ? extractScoreOutOf25(selected.feedbackMarkdown) : undefined);
  const assess = getMasteryAssessment(selectedScore);

  // Build chronological score progression string (oldest -> newest), e.g. "12 → 19 → 23/25 分"
  const scoreTrail = [...records]
    .reverse()
    .map((r) => r.scoreOutOf25 ?? extractScoreOutOf25(r.feedbackMarkdown))
    .filter((s): s is number => typeof s === 'number');

  const latestScore =
    records[0]?.scoreOutOf25 ??
    (records[0] ? extractScoreOutOf25(records[0].feedbackMarkdown) : undefined);
  const latestAssess = getMasteryAssessment(latestScore);

  // Collapsed anti-spoiler summary bar (still shows error immediately if any)
  if (!expanded && !error && records.length > 0) {
    return (
      <div className="px-3 py-2.5 rounded-xl bg-violet-500/8 border border-violet-500/30 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap text-xs min-w-0">
          <History className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
          <span className="font-bold text-violet-700 dark:text-violet-300">
            歷次 AI 批改（共 {records.length} 次）
          </span>
          {scoreTrail.length > 0 && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)] text-[var(--fg)] tabular-nums">
              {scoreTrail.join(' → ')}/25 分
            </span>
          )}
          {latestAssess && (
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${latestAssess.badgeCls}`}>
              最新：{latestAssess.label}
            </span>
          )}
          <span className="text-[11px] text-[var(--muted)]">（已收合防爆雷，重寫後按 AI 批改會自動新增第 {records.length + 1} 次）</span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="tap-scale shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 text-white text-[11px] font-bold cursor-pointer"
        >
          查看紀錄 <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      } rounded-xl bg-violet-500/10 border border-violet-500/35`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className={`inline-flex items-center gap-1.5 font-bold text-violet-700 dark:text-violet-300 flex-wrap ${
            compact ? 'text-[11px]' : 'text-xs'
          }`}
        >
          <Sparkles className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          {title}
          {selected ? `（${selected.providerLabel}）` : ''}
          {assess && typeof selectedScore === 'number' && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${assess.badgeCls}`}>
              {selectedScore}/25 分 · {assess.label}
            </span>
          )}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {records.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              收合 <ChevronUp className="w-3.5 h-3.5" />
            </button>
          )}
          {records.length > 0 && onClearHistory && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`確定清除這題全部 ${records.length} 筆 AI 批改紀錄嗎？`)) {
                  onClearHistory();
                }
              }}
              className="text-[11px] text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
            >
              清除全部
            </button>
          )}
        </div>
      </div>

      {/* Multi-Attempt Switcher Tabs */}
      {records.length > 1 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          {records.map((rec, idx) => {
            const attemptNum = records.length - idx;
            const sc = rec.scoreOutOf25 ?? extractScoreOutOf25(rec.feedbackMarkdown);
            const active = idx === safeIdx;
            return (
              <button
                key={`${rec.gradedAt}-${idx}`}
                type="button"
                onClick={() => {
                  setActiveIdx(idx);
                  setShowMyAnswer(false);
                }}
                className={`tap-scale px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition tabular-nums ${
                  active
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-[var(--card)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--fg)]'
                }`}
              >
                第 {attemptNum} 次{idx === 0 ? '（最新）' : ''}
                {typeof sc === 'number' ? ` · ${sc}/25` : ''}
                {rec.gradedAt ? ` (${rec.gradedAt.slice(5, 10)})` : ''}
              </button>
            );
          })}
        </div>
      )}

      {error && <div className="text-xs text-[var(--error)]">{error}</div>}

      {selected && (
        <>
          {/* Saved User Answer Preview (Typed or Compact Handwritten Thumbnail) */}
          {(selected.userAnswerText || selected.userAnswerImage) && (
            <div className="rounded-xl bg-[var(--card)]/85 border border-[var(--border)] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowMyAnswer((v) => !v)}
                className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-[var(--primary)]" />
                  {showMyAnswer ? '隱藏我當時的作答' : '查看我當時的作答（對照進步）'}
                </span>
                {showMyAnswer ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {showMyAnswer && (
                <div className="px-3 pb-2.5 pt-1 border-t border-[var(--border)] space-y-2">
                  {selected.userAnswerText && (
                    <pre className="whitespace-pre-wrap font-sans text-xs text-[var(--fg)] leading-relaxed">
                      {selected.userAnswerText}
                    </pre>
                  )}
                  {selected.userAnswerImage && (
                    <div
                      onClick={() => onZoomImage?.(selected.userAnswerImage!)}
                      className={`relative inline-block max-w-full rounded-lg border border-[var(--border)] bg-white overflow-hidden ${
                        onZoomImage ? 'cursor-zoom-in' : ''
                      }`}
                    >
                      <img
                        src={selected.userAnswerImage}
                        alt="當時手寫作答"
                        className="max-h-56 object-contain"
                      />
                      {onZoomImage && (
                        <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold">
                          <ZoomIn className="w-3 h-3" /> 放大
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* AI Grading Markdown */}
          <RichContent
            content={selected.feedbackMarkdown}
            className={compact ? 'text-xs sm:text-sm leading-relaxed' : 'text-sm leading-relaxed'}
          />

          {/* Action Buttons (only show mastery apply on the latest attempt, or any attempt) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {assess && typeof selectedScore === 'number' && onApplyMastery && (
              <button
                type="button"
                onClick={() => onApplyMastery(assess)}
                className={`tap-scale inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] font-bold cursor-pointer ${
                  compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
                }`}
              >
                ✨{' '}
                {getApplyButtonLabel
                  ? getApplyButtonLabel(assess, selectedScore)
                  : assess.shortAction}
              </button>
            )}
            {selected.memoSuggestion && onSaveMemo && (
              <button
                type="button"
                onClick={() => onSaveMemo(selected.memoSuggestion!)}
                className={`tap-scale inline-flex items-center gap-1 rounded-xl bg-violet-600 text-white font-bold cursor-pointer ${
                  compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
                }`}
              >
                📌 {compact ? '存成防呆備忘' : '一鍵存進防呆備忘'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
