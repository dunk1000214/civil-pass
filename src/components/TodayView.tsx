import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  Zap
} from 'lucide-react';
import { getSubjectById, SUBJECTS } from '../data/subjects';
import { addDaysISO, todayISO } from '../lib/date';
import { PracticeMode, WorkbenchState } from '../types';

interface TodayViewProps {
  state: WorkbenchState;
  onLaunchStep1: () => void;
  onLaunchStep2: () => void;
  onLaunchStep3: (mode: PracticeMode) => void;
  onResolveParking: (id: string) => void;
  onGotoTab: (tab: 'subjects' | 'convert') => void;
  onOpenGuide: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  onLaunchStep1,
  onLaunchStep2,
  onLaunchStep3,
  onResolveParking,
  onGotoTab,
  onOpenGuide
}) => {
  const today = todayISO();
  const todayCount = state.activityLog[today] || 0;
  const goal = state.settings.dailyGoal || 3;
  const done = state.todayTasksDone;

  const activeSubjects = SUBJECTS.filter((s) => !state.exemptSubjects[s.id]);
  const targetTotal = activeSubjects.length * 60;
  const totalScore = activeSubjects.reduce((sum, s) => sum + Number(state.scores[s.id] || 0), 0);
  const avgScore = activeSubjects.length ? totalScore / activeSubjects.length : 0;
  const gapTotal = Math.max(0, targetTotal - totalScore);
  const rankedSubjects = [...activeSubjects]
    .map((s) => ({ ...s, score: Number(state.scores[s.id] || 0) }))
    .sort((a, b) => a.score - b.score);

  const openParking = state.conceptParkingLot.filter((p) => !p.resolved);
  const ratio = state.weeklyPracticeRatio;
  const ratioSum = Math.max(1, ratio.skeletonCount + ratio.fullCalcCount);
  const skelPct = Math.round((ratio.skeletonCount / ratioSum) * 100);
  const calcPct = ratio.skeletonCount + ratio.fullCalcCount === 0 ? 0 : 100 - skelPct;

  const heatDays = Array.from({ length: 28 }, (_, idx) => {
    const offset = 27 - idx;
    const iso = addDaysISO(today, -offset);
    return { iso, cnt: state.activityLog[iso] || 0, isToday: offset === 0 };
  });

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* First-time Day-1 Quick Entry Banner (shows softly when todayCount === 0) */}
      {todayCount === 0 && (
        <button
          onClick={onOpenGuide}
          className="tap-scale w-full p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--border)] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--surface)] flex items-center justify-center shrink-0 text-[var(--primary)]">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold">第一次打開？點我看「4 步驟上手路線」</div>
              <div className="text-xs text-[var(--muted)]">字太小可點右上角「A」直接放大字體</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[var(--muted)] shrink-0" />
        </button>
      )}

      {/* Daily Anti-Burnout 3-Step Interleaved Menu */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold">今日三步交錯菜單</h2>
            <p className="text-sm text-[var(--muted)] mt-0.5">
              太累時<strong className="text-[var(--fg)]">只做完 Step 1（3 分鐘）今天就過關！</strong>
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] tabular-nums font-medium">
            今日{' '}
            <strong className={todayCount >= goal ? 'text-[var(--success)]' : ''}>
              {todayCount} / {goal}
            </strong>
          </span>
        </div>

        <div className="space-y-3">
          {/* Step 1 */}
          <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-fg)]">
                  Step 1・3 分鐘必做
                </span>
                {done.quickWinCount >= 3 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
                    <CheckCircle2 className="w-4 h-4" /> 今日達標
                  </span>
                ) : (
                  <span className="text-xs text-[var(--muted)]">({done.quickWinCount}/3 張)</span>
                )}
              </div>
              <div className="text-base font-bold">施工法 ＋ 工程測量搶分包</div>
              <p className="text-sm text-[var(--muted)]">
                通勤、等小孩隨手刷 3 張，徹底告別背科與測量考前看不完。
              </p>
            </div>
            <button
              onClick={onLaunchStep1}
              className="tap-scale shrink-0 min-h-[46px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
            >
              開刷 3 分鐘 <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Step 2 */}
          <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)]">
                  Step 2・5 分鐘午休
                </span>
                {done.calcCardCount >= 2 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
                    <CheckCircle2 className="w-4 h-4" /> 已完成
                  </span>
                ) : (
                  <span className="text-xs text-[var(--muted)]">({done.calcCardCount}/2 張)</span>
                )}
              </div>
              <div className="text-base font-bold">必背公式/單位 ＋ 題型 SOP</div>
              <p className="text-sm text-[var(--muted)]">
                不動筆也能練「看到題型立刻反射公式與第一步」，維持長期記憶。
              </p>
            </div>
            <button
              onClick={onLaunchStep2}
              className="tap-scale shrink-0 min-h-[46px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-semibold cursor-pointer"
            >
              刷公式 / SOP <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Step 3 */}
          <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)]">
                Step 3・晚上有精神再做（70/30 法則）
              </span>
              <div className="text-base font-bold">GoodNotes 講義盲抽（優先後段）</div>
              <p className="text-sm text-[var(--muted)]">
                本週：速刷 <strong>{ratio.skeletonCount}</strong> 題 ({skelPct}%) ／ 實算{' '}
                <strong>{ratio.fullCalcCount}</strong> 題 ({calcPct}%)
              </p>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
              <button
                onClick={() => onLaunchStep3('skeleton')}
                className="tap-scale min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-semibold cursor-pointer"
              >
                <Zap className="w-4 h-4 text-[var(--warning)]" /> 10分速刷
              </button>
              <button
                onClick={() => onLaunchStep3('fullcalc')}
                className="tap-scale min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-semibold cursor-pointer"
              >
                <Calculator className="w-4 h-4 text-[var(--primary)]" /> 25分實算
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Stop-Loss Parking Lot + Subject Scores */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
          <div className="flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-[var(--warning)]" />
            <h3 className="text-base font-bold">10 分鐘觀念停損待補箱 ({openParking.length})</h3>
          </div>
          <p className="text-sm text-[var(--muted)]">
            卡超過 10 分鐘的疑問先丟這裡繼續推進，週末再一次問 NotebookLM。
          </p>

          {openParking.length === 0 ? (
            <div className="p-4 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center text-sm text-[var(--muted)]">
              目前沒有累積卡關觀念，保持穩定推進！
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {openParking.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {getSubjectById(item.subjectId).short}・{item.source}
                    </span>
                    <button
                      onClick={() => onResolveParking(item.id)}
                      className="text-sm text-[var(--success)] font-semibold hover:underline shrink-0 cursor-pointer"
                    >
                      ✓ 搞懂了
                    </button>
                  </div>
                  <p className="text-sm text-[var(--muted)]">{item.note}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">應考 {activeSubjects.length} 科落點總覽</h3>
            <button
              onClick={() => onGotoTab('subjects')}
              className="text-sm font-medium text-[var(--primary)] hover:underline cursor-pointer"
            >
              編輯分數
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[var(--muted)]">目前平均（目標 60.0）</div>
              <div className="text-2xl font-bold tabular-nums">
                {avgScore.toFixed(1)}{' '}
                <span className="text-xs font-normal text-[var(--muted)]">
                  分（差 {gapTotal} 分）
                </span>
              </div>
            </div>
            {rankedSubjects[0] && (
              <div className="text-right text-xs text-[var(--muted)]">
                優先拉分
                <div className="text-sm font-bold text-[var(--fg)]">{rankedSubjects[0].name}</div>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {rankedSubjects.map((sub) => (
              <div key={sub.id} className="flex items-center gap-2.5 text-sm">
                <span className="w-18 shrink-0 font-medium truncate">{sub.name}</span>
                <div className="relative flex-1 h-2.5 rounded-full bg-[var(--border)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, sub.score)}%`, backgroundColor: sub.accentHex }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[var(--fg)] opacity-45"
                    style={{ left: '60%' }}
                  />
                </div>
                <span className="w-12 text-right tabular-nums font-semibold">{sub.score}分</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 28-day Heatmap */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">近 28 天微習慣熱度圖</h3>
            <p className="text-xs text-[var(--muted)]">
              每天 {goal} 點（3 分鐘）就亮滿格，靠不斷線打敗倦怠。
            </p>
          </div>
          <button
            onClick={() => onGotoTab('convert')}
            className="inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline cursor-pointer"
          >
            <Sparkles className="w-4 h-4" /> 餵入新章節
          </button>
        </div>

        <div className="heatmap-grid">
          {heatDays.map((day) => {
            const bg =
              day.cnt === 0
                ? 'var(--surface)'
                : day.cnt >= goal
                  ? 'var(--success)'
                  : 'color-mix(in srgb, var(--success) 45%, var(--surface))';
            return (
              <div
                key={day.iso}
                title={`${day.iso}：完成 ${day.cnt} 點`}
                className={`h-8 rounded-lg flex items-center justify-center text-xs border ${
                  day.isToday ? 'border-[var(--primary)] font-bold' : 'border-transparent'
                }`}
                style={{
                  background: bg,
                  color: day.cnt >= goal ? '#ffffff' : 'var(--fg)'
                }}
              >
                {day.isToday ? '今' : ''}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
