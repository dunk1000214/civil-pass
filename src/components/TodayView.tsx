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
import { CompanionArtwork, EvolutionGalleryModal } from './CompanionArt';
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

  const companionRoute = normalizeCompanionRoute(state.settings.companionStyle);
  const companion = getCompanionStatus(
    gamification.xp,
    streak,
    todayCount,
    goal,
    gamification.freezes,
    companionRoute
  );

  const [homeMode, setHomeMode] = useState<'base' | 'study'>('base');
  const [showGallery, setShowGallery] = useState(false);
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

  const handleDigimonTap = () => {
    setTapCry(getTapBattleCry(companionRoute, companion.stage, companion.mood));
  };

  const questDetails = bounties.map((b) => {
    if (b.id === 'card') {
      return {
        ...b,
        xpTag: '+15 XP',
        effect: '解除 LOW⚡ 低電量警報，立刻幫夥伴回血充能',
        actionLabel: '去刷 1 張',
        onAction: () => onLaunchStep1()
      };
    }
    if (b.id === 'blind') {
      return {
        ...b,
        xpTag: '+25 XP',
        effect: '注入實戰數據，大幅推進下一階段進化條',
        actionLabel: '去盲測',
        onAction: () => onLaunchStep3('skeleton')
      };
    }
    return {
      ...b,
      xpTag: '額外 +30 XP',
      effect: '開啟金色 ✨ MAX 覺醒光環，穩保連勝火苗！',
      actionLabel: '看菜單',
      onAction: () => {
        setHomeMode('study');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
  });

  return (
    <div className="space-y-4 sm:space-y-5">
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
          <span>{companionRoute === 'knight' ? '🛡️' : '🐺'}</span>
          <span>夥伴養成基地</span>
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
          {/* 1. Dedicated Digimon Companion Base Card (Hero First-Glance!) */}
          <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
            {/* Top Bar: Route Switcher + Gallery */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center rounded-xl bg-[var(--surface)] border border-[var(--border)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onPatchSettings({ companionStyle: 'wolf' });
                    setTapCry(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition ${
                    companionRoute === 'wolf'
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  🐺 蒼狼戰系
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPatchSettings({ companionStyle: 'knight' });
                    setTapCry(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition ${
                    companionRoute === 'knight'
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  🛡️ 皇家聖騎
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowGallery(true)}
                className="tap-scale inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--primary)] cursor-pointer shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" /> 進化圖鑑
              </button>
            </div>

            {/* Center-Stage Animated Digimon + Status */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <CompanionArtwork
                style={companionRoute}
                stage={companion.stage}
                mood={companion.mood}
                freezes={gamification.freezes}
                size="lg"
                interactive
                onInteract={handleDigimonTap}
              />

              <div className="flex-1 w-full min-w-0 space-y-2.5 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-fg)]">
                    {companion.rankLabel}
                  </span>
                  <span className="text-lg font-extrabold tracking-tight">{companion.name}</span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)]">
                    {companion.moodBadge}
                  </span>
                </div>

                <div className="flex items-center justify-center sm:justify-start gap-3 flex-wrap text-xs text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    <Flame className="w-3.5 h-3.5" /> 連續 {streak} 天
                  </span>
                  <span
                    className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400 tabular-nums"
                    title={`免死金牌：忙碌漏簽時自動保住連勝！每連勝 5 天補送 1 張（上限 2 張），再連勝 ${daysToNextShield} 天送下 1 張`}
                  >
                    <Shield className="w-3.5 h-3.5" /> {gamification.freezes}/2 護盾（再 {daysToNextShield} 天+1）
                  </span>
                  {gamification.bossesDefeated > 0 && (
                    <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                      <Award className="w-3.5 h-3.5" /> {gamification.bossesDefeated} 魔王
                    </span>
                  )}
                </div>

                {/* Speech Bubble */}
                <div
                  className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm leading-relaxed border text-left transition-colors ${
                    tapCry
                      ? 'bg-cyan-500/10 border-cyan-500/40 text-[var(--fg)] font-medium'
                      : companion.mood === 'starving' || companion.mood === 'hungry'
                        ? 'bg-amber-500/10 border-amber-500/35 text-amber-900 dark:text-amber-200'
                        : companion.mood === 'thriving'
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-900 dark:text-emerald-200'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--fg)]'
                  }`}
                >
                  {tapCry ? tapCry : `「${companion.speech}」`}
                </div>

                {/* Next Evolution Preview Bar with Locked Silhouette */}
                <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center gap-3 text-left">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums flex-wrap">
                      <span className="font-semibold text-[var(--fg)]">
                        Lv.{levelInfo.level} {levelInfo.title} · {companion.xp} XP
                      </span>
                      <span className="text-[var(--primary)] font-bold">
                        {companion.nextRankLabel
                          ? `距進化「${companion.nextRankLabel}」差 ${companion.xpToNext} XP`
                          : '🏆 已進化至究極體滿級！'}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--border)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all duration-500"
                        style={{ width: `${Math.max(4, companion.stageProgressPct)}%` }}
                      />
                    </div>
                  </div>
                  {companion.nextRankLabel && (
                    <button
                      type="button"
                      onClick={() => setShowGallery(true)}
                      className="shrink-0 flex flex-col items-center gap-0.5 cursor-pointer"
                      title="點擊查看進化圖鑑"
                    >
                      <CompanionArtwork
                        style={companionRoute}
                        stage={companion.stage + 1}
                        mood="happy"
                        size="sm"
                        lockedSilhouette
                      />
                      <span className="text-[10px] font-semibold text-[var(--muted)]">
                        下階：{companion.nextRankLabel}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Explicit Quest List: What completing each quest does to your Digimon! */}
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold">
                  今日養成任務（{bountiesDoneCount}/3 完成）
                </div>
                <span className="text-[11px] text-[var(--muted)]">
                  完成任務直接幫夥伴充能＆進化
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
                  ? '開始 30 秒熱身題・幫夥伴充能！'
                  : '進入今日讀書菜單繼續養成'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* 2. Reality Exam Countdown Card (Cleanly below the Digimon Base) */}
          <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap text-xs text-[var(--muted)]">
                  <Clock className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />
                  <span>
                    距離考試{' '}
                    <strong className="text-[var(--fg)] tabular-nums">{reality.daysLeft}</strong> 天（僅{' '}
                    {reality.weeksLeft} 週）
                  </span>
                  <span className="opacity-45">·</span>
                  <span>扣掉育兒／雜事折損 {reality.bufferPct}%</span>
                </div>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums text-[var(--fg)]">
                    實戰僅剩 {reality.netHours} 小時
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-bold tabular-nums ${urgencyBadgeCls}`}
                  >
                    {reality.activeSubjectCount} 科平均每科 {reality.hoursPerSubject}h
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowHoursEditor((v) => !v)}
                className="tap-scale shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                title="微調你的平日／假日真實讀書時數"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {showHoursEditor ? '收合' : '調時數'}
              </button>
            </div>

            <div className="space-y-1">
              <div className="h-2 rounded-full bg-[var(--border)] overflow-hidden">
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
              <p className="text-xs text-[var(--muted)] leading-relaxed">{reality.wakeUpLine}</p>
            </div>

            {showHoursEditor && (
              <div className="pt-2.5 border-t border-[var(--border)] grid grid-cols-3 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--muted)]">平日每晚(h)</span>
                  <select
                    value={reality.weekdayHours}
                    onChange={(e) =>
                      onPatchSettings({ weekdayStudyHours: parseFloat(e.target.value) })
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-semibold tabular-nums"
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
                    className="w-full px-2 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-semibold tabular-nums"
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
                    className="w-full px-2 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-semibold tabular-nums"
                  >
                    {[0, 10, 15, 20, 25, 30, 40].map((v) => (
                      <option key={v} value={v}>
                        {v}%
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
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
        currentStage={companion.stage}
        currentXp={companion.xp}
        route={companionRoute}
        onChangeRoute={(nextRoute) => {
          onPatchSettings({ companionStyle: nextRoute });
          setTapCry(null);
        }}
        onClose={() => setShowGallery(false)}
      />
    </div>
  );
};
