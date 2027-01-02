import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calculator,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  HelpCircle,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Zap
} from 'lucide-react';
import { getSubjectById, SUBJECTS } from '../data/subjects';
import { buildVisualSearchUrls } from '../lib/aiExplain';
import {
  computeRealityCountdown,
  getCompanionStatus,
  getTapBattleCry,
  normalizeCompanionRoute
} from '../lib/companion';
import { addDaysISO, todayISO } from '../lib/date';
import {
  computeStreakWithFreezes,
  createDefaultGamification,
  getDailyBounties,
  getLevelInfo
} from '../lib/gamification';
import { PracticeMode, StudyCard, UserSettings, WorkbenchState } from '../types';
import { CompanionArtwork, CompanionZoomModal, EvolutionGalleryModal } from './CompanionArt';
import { RichContent } from './RichContent';

interface TodayViewProps {
  state: WorkbenchState;
  onPatchSettings: (patch: Partial<UserSettings>) => void;
  onRateWarmupCard: (cardId: string, quality: 1 | 2 | 3 | 4) => void;
  onLaunchStep1: () => void;
  onLaunchStep2: () => void;
  onLaunchStep3: (mode: PracticeMode) => void;
  onResolveParking: (id: string) => void;
  onGotoTab: (tab: 'subjects' | 'convert') => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  onPatchSettings,
  onRateWarmupCard,
  onLaunchStep1,
  onLaunchStep2,
  onLaunchStep3,
  onResolveParking,
  onGotoTab
}) => {
  const today = todayISO();
  const todayCount = state.activityLog[today] || 0;
  const goal = state.settings.dailyGoal || 3;
  const done = state.todayTasksDone;

  const gamification = state.gamification || createDefaultGamification();
  const levelInfo = getLevelInfo(gamification.xp);
  const streak = computeStreakWithFreezes(state.activityLog, gamification.frozenDates);
  const frozenSet = useMemo(() => new Set(gamification.frozenDates || []), [gamification.frozenDates]);
  const bounties = getDailyBounties(state);
  const bountiesDoneCount = bounties.filter((b) => b.done).length;

  const todayBlindDone = done.date === today ? done.blindExCount : 0;
  const todayCardDone =
    done.date === today ? done.quickWinCount + done.calcCardCount : 0;

  const wolfXp =
    typeof gamification.wolfXp === 'number'
      ? gamification.wolfXp
      : Math.floor((gamification.xp || 0) / 2);
  const knightXp =
    typeof gamification.knightXp === 'number'
      ? gamification.knightXp
      : (gamification.xp || 0) - wolfXp;

  const wolfCompanion = getCompanionStatus(
    wolfXp,
    streak,
    todayBlindDone > 0 ? Math.max(todayBlindDone, todayCount >= goal ? goal : 1) : 0,
    goal,
    gamification.freezes,
    'wolf'
  );
  const knightCompanion = getCompanionStatus(
    knightXp,
    streak,
    todayCardDone > 0 ? Math.max(todayCardDone, todayCount >= goal ? goal : 1) : 0,
    goal,
    gamification.freezes,
    'knight'
  );

  const [homeMode, setHomeMode] = useState<'base' | 'study'>('base');
  const [galleryRoute, setGalleryRoute] = useState<'wolf' | 'knight'>('wolf');
  const [showGallery, setShowGallery] = useState(false);
  const [zoomPartnerRoute, setZoomPartnerRoute] = useState<'wolf' | 'knight' | null>(null);
  const [showHoursEditor, setShowHoursEditor] = useState(false);
  const [tapCry, setTapCry] = useState<string | null>(null);

  // Pick a lightweight 30-second warm-up card right on the home screen (zero navigation friction!)
  const [warmupSkip, setWarmupSkip] = useState<number>(0);
  const [warmupFlipped, setWarmupFlipped] = useState<boolean>(false);

  const warmupCandidates = useMemo(() => {
    const activeCards = state.cards.filter((c) => !state.exemptSubjects[c.subjectId]);
    const due = activeCards.filter((c) => !c.dueDate || c.dueDate <= today);
    const pool = due.length > 0 ? due : activeCards;
    // Prefer lightweight quick_win / construction / surveying / formula cards first
    const quick = pool.filter(
      (c) =>
        c.subjectId === 'construction' ||
        c.subjectId === 'surveying' ||
        c.type === 'quick_win' ||
        c.type === 'formula'
    );
    return quick.length > 0 ? quick : pool;
  }, [state.cards, state.exemptSubjects, today]);

  const warmupCard: StudyCard | null =
    warmupCandidates.length > 0
      ? warmupCandidates[warmupSkip % warmupCandidates.length]
      : null;

  const activeSubjects = SUBJECTS.filter((s) => !state.exemptSubjects[s.id]);
  const reality = useMemo(
    () => computeRealityCountdown(state.settings, activeSubjects.length),
    [state.settings, activeSubjects.length]
  );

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
    return {
      iso,
      cnt: state.activityLog[iso] || 0,
      isFrozen: frozenSet.has(iso) && (state.activityLog[iso] || 0) === 0,
      isToday: offset === 0
    };
  });

  const daysToNextShield = 5 - (streak % 5 || 0);
  const urgencyBadgeCls =
    reality.urgency === 'critical'
      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40'
      : reality.urgency === 'tight'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
        : 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/35';

  const questDetails = bounties.map((b) => {
    if (b.id === 'card') {
      return {
        ...b,
        xpTag: '🛡️ 聖騎 +15 XP',
        effect: '解除皇家聖騎 LOW⚡ 低電量警報，累積背科／測量進化能量',
        actionLabel: '刷閃卡',
        onAction: () => onLaunchStep1()
      };
    }
    if (b.id === 'blind') {
      return {
        ...b,
        xpTag: '🐺 蒼狼 +25 XP',
        effect: '解除蒼狼戰系低電量，注入計算實戰數據推進進化條',
        actionLabel: '去盲測',
        onAction: () => onLaunchStep3('skeleton')
      };
    }
    return {
      ...b,
      xpTag: '🐺＋🛡️ 各 +15 XP',
      effect: '雙夥伴同步觸發金色 ✨ MAX 光環，穩保連勝火苗！',
      actionLabel: '看菜單',
      onAction: () => {
        setHomeMode('study');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
  });

  const dualPartners = [
    {
      route: 'wolf' as const,
      icon: '🐺',
      roleLabel: '計算盲測專精',
      status: wolfCompanion,
      fedToday: todayBlindDone > 0,
      todayCountText: todayBlindDone > 0 ? `今日已盲測 ${todayBlindDone} 題` : '今日還沒盲測',
      feedBtnLabel: '🎯 盲測餵蒼狼',
      onFeed: () => onLaunchStep3('skeleton')
    },
    {
      route: 'knight' as const,
      icon: '🛡️',
      roleLabel: '閃卡／施工／測量專精',
      status: knightCompanion,
      fedToday: todayCardDone > 0,
      todayCountText: todayCardDone > 0 ? `今日已刷 ${todayCardDone} 張卡` : '今日還沒刷卡',
      feedBtnLabel: '⚡ 刷卡餵聖騎',
      onFeed: () => onLaunchStep1()
    }
  ];

  const realityBannerTone =
    reality.urgency === 'critical'
      ? 'bg-gradient-to-r from-rose-500/12 via-[var(--card)] to-amber-500/10 border-rose-500/45'
      : reality.urgency === 'tight'
        ? 'bg-gradient-to-r from-amber-500/12 via-[var(--card)] to-orange-500/8 border-amber-500/45'
        : 'bg-gradient-to-r from-sky-500/10 via-[var(--card)] to-emerald-500/8 border-[var(--primary)]/35';

  const realityAccentText =
    reality.urgency === 'critical'
      ? 'text-rose-600 dark:text-rose-400'
      : reality.urgency === 'tight'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-[var(--primary)]';

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Top Pinned Reality Exam Countdown Strip — High-Visibility & Ultra-Compact */}
      <section className={`px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl border shadow-xs space-y-1.5 ${realityBannerTone}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 flex-wrap min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--muted)]">
              <Clock className={`w-3.5 h-3.5 shrink-0 ${realityAccentText}`} />
              實戰僅剩
            </span>
            <span className={`text-xl sm:text-2xl font-black tracking-tight leading-none tabular-nums ${realityAccentText}`}>
              {reality.netHours}h
            </span>
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full border tabular-nums ${urgencyBadgeCls}`}
            >
              每科 {reality.hoursPerSubject}h
            </span>
            <span className="text-[11px] text-[var(--muted)] tabular-nums">
              {reality.weeksLeft}週
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowHoursEditor((v) => !v)}
            className="tap-scale shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--card)]/90 border border-[var(--border)] hover:border-[var(--primary)] text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            title="微調你的平日／假日真實讀書時數"
          >
            <SlidersHorizontal className="w-3 h-3" />
            {showHoursEditor ? '收合' : '調時數'}
          </button>
        </div>

        <div className="h-1.5 rounded-full bg-[var(--border)]/80 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              reality.urgency === 'critical'
                ? 'bg-rose-500'
                : reality.urgency === 'tight'
                  ? 'bg-amber-500'
                  : 'bg-[var(--primary)]'
            }`}
            style={{ width: `${Math.max(6, reality.sufficiencyPct)}%` }}
          />
        </div>

        <p className="text-[11px] font-medium text-[var(--fg)]/80 leading-snug">
          {reality.wakeUpLine}
        </p>

        {showHoursEditor && (
          <div className="pt-2 border-t border-[var(--border)] space-y-1.5 text-xs">
            <div className="text-[11px] text-[var(--muted)] tabular-nums">
              距考 {reality.daysLeft} 天 · {reality.activeSubjectCount} 科計算 · 已扣雜事折損 {reality.bufferPct}%
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--muted)]">平日每晚(h)</span>
                <select
                  value={reality.weekdayHours}
                  onChange={(e) =>
                    onPatchSettings({ weekdayStudyHours: parseFloat(e.target.value) })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] font-semibold tabular-nums"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3].map((v) => (
                    <option key={v} value={v}>
                      {v} 小時
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--muted)]">假日每天(h)</span>
                <select
                  value={reality.weekendHours}
                  onChange={(e) =>
                    onPatchSettings({ weekendStudyHours: parseFloat(e.target.value) })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] font-semibold tabular-nums"
                >
                  {[0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4].map((v) => (
                    <option key={v} value={v}>
                      {v} 小時
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--muted)]">雜事/累倒折損</span>
                <select
                  value={reality.bufferPct}
                  onChange={(e) =>
                    onPatchSettings({ studyBufferPct: parseInt(e.target.value, 10) })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] font-semibold tabular-nums"
                >
                  {[0, 10, 15, 20, 25, 30, 40].map((v) => (
                    <option key={v} value={v}>
                      {v}%
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Top Mode Switcher: Dedicated Companion Base (Default) vs Today's Study Menu */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--card)] border border-[var(--border)]">
        <button
          type="button"
          onClick={() => setHomeMode('base')}
          className={`tap-scale min-h-[42px] rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            homeMode === 'base'
              ? 'bg-[var(--primary)] text-[var(--primary-fg)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--fg)]'
          }`}
        >
          <span>🐺🛡️</span>
          <span>雙夥伴基地</span>
          {bountiesDoneCount < 3 && (
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                homeMode === 'base'
                  ? 'bg-white/20 text-current'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              }`}
            >
              {bountiesDoneCount}/3
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setHomeMode('study')}
          className={`tap-scale min-h-[42px] rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            homeMode === 'study'
              ? 'bg-[var(--primary)] text-[var(--primary-fg)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--fg)]'
          }`}
        >
          <span>📚</span>
          <span>今日讀書菜單</span>
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
              homeMode === 'study'
                ? 'bg-white/20 text-current'
                : 'bg-[var(--surface)] text-[var(--muted)]'
            }`}
          >
            {todayCount}/{goal}
          </span>
        </button>
      </div>

      {homeMode === 'base' ? (
        <>
          {/* 1. Dedicated Dual-Track Digimon Companion Base Card */}
          <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
            {/* Shared Engineer Status Header */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-bold px-2.5 py-1 rounded-full bg-[var(--primary)] text-[var(--primary-fg)]">
                  Lv.{levelInfo.level} {levelInfo.title}
                </span>
                <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  <Flame className="w-3.5 h-3.5" /> 連續 {streak} 天
                </span>
                <span
                  className="inline-flex items-center gap-0.5 font-semibold text-sky-600 dark:text-sky-400 tabular-nums"
                  title={`免死金牌：忙碌漏簽時自動保住連勝！每連勝 5 天補送 1 張（上限 2 張），再連勝 ${daysToNextShield} 天送下 1 張`}
                >
                  <Shield className="w-3.5 h-3.5" /> {gamification.freezes}/2 護盾
                </span>
                {gamification.bossesDefeated > 0 && (
                  <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                    <Award className="w-3.5 h-3.5" /> {gamification.bossesDefeated} 魔王
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowGallery(true)}
                className="tap-scale inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--primary)] cursor-pointer shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" /> 雙軌圖鑑
              </button>
            </div>

            {/* Dual-Track Living Partners Side-by-Side (文武雙修防偏科!) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {dualPartners.map((p) => (
                <div
                  key={p.route}
                  className={`p-3.5 rounded-2xl border space-y-3 transition ${
                    p.fedToday
                      ? 'bg-[var(--surface)]/75 border-cyan-500/35'
                      : 'bg-[var(--surface)] border-amber-500/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)]">
                      {p.icon} {p.roleLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setZoomPartnerRoute(p.route)}
                        className="text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--primary)] cursor-pointer"
                      >
                        🔍 放大
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGalleryRoute(p.route);
                          setShowGallery(true);
                        }}
                        className="text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        圖鑑 →
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <CompanionArtwork
                      style={p.route}
                      stage={p.status.stage}
                      mood={p.status.mood}
                      freezes={gamification.freezes}
                      size="md"
                      interactive
                      ambientLife
                      onInteract={() =>
                        setTapCry(getTapBattleCry(p.route, p.status.stage, p.status.mood))
                      }
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-fg)]">
                          {p.status.rankLabel}
                        </span>
                        <span className="text-sm font-extrabold truncate">{p.status.name}</span>
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          p.fedToday
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {p.fedToday ? `✓ ${p.todayCountText}` : `⚡ ${p.todayCountText}`}
                      </div>

                      {/* Partner Independent XP Progress */}
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] text-[var(--muted)] tabular-nums">
                          <span className="font-bold text-[var(--fg)]">{p.status.xp} XP</span>
                          <span>
                            {p.status.nextRankLabel
                              ? `距「${p.status.nextRankLabel}」差 ${p.status.xpToNext}`
                              : '🏆 究極體滿級'}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--border)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              p.route === 'wolf'
                                ? 'bg-gradient-to-r from-sky-500 to-cyan-400'
                                : 'bg-gradient-to-r from-amber-500 to-yellow-400'
                            }`}
                            style={{ width: `${Math.max(4, p.status.stageProgressPct)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={p.onFeed}
                    className={`tap-scale w-full min-h-[38px] py-1.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition ${
                      p.fedToday
                        ? 'bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--fg)]'
                        : 'bg-[var(--primary)] text-[var(--primary-fg)] hover:bg-[var(--primary-hover)]'
                    }`}
                  >
                    {p.feedBtnLabel}
                  </button>
                </div>
              ))}
            </div>

            {/* Interactive Tap Battle-Cry / Balance Tip Banner */}
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs leading-relaxed border transition-colors ${
                tapCry
                  ? 'bg-cyan-500/10 border-cyan-500/40 text-[var(--fg)] font-medium'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
              }`}
            >
              {tapCry ? (
                tapCry
              ) : todayBlindDone === 0 && todayCardDone === 0 ? (
                <span>
                  💡 <strong>文武雙修模式啟動</strong>：刷計算盲測養 <strong>🐺 蒼狼</strong>、刷閃卡養 <strong>🛡️ 聖騎</strong>！點任一隻角色還能觸發互動必殺技喔。
                </span>
              ) : todayBlindDone > 0 && todayCardDone === 0 ? (
                <span>
                  ⚖️ <strong>🐺 蒼狼已經吃飽啦！</strong>順手刷 1 張施工／測量閃卡，別讓旁邊的 <strong>🛡️ 皇家聖騎</strong> 餓肚子！
                </span>
              ) : todayCardDone > 0 && todayBlindDone === 0 ? (
                <span>
                  ⚖️ <strong>🛡️ 皇家聖騎元氣滿滿！</strong>晚上有精神時盲測 1 題骨架，幫 <strong>🐺 蒼狼戰系</strong> 也補點經驗值！
                </span>
              ) : (
                <span>
                  ✨ <strong>太強了！今天文武雙修都餵到了！</strong>雙夥伴同步進化中，繼續保持這個節奏穩穩上榜 🎉
                </span>
              )}
            </div>

            {/* Explicit Quest List: What completing each quest does to your Digimon! */}
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold">
                  今日養成任務（{bountiesDoneCount}/3 完成）
                </div>
                <span className="text-[11px] text-[var(--muted)]">
                  完成 3/3 雙夥伴各送 +15 XP
                </span>
              </div>

              <div className="space-y-2">
                {questDetails.map((q) => (
                  <div
                    key={q.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition ${
                      q.done
                        ? 'bg-emerald-500/8 border-emerald-500/35'
                        : 'bg-[var(--surface)] border-[var(--border)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {q.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--muted)] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-sm font-bold ${
                              q.done ? 'line-through text-emerald-700 dark:text-emerald-300' : ''
                            }`}
                          >
                            {q.label}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--muted)]">
                            {q.progressText}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {q.xpTag}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--muted)] leading-snug">
                          → {q.effect}
                        </div>
                      </div>
                    </div>

                    {!q.done && (
                      <button
                        type="button"
                        onClick={q.onAction}
                        className="tap-scale shrink-0 px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-bold cursor-pointer"
                      >
                        {q.actionLabel}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Primary Launch CTA into Today's Study Menu */}
              <button
                type="button"
                onClick={() => {
                  setHomeMode('study');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="tap-scale w-full min-h-[48px] py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-fg)] text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                {todayCount === 0
                  ? '開始 30 秒熱身題・立刻啟動雙軌養成！'
                  : '進入今日讀書菜單繼續養成'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        </>
      ) : (
        <>

      {/* 2. Zero-Friction 30-Second Warm-Up Card (Immediate action right on home screen!) */}
      {warmupCard && (
        <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border-2 border-[var(--primary)]/35 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-fg)] shrink-0">
                <Zap className="w-3.5 h-3.5" /> 30 秒開門熱身題
              </span>
              <span className="text-xs font-semibold text-[var(--muted)] truncate">
                {getSubjectById(warmupCard.subjectId).name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setWarmupFlipped(false);
                setWarmupSkip((n) => n + 1);
              }}
              className="inline-flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--primary)] cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" /> 換一題
            </button>
          </div>

          <div
            onClick={() => !warmupFlipped && setWarmupFlipped(true)}
            className={`p-3.5 sm:p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-3 ${
              !warmupFlipped ? 'cursor-pointer hover:border-[var(--primary)] transition' : ''
            }`}
          >
            <RichContent content={warmupCard.front} className="text-sm sm:text-base font-medium" />

            {warmupCard.imageData && (
              <img
                src={warmupCard.imageData}
                alt="現場示意圖"
                className="max-h-48 rounded-xl border border-[var(--border)] bg-white object-contain"
              />
            )}

            {!warmupFlipped ? (
              <button
                type="button"
                onClick={() => setWarmupFlipped(true)}
                className="tap-scale w-full min-h-[42px] py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
              >
                想一下答案 → 點我看解答（順手保連勝！）
              </button>
            ) : (
              <div className="card-reveal pt-3 border-t border-[var(--border)] space-y-3">
                <RichContent content={warmupCard.back} className="text-sm sm:text-base" />

                {warmupCard.visualExplain && (
                  <div className="p-3 rounded-xl bg-amber-500/8 border border-amber-500/30 space-y-1">
                    <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      💡 AI 白話畫面 ＋ 考場申論寫法
                    </div>
                    <RichContent content={warmupCard.visualExplain} className="text-xs sm:text-sm" />
                  </div>
                )}

                {(() => {
                  const { googleImagesUrl, youtubeUrl } = buildVisualSearchUrls(warmupCard);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <a
                        href={googleImagesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] font-semibold"
                      >
                        🖼️ 看現場圖
                      </a>
                      <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:border-rose-500 font-semibold"
                      >
                        🎬 看 3D 動畫
                      </a>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onRateWarmupCard(warmupCard.id, 2);
                      setWarmupFlipped(false);
                      setWarmupSkip((n) => n + 1);
                    }}
                    className="tap-scale min-h-[44px] py-2 px-3 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--warning)] text-xs sm:text-sm font-bold text-[var(--warning)] cursor-pointer"
                  >
                    有點忘・明天再來 (+10 XP)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRateWarmupCard(warmupCard.id, 3);
                      setWarmupFlipped(false);
                      setWarmupSkip((n) => n + 1);
                    }}
                    className="tap-scale min-h-[44px] py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    ✓ 記住了！下一題 (+15 XP)
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 3. Daily Anti-Burnout 3-Step Interleaved Menu */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold">今日三步交錯菜單</h2>
            <p className="text-sm text-[var(--muted)] mt-0.5">
              太累時<strong className="text-[var(--fg)]">做完上面熱身題或 Step 1 就過關！</strong>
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
              每天 {goal} 點（3 分鐘）就亮滿格；🛡️ 藍格代表免死金牌自動幫你擋掉斷簽。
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
            const bg = day.isFrozen
              ? '#0284c7'
              : day.cnt === 0
                ? 'var(--surface)'
                : day.cnt >= goal
                  ? 'var(--success)'
                  : 'color-mix(in srgb, var(--success) 45%, var(--surface))';
            return (
              <div
                key={day.iso}
                title={day.isFrozen ? `${day.iso}：🛡️ 免死金牌守護連勝` : `${day.iso}：完成 ${day.cnt} 點`}
                className={`h-8 rounded-lg flex items-center justify-center text-xs border ${
                  day.isToday ? 'border-[var(--primary)] font-bold' : 'border-transparent'
                }`}
                style={{
                  background: bg,
                  color: day.cnt >= goal || day.isFrozen ? '#ffffff' : 'var(--fg)'
                }}
              >
                {day.isFrozen ? '🛡️' : day.isToday ? '今' : ''}
              </div>
            );
          })}
        </div>
      </section>
        </>
      )}

      <EvolutionGalleryModal
        open={showGallery}
        wolfXp={wolfXp}
        knightXp={knightXp}
        route={galleryRoute}
        onChangeRoute={(nextRoute) => setGalleryRoute(nextRoute)}
        onClose={() => setShowGallery(false)}
      />

      {zoomPartnerRoute && (() => {
        const zp = dualPartners.find((p) => p.route === zoomPartnerRoute);
        if (!zp) return null;
        return (
          <CompanionZoomModal
            open
            route={zp.route}
            stage={zp.status.stage}
            mood={zp.status.mood}
            freezes={gamification.freezes}
            xp={zp.status.xp}
            nextRankLabel={zp.status.nextRankLabel}
            xpToNext={zp.status.xpToNext}
            battleCry={tapCry || undefined}
            onInteract={() =>
              setTapCry(getTapBattleCry(zp.route, zp.status.stage, zp.status.mood))
            }
            onClose={() => setZoomPartnerRoute(null)}
          />
        );
      })()}
    </div>
  );
};
