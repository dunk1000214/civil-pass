import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { SUBJECTS } from '../data/subjects';
import { MasteryLevel, SubjectId, WorkbenchState } from '../types';

interface SubjectsViewProps {
  state: WorkbenchState;
  onUpdateScore: (subjectId: SubjectId, score: number) => void;
  onToggleExempt: (subjectId: SubjectId, exempt: boolean) => void;
  onCycleMastery: (key: string) => void;
}

const MASTERY_LABELS: Record<MasteryLevel, string> = {
  0: '生疏',
  1: '略懂',
  2: '熟練'
};

const MASTERY_COLORS: Record<MasteryLevel, string> = {
  0: 'var(--error)',
  1: 'var(--warning)',
  2: 'var(--success)'
};

export const SubjectsView: React.FC<SubjectsViewProps> = ({
  state,
  onUpdateScore,
  onToggleExempt,
  onCycleMastery
}) => {
  const [expanded, setExpanded] = useState<SubjectId | null>('struct_design');

  const activeSubjects = SUBJECTS.filter((s) => !state.exemptSubjects[s.id]);
  const targetTotal = activeSubjects.length * 60;
  const totalScore = activeSubjects.reduce((sum, s) => sum + Number(state.scores[s.id] || 0), 0);
  const avg = activeSubjects.length ? totalScore / activeSubjects.length : 0;
  const gap = Math.max(0, targetTotal - totalScore);

  return (
    <div className="space-y-5">
      {/* Scores & Exempt Toggle */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">應考科目診斷與免試設定</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              勾選「免試」後會自動從每日菜單、閃卡與平均計算中排除（預設營建管理免試，共考 {activeSubjects.length}{' '}
              科、目標總分 {targetTotal} 分）。
            </p>
          </div>
          <div className="flex items-center gap-4 text-right">
            <div>
              <div className="text-xs text-[var(--muted)]">{activeSubjects.length} 科平均</div>
              <div
                className={`text-xl font-bold tabular-nums ${
                  avg >= 60 ? 'text-[var(--success)]' : 'text-[var(--primary)]'
                }`}
              >
                {avg.toFixed(1)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--muted)]">距 {targetTotal} 分</div>
              <div className="text-xl font-bold tabular-nums">
                {gap === 0 ? '已達標' : `-${gap}`}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SUBJECTS.map((sub) => {
            const isExempt = !!state.exemptSubjects[sub.id];
            const score = Number(state.scores[sub.id] || 0);
            const cardCount = state.cards.filter((c) => c.subjectId === sub.id).length;
            const exCount = state.examples.filter((e) => e.subjectId === sub.id).length;

            return (
              <div
                key={sub.id}
                className={`p-3.5 rounded-xl border space-y-2.5 transition ${
                  isExempt
                    ? 'bg-[var(--bg)] border-[var(--border-subtle)] opacity-65'
                    : 'bg-[var(--surface)] border-[var(--border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.accentHex }}
                    />
                    <span className="text-sm font-semibold">{sub.name}</span>
                    {isExempt && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--muted)]">
                        已免試
                      </span>
                    )}
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isExempt}
                      onChange={(e) => onToggleExempt(sub.id, e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    免試
                  </label>
                </div>

                {!isExempt ? (
                  <>
                    <div className="flex items-center gap-3">
                      <div className="relative flex-1 h-2.5 rounded-full bg-[var(--border)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(0, score))}%`,
                            backgroundColor: sub.accentHex
                          }}
                        />
                        <div
                          title="60 分及格線"
                          className="absolute top-0 bottom-0 w-0.5 bg-[var(--fg)] opacity-55"
                          style={{ left: '60%' }}
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={score}
                          onChange={(e) =>
                            onUpdateScore(
                              sub.id,
                              Math.min(100, Math.max(0, Number(e.target.value) || 0))
                            )
                          }
                          className="w-16 px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] text-right text-sm font-semibold tabular-nums"
                        />
                        <span className="text-xs text-[var(--muted)]">分</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span>{sub.desc}</span>
                      <span>
                        {cardCount} 卡・{exCount} 盲測題
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[var(--muted)]">
                    此科已排除在每日菜單、閃卡提醒與平均計算外。
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* High-Yield Syllabus Tree */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">應考科目高頻章節掌握度</h2>
          <p className="text-xs text-[var(--muted)]">
            點擊右側標籤切換「生疏 → 略懂 → 熟練」，一眼揪出哪些後段章節還沒餵進 NotebookLM。
          </p>
        </div>

        <div className="space-y-2.5">
          {activeSubjects.map((sub) => {
            const isOpen = expanded === sub.id;
            const levels = sub.chapters.map((ch) => state.chapterMastery[`${sub.id}::${ch}`] || 0);
            const pct = Math.round(
              (levels.reduce<number>((sum, lv) => sum + (lv === 2 ? 1 : lv === 1 ? 0.5 : 0), 0) /
                sub.chapters.length) *
                100
            );

            return (
              <div
                key={sub.id}
                className="rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-hidden"
              >
                <button
                  onClick={() => setExpanded(isOpen ? null : sub.id)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.accentHex }}
                    />
                    <span className="text-sm font-semibold">{sub.name}</span>
                    <span className="text-xs text-[var(--muted)] hidden sm:inline">{sub.desc}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-xs text-[var(--muted)]">
                    <span className="tabular-nums">掌握度 {pct}%</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)] space-y-2">
                    {sub.chapters.map((ch, idx) => {
                      const key = `${sub.id}::${ch}`;
                      const lv = (state.chapterMastery[key] || 0) as MasteryLevel;
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)]"
                        >
                          <span className="text-xs sm:text-sm">
                            <span className="text-[var(--muted)] mr-1.5">{idx + 1}.</span>
                            {ch}
                          </span>
                          <button
                            onClick={() => onCycleMastery(key)}
                            className="shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--card)] border border-[var(--border)] cursor-pointer"
                            style={{ color: MASTERY_COLORS[lv] }}
                          >
                            {MASTERY_LABELS[lv]}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
