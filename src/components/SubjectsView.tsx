import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Flame, Plus, Trash2 } from 'lucide-react';
import { getSubjectById, SUBJECTS } from '../data/subjects';
import { computeChapterWeaknessStats, getBossExamples } from '../lib/srs';
import { ExamScoreRecord, MasteryLevel, SubjectId, WorkbenchState } from '../types';

interface SubjectsViewProps {
  state: WorkbenchState;
  onUpdateScoreHistory: (nextHistory: ExamScoreRecord[]) => void;
  onToggleExempt: (subjectId: SubjectId, exempt: boolean) => void;
  onCycleMastery: (key: string) => void;
  onLaunchBossCram: () => void;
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
  onUpdateScoreHistory,
  onToggleExempt,
  onCycleMastery,
  onLaunchBossCram
}) => {
  const [expanded, setExpanded] = useState<SubjectId | null>('struct_design');
  const history: ExamScoreRecord[] =
    state.scoreHistory && state.scoreHistory.length > 0
      ? state.scoreHistory
      : [{ id: 'year_latest', label: '最近一次考績', scores: { ...state.scores } }];

  const [activeRecordId, setActiveRecordId] = useState<string>(history[0].id);
  const currentRecord = history.find((r) => r.id === activeRecordId) || history[0];

  const activeSubjects = SUBJECTS.filter((s) => !state.exemptSubjects[s.id]);
  const targetTotal = activeSubjects.length * 60;

  const getRecordScore = (rec: ExamScoreRecord, subId: SubjectId): number | null => {
    const val = rec.scores[subId];
    return typeof val === 'number' && !Number.isNaN(val) ? val : null;
  };

  const totalScore = activeSubjects.reduce(
    (sum, s) => sum + (getRecordScore(currentRecord, s.id) ?? 0),
    0
  );
  const avg = activeSubjects.length ? totalScore / activeSubjects.length : 0;
  const gap = Math.max(0, targetTotal - totalScore);

  const handleScoreInput = (subId: SubjectId, rawValue: string) => {
    // Allow deleting completely to empty; strip non-digits and leading zeros (no more "051")
    const digitsOnly = rawValue.replace(/\D/g, '');
    let nextVal: number | null = null;
    if (digitsOnly !== '') {
      const parsed = parseInt(digitsOnly, 10);
      nextVal = Math.min(100, Math.max(0, parsed));
    }
    const nextHistory = history.map((rec) =>
      rec.id === currentRecord.id
        ? { ...rec, scores: { ...rec.scores, [subId]: nextVal } }
        : rec
    );
    onUpdateScoreHistory(nextHistory);
  };

  const handleRenameRecord = (label: string) => {
    const nextHistory = history.map((rec) =>
      rec.id === currentRecord.id ? { ...rec, label } : rec
    );
    onUpdateScoreHistory(nextHistory);
  };

  const handleAddYear = () => {
    const defaultLabel = window.prompt(
      '請輸入要記錄的考試年度名稱（例：114年、113年、112年）：',
      `第 ${history.length + 1} 次考績`
    );
    if (!defaultLabel || !defaultLabel.trim()) return;
    const newRec: ExamScoreRecord = {
      id: `yr_${Date.now()}`,
      label: defaultLabel.trim(),
      scores: {
        struct_analysis: null,
        struct_design: null,
        geotech: null,
        surveying: null,
        construction: null,
        management: null
      }
    };
    onUpdateScoreHistory([...history, newRec]);
    setActiveRecordId(newRec.id);
  };

  const handleDeleteYear = (id: string) => {
    if (history.length <= 1) return;
    const target = history.find((r) => r.id === id);
    if (!window.confirm(`確定要刪除「${target?.label || '此筆'}」的成績紀錄嗎？`)) return;
    const next = history.filter((r) => r.id !== id);
    onUpdateScoreHistory(next);
    if (activeRecordId === id && next[0]) setActiveRecordId(next[0].id);
  };

  // Compute multi-year average per subject when >= 2 records exist
  const getMultiYearAvg = (subId: SubjectId): number | null => {
    const vals = history
      .map((r) => getRecordScore(r, subId))
      .filter((v): v is number => v !== null);
    if (vals.length < 2) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  return (
    <div className="space-y-5">
      {/* Multi-Year Scores & Exempt Toggle */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">歷年成績診斷與免試設定</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              建議記錄<strong>近 3 次</strong>成績（第一筆會作為首頁優先搶分依據），一眼看出長期偏弱的科目。
            </p>
          </div>
          <div className="flex items-center gap-4 text-right">
            <div>
              <div className="text-xs text-[var(--muted)]">本次 {activeSubjects.length} 科平均</div>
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

        {/* Year Switcher Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
          {history.map((rec, idx) => {
            const isSel = rec.id === currentRecord.id;
            return (
              <button
                key={rec.id}
                onClick={() => setActiveRecordId(rec.id)}
                className={`tap-scale px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  isSel
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                    : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
                }`}
              >
                {rec.label}
                {idx === 0 ? '（最新）' : ''}
              </button>
            );
          })}
          <button
            onClick={handleAddYear}
            className="tap-scale inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--card)] border border-dashed border-[var(--primary)] text-xs font-semibold text-[var(--primary)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 新增年度
          </button>
        </div>

        {/* Current Record Name Edit & Delete */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
            <span className="text-xs text-[var(--muted)] shrink-0">紀錄名稱：</span>
            <input
              type="text"
              value={currentRecord.label}
              onChange={(e) => handleRenameRecord(e.target.value)}
              placeholder="例：114年土木技師"
              className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)]"
            />
          </div>
          {history.length > 1 && (
            <button
              onClick={() => handleDeleteYear(currentRecord.id)}
              className="inline-flex items-center gap-1 text-xs text-[var(--error)] hover:underline cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" /> 刪除此年度
            </button>
          )}
        </div>

        {/* Subject Score Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SUBJECTS.map((sub) => {
            const isExempt = !!state.exemptSubjects[sub.id];
            const rawScore = getRecordScore(currentRecord, sub.id);
            const numericScore = rawScore ?? 0;
            const multiAvg = getMultiYearAvg(sub.id);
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
                    <span className="text-sm font-bold">{sub.name}</span>
                    {isExempt && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--muted)]">
                        已免試
                      </span>
                    )}
                    {!isExempt && multiAvg !== null && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)] text-[var(--muted)] tabular-nums">
                        歷年均 {multiAvg.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isExempt}
                      onChange={(e) => onToggleExempt(sub.id, e.target.checked)}
                      className="w-4 h-4 accent-[var(--primary)]"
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
                            width: `${Math.min(100, Math.max(0, numericScore))}%`,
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
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={3}
                          placeholder="--"
                          value={rawScore === null ? '' : String(rawScore)}
                          onChange={(e) => handleScoreInput(sub.id, e.target.value)}
                          className="w-16 px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-right text-sm font-bold tabular-nums"
                        />
                        <span className="text-xs text-[var(--muted)]">分</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span className="truncate">{sub.desc}</span>
                      <span className="shrink-0 ml-2">
                        {cardCount} 卡・{exCount} 盲測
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

        {/* Multi-Year Comparison Table (shown when user has >= 2 years) */}
        {history.length >= 2 && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-xs font-semibold text-[var(--muted)]">歷年分數對照一覽</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="py-2 pr-3 font-medium">科目</th>
                    {history.map((r) => (
                      <th key={r.id} className="py-2 px-2 text-right font-medium whitespace-nowrap">
                        {r.label}
                      </th>
                    ))}
                    <th className="py-2 pl-2 text-right font-semibold text-[var(--fg)] whitespace-nowrap">
                      歷年平均
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeSubjects.map((sub) => {
                    const mAvg = getMultiYearAvg(sub.id);
                    return (
                      <tr key={sub.id} className="border-b border-[var(--border-subtle)]">
                        <td className="py-2 pr-3 font-medium whitespace-nowrap">{sub.name}</td>
                        {history.map((r) => {
                          const v = getRecordScore(r, sub.id);
                          return (
                            <td key={r.id} className="py-2 px-2 text-right tabular-nums">
                              {v === null ? '—' : v}
                            </td>
                          );
                        })}
                        <td
                          className={`py-2 pl-2 text-right font-bold tabular-nums ${
                            mAvg !== null && mAvg < 50 ? 'text-[var(--warning)]' : ''
                          }`}
                        >
                          {mAvg === null ? '—' : mAvg.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Weak Chapter Heatmap & Top 20 Boss Cram */}
      {(() => {
        const chapterStats = computeChapterWeaknessStats(state.examples, state.exemptSubjects);
        const practicedChapters = chapterStats.filter((c) => c.practicedCount > 0);
        const bosses = getBossExamples(state.examples, state.exemptSubjects, 'all', 20);
        return (
          <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold inline-flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-rose-500" /> 弱點章節熱力圖 ＆ 考前大魔王（前 20 題）
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  自動根據盲測展開提示層數（第 3～4 層）與答錯次數統計，精準揪出最容易失分的章節與題目。
                </p>
              </div>
              <button
                type="button"
                onClick={onLaunchBossCram}
                disabled={bosses.length === 0}
                className="tap-scale min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Flame className="w-4 h-4" /> 立刻特訓大魔王 ({bosses.length}) <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {practicedChapters.length === 0 && bosses.length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-xs text-[var(--muted)] text-center">
                開始進行「盲測」刷題後，這裡會自動生成各章節的紅黃綠弱點熱力圖與前 20 題大魔王排行！
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Chapter Heatmap */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--muted)]">各章節實戰弱點熱力</div>
                  {practicedChapters.slice(0, 8).map((ch) => {
                    const sub = getSubjectById(ch.subjectId);
                    const barColor =
                      ch.weaknessRate >= 60
                        ? '#e11d48'
                        : ch.weaknessRate >= 30
                          ? '#d97706'
                          : '#059669';
                    const tagText =
                      ch.weaknessRate >= 60
                        ? '高風險'
                        : ch.weaknessRate >= 30
                          ? '需加強'
                          : '穩定';
                    return (
                      <div
                        key={ch.key}
                        className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold truncate">
                            <span className="text-[var(--muted)] mr-1">[{sub.short}]</span>
                            {ch.chapter}
                          </span>
                          <span
                            className="shrink-0 font-bold tabular-nums"
                            style={{ color: barColor }}
                          >
                            {tagText} {ch.weaknessRate}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--border)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(8, ch.weaknessRate)}%`,
                              backgroundColor: barColor
                            }}
                          />
                        </div>
                        <div className="text-[11px] text-[var(--muted)] flex items-center justify-between">
                          <span>
                            已測 {ch.practicedCount}/{ch.totalCount} 題・卡關 {ch.stuckCount} 題
                          </span>
                          <span>均開提示 {ch.avgHintLevel.toFixed(1)} 層</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Top Bosses List */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--muted)]">
                    大魔王排行（最常卡第 3～4 層或答錯）
                  </div>
                  {bosses.length === 0 ? (
                    <div className="p-3 rounded-xl bg-[var(--surface)] text-xs text-[var(--muted)]">
                      太強了！目前沒有卡關的大魔王題目。
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
                      {bosses.slice(0, 10).map((ex, idx) => (
                        <div
                          key={ex.id}
                          className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate">
                              <span className="text-rose-500 font-bold mr-1.5">#{idx + 1}</span>
                              {ex.exampleLabel}{' '}
                              <span className="font-normal text-[var(--muted)]">({ex.pageRef})</span>
                            </div>
                            <div className="text-[11px] text-[var(--muted)] truncate">
                              {getSubjectById(ex.subjectId).short}・{ex.typeTitle.split('：')[0]}
                              {ex.personalNote ? `｜📝 ${ex.personalNote}` : ''}
                            </div>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold tabular-nums">
                            {ex.struggleCount ? `卡 ${ex.struggleCount} 次` : `開 ${ex.lastHintLevel || 3} 層`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* High-Yield Syllabus Tree */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold">應考科目高頻章節掌握度</h2>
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
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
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
