import React, { useEffect, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Clock,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Unlock,
  Zap
} from 'lucide-react';
import { getSubjectById, SUBJECTS } from '../data/subjects';
import { pickSmartExample } from '../lib/srs';
import { ExampleStatus, PracticeMode, SubjectId, WorkbenchState } from '../types';
import { RichContent } from './RichContent';

interface PracticeViewProps {
  state: WorkbenchState;
  initialMode: PracticeMode;
  onRateExample: (exampleId: string, status: ExampleStatus, mode: PracticeMode) => void;
  onOpenStopLoss: (subjectId: SubjectId, source: string, afterCallback?: () => void) => void;
  onGotoConvert: () => void;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  state,
  initialMode,
  onRateExample,
  onOpenStopLoss,
  onGotoConvert
}) => {
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [activeId, setActiveId] = useState<string | null>(() => {
    const picked = pickSmartExample(state.examples, state.exemptSubjects, 'all', null, true);
    return picked ? picked.id : null;
  });
  const [hintLevel, setHintLevel] = useState<number>(0);

  // Pacing timer
  const defaultSeconds = mode === 'skeleton' ? 10 * 60 : 25 * 60;
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultSeconds);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  useEffect(() => {
    setMode(initialMode);
    setTimerRunning(false);
    setSecondsLeft(initialMode === 'skeleton' ? 10 * 60 : 25 * 60);
  }, [initialMode]);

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
  const pool = state.examples.filter(
    (ex) =>
      !state.exemptSubjects[ex.subjectId] &&
      (subjectFilter === 'all' || ex.subjectId === subjectFilter)
  );

  const activeEx = pool.find((ex) => ex.id === activeId) || pool[0] || null;

  const handleModeSwitch = (nextMode: PracticeMode) => {
    setMode(nextMode);
    setTimerRunning(false);
    setSecondsLeft(nextMode === 'skeleton' ? 10 * 60 : 25 * 60);
  };

  const handleDrawNext = (nextSubjectFilter: SubjectId | 'all' = subjectFilter) => {
    const picked = pickSmartExample(
      state.examples,
      state.exemptSubjects,
      nextSubjectFilter,
      activeEx ? activeEx.id : null,
      true
    );
    setActiveId(picked ? picked.id : null);
    setHintLevel(0);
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
      {/* Mode Switch + Filter + Timer Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => handleModeSwitch('skeleton')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                isSkel
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                  : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" /> 步驟速刷（10分・不按計算機）
            </button>
            <button
              onClick={() => handleModeSwitch('fullcalc')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                !isSkel
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                  : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" /> 實算到底（25分・按計算機驗單位）
            </button>
          </div>
          <div className="text-xs text-[var(--muted)]">
            本週 70/30 比例：速刷 {skelPct}% ／ 實算 {calcPct}%
            {ratio.skeletonCount >= 3 && calcPct < 25 && (
              <span className="text-[var(--warning)] font-medium ml-1">（週末記得實算 1 題）</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={subjectFilter}
              onChange={(e) => {
                const v = e.target.value as SubjectId | 'all';
                setSubjectFilter(v);
                handleDrawNext(v);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg)]"
            >
              <option value="all">全部應考科目 ({state.examples.filter((x) => !state.exemptSubjects[x.subjectId]).length} 題)</option>
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({state.examples.filter((x) => x.subjectId === s.id).length} 題)
                </option>
              ))}
            </select>

            <button
              onClick={() => handleDrawNext()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-medium transition cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" /> 隨機盲抽下一題（優先後段）
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border ${
                secondsLeft === 0 ? 'border-[var(--error)] text-[var(--error)]' : 'border-[var(--border)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {formatClock(secondsLeft)}
            </span>
            <button
              onClick={() => setTimerRunning((r) => !r)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {timerRunning ? '暫停' : '計時'}
            </button>
            <button
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(defaultSeconds);
              }}
              className="p-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              title="重置計時器"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {!activeEx ? (
        <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--border)] text-center space-y-3">
          <div className="text-sm font-semibold">此科目尚未匯入講義例題</div>
          <p className="text-xs text-[var(--muted)]">
            到「一貼全自動轉化箱」貼上 NotebookLM 筆記，系統就會自動把所有【例題】與講義頁碼拆成盲測題！
          </p>
          <button
            onClick={onGotoConvert}
            className="px-4 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
          >
            前往匯入 NotebookLM 筆記
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Main Practice Stage */}
          <div className="lg:col-span-2 rounded-2xl bg-[var(--card)] border border-[var(--border)] overflow-hidden">
            <div className="px-4 sm:px-5 py-3 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: getSubjectById(activeEx.subjectId).accentHex }}
                />
                <span className="text-xs font-semibold">{getSubjectById(activeEx.subjectId).name}</span>
                <span className="text-xs text-[var(--muted)]">{activeEx.chapter.split('：')[0]}</span>
                {activeEx.typeIndex > activeEx.totalTypes / 2 && (
                  <span className="text-xs px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--primary)]">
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
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:border-[var(--warning)] text-[var(--warning)] font-medium cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" /> 卡超 10 分鐘・停損跳題
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              {/* No-spoiler GoodNotes pointer */}
              <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
                <div className="text-xs font-medium text-[var(--primary)]">
                  {isSkel
                    ? '⚡ 步驟速刷模式：翻開 GoodNotes 遮住解答，只需寫出「題型判斷 ＋ 公式參數代換 ＋ 步驟骨架」，免按計算機！'
                    : '🧮 實算到底模式：翻開 GoodNotes 遮住解答，請實際按計算機算到最終數值，特別核對單位換算！'}
                </div>
                <div className="flex flex-wrap items-baseline gap-2.5 pt-1">
                  <span className="text-xl font-bold tracking-tight">{activeEx.exampleLabel}</span>
                  <span className="text-sm font-semibold px-2.5 py-0.5 rounded-md bg-[var(--primary)] text-[var(--primary-fg)]">
                    講義頁碼：{activeEx.pageRef}
                  </span>
                </div>
              </div>

              {/* 4-Layer Progressive Hints + Final Answer Check */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--muted)]">
                  卡住時依序剝開提示（避免直接偷看整份解答）：
                </div>

                {[
                  {
                    lv: 1,
                    btn: '第 1 層提示：這題屬於哪種題型與解題方向？',
                    label: '第 1 層・題型與解題方向',
                    content: activeEx.hint1Direction,
                    accent: 'var(--primary)'
                  },
                  {
                    lv: 2,
                    btn: '第 2 層提示：本題型「必背公式與參數單位」速查',
                    label: '第 2 層・必背公式與參數單位',
                    content: activeEx.hint2Formulas,
                    accent: 'var(--primary)'
                  },
                  {
                    lv: 3,
                    btn: '第 3 層提示：標準解題步驟 (SOP) 骨架',
                    label: '第 3 層・標準解題步驟 (SOP)',
                    content: activeEx.hint3Sop,
                    accent: 'var(--primary)'
                  },
                  {
                    lv: 4,
                    btn: '第 4 層提示：考場易錯地雷與正負號檢核',
                    label: '第 4 層・考場避雷檢核',
                    content: activeEx.hint4Trap,
                    accent: 'var(--warning)'
                  },
                  {
                    lv: 5,
                    btn: '寫完了！核對題目簡述與最終答案',
                    label: '題目簡述與最終答案核對',
                    content: activeEx.summaryAndAnswer,
                    accent: 'var(--success)'
                  }
                ].map((h) => (
                  <div key={h.lv} className="rounded-xl border border-[var(--border)] overflow-hidden">
                    {hintLevel >= h.lv ? (
                      <div className="card-reveal p-3.5 bg-[var(--surface)] space-y-1.5">
                        <div className="text-xs font-semibold" style={{ color: h.accent }}>
                          {h.label}
                        </div>
                        <RichContent content={h.content} className="text-xs sm:text-sm" />
                      </div>
                    ) : (
                      <button
                        onClick={() => setHintLevel((prev) => Math.max(prev, h.lv))}
                        className="w-full px-4 py-2.5 text-left text-xs font-medium hover:bg-[var(--surface)] transition flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {h.lv === 5 ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                          )}
                          {h.btn}
                        </span>
                        <span className="text-[var(--muted)] shrink-0">展開</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Self-Rating */}
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                <div className="text-xs text-[var(--muted)]">
                  記錄本次「{isSkel ? '步驟速刷' : '實算到底'}」結果（自動調整下次盲抽權重）：
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => {
                      onRateExample(activeEx.id, 'stuck', mode);
                      handleDrawNext();
                    }}
                    className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--error)] transition text-center cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[var(--error)]">還是卡住</div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">下次優先重抽</div>
                  </button>
                  <button
                    onClick={() => {
                      onRateExample(activeEx.id, 'hinted', mode);
                      handleDrawNext();
                    }}
                    className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--warning)] transition text-center cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[var(--warning)]">靠提示寫出</div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">過幾天重測</div>
                  </button>
                  <button
                    onClick={() => {
                      onRateExample(activeEx.id, 'mastered', mode);
                      handleDrawNext();
                    }}
                    className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--success)] transition text-center cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[var(--success)]">獨立掌握</div>
                    <div className="text-xs text-[var(--muted)] mt-0.5">移出盲抽池</div>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Side Pool List */}
          <div className="rounded-2xl bg-[var(--card)] border border-[var(--border)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold">講義盲測題庫 ({pool.length} 題)</h3>
              <span className="text-xs text-[var(--muted)]">點題直接切換</span>
            </div>
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
              {pool.map((ex) => {
                const isSel = ex.id === activeEx.id;
                const dotColor =
                  ex.status === 'mastered'
                    ? 'var(--success)'
                    : ex.status === 'stuck'
                      ? 'var(--error)'
                      : ex.status === 'hinted'
                        ? 'var(--warning)'
                        : 'var(--muted)';
                return (
                  <button
                    key={ex.id}
                    onClick={() => {
                      setActiveId(ex.id);
                      setHintLevel(0);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                      isSel
                        ? 'bg-[var(--surface)] border-[var(--primary)]'
                        : 'bg-[var(--bg)] border-[var(--border-subtle)] hover:border-[var(--border)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {ex.exampleLabel}{' '}
                        <span className="text-[var(--muted)]">{ex.pageRef}</span>
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate">
                        {getSubjectById(ex.subjectId).short}・{ex.typeTitle.split('：')[0]}
                      </div>
                    </div>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
