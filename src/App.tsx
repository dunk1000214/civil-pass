import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  Cloud,
  CloudOff,
  Crosshair,
  Flame,
  Layers,
  Loader2,
  Settings,
  Sparkles
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { CelebrationEvent, CelebrationOverlay } from './components/CelebrationOverlay';
import { CloudSyncModal } from './components/CloudSyncModal';
import { ConvertView } from './components/ConvertView';
import { GuideModal } from './components/GuideModal';
import { BatchImageAttachment, PdfCropperModal } from './components/PdfCropperModal';
import { PracticeView } from './components/PracticeView';
import { ReviewView } from './components/ReviewView';
import { SettingsModal } from './components/SettingsModal';
import { StopLossModal } from './components/StopLossModal';
import { SubjectsView } from './components/SubjectsView';
import { TodayView } from './components/TodayView';
import { getSubjectById, SUBJECTS } from './data/subjects';
import { explainCardVisually, extractCardSearchTerm } from './lib/aiExplain';
import {
  getMasteryAssessment,
  gradeCardHandwritingWithAI,
  gradeCardTextWithAI,
  gradeHandwritingWithAI
} from './lib/aiGradeHandwriting';
import { COMPANION_STAGES } from './lib/companion';
import { addDaysISO, daysUntil, todayISO } from './lib/date';
import {
  autoApplyStreakFreeze,
  computeStreakWithFreezes,
  createDefaultGamification,
  getDailyBounties,
  getLevelInfo
} from './lib/gamification';
import { loadStateFromIDB, saveStateToIDB } from './lib/idbStorage';
import {
  createInitialState,
  isExampleDue,
  loadLocalState,
  mergeStarterPackIntoState,
  mergeWorkbenchStates,
  normalizeState,
  previewExampleSchedule,
  previewNextInterval,
  saveLocalState
} from './lib/srs';
import { getCurrentUser, pullCloudState, pushCloudState } from './lib/supabase';
import { offloadInlineImagesToStorage } from './lib/supabaseStorage';
import {
  AiVisionProvider,
  BlindExample,
  CardType,
  SavedAiGrade,
  ExamScoreRecord,
  MasteryLevel,
  PracticeMode,
  StudyCard,
  SubjectId,
  UserSettings,
  WorkbenchState
} from './types';

type TabKey = 'today' | 'practice' | 'review' | 'convert' | 'subjects';

export default function App() {
  const [state, setState] = useState<WorkbenchState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [toast, setToast] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);

  const [practiceModePreset, setPracticeModePreset] = useState<PracticeMode>('skeleton');
  const [practiceBossPreset, setPracticeBossPreset] = useState<boolean>(false);
  const [reviewPresetType, setReviewPresetType] = useState<CardType | 'all'>('all');
  const [reviewBanner, setReviewBanner] = useState<string | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfModalSubjectId, setPdfModalSubjectId] = useState<SubjectId>('struct_analysis');
  const [stopLossModal, setStopLossModal] = useState<{
    open: boolean;
    subjectId: SubjectId;
    source: string;
    afterCb?: () => void;
  }>({ open: false, subjectId: 'struct_analysis', source: '' });

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const suppressNextPushRef = useRef<boolean>(false);
  const stateRef = useRef<WorkbenchState>(state);
  const idbReadyRef = useRef<boolean>(false);
  stateRef.current = state;

  const [aiExplainPending, setAiExplainPending] = useState<Record<string, string>>({});
  const [aiExplainErrors, setAiExplainErrors] = useState<Record<string, string>>({});
  const pendingExplainRef = useRef<Set<string>>(new Set());

  const [aiGradePending, setAiGradePending] = useState<Record<string, string>>({});
  const [aiGradeErrors, setAiGradeErrors] = useState<Record<string, string>>({});
  const pendingGradeRef = useRef<Set<string>>(new Set());

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Apply light/dark theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    root.classList.remove('font-large', 'font-xlarge');
  }, [state.settings.theme]);

  // Persist locally (IndexedDB primary for unlimited images + localStorage fallback) & debounced push to Supabase
  useEffect(() => {
    if (!idbReadyRef.current) return;

    saveStateToIDB(state);
    saveLocalState(state);

    if (!cloudUser) return;
    if (suppressNextPushRef.current) {
      suppressNextPushRef.current = false;
      return;
    }

    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(async () => {
      setSyncStatus('syncing');
      setSyncError(null);
      let stateToPush = state;
      const offloaded = await offloadInlineImagesToStorage(cloudUser.id, state);
      if (offloaded.uploadedCount > 0) {
        stateToPush = offloaded.nextState;
        suppressNextPushRef.current = true;
        stateRef.current = stateToPush;
        setState(stateToPush);
        await saveStateToIDB(stateToPush);
        saveLocalState(stateToPush);
      }
      const res = await pushCloudState(cloudUser.id, stateToPush);
      if (res.error) {
        setSyncStatus('error');
        setSyncError(res.error);
        showNotice(`⚠️ 雲端同步暫時失敗（本機已安全保存）：${res.error}`);
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      }
    }, 1200);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [state, cloudUser, showNotice]);

  const performSyncWithUser = useCallback(
    async (user: User, localSnapshot: WorkbenchState, silent = false) => {
      setSyncStatus('syncing');
      setSyncError(null);
      const pulled = await pullCloudState(user.id);
      if (pulled.error) {
        setSyncStatus('error');
        setSyncError(pulled.error);
        return;
      }

      if (pulled.state) {
        // Lossless smart merge: keeps BOTH cloud chapters and any newly added local items!
        let merged = mergeWorkbenchStates(localSnapshot, pulled.state);
        const offloaded = await offloadInlineImagesToStorage(user.id, merged);
        if (offloaded.uploadedCount > 0) {
          merged = offloaded.nextState;
        }
        suppressNextPushRef.current = true;
        stateRef.current = merged;
        setState(merged);
        await saveStateToIDB(merged);
        saveLocalState(merged);

        const pushed = await pushCloudState(user.id, merged);
        if (pushed.error) {
          setSyncStatus('error');
          setSyncError(pushed.error);
          if (!silent) showNotice(`⚠️ 雲端上傳失敗（本機已安全保存）：${pushed.error}`);
          return;
        }
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        if (!silent) showNotice('已完成雙向智慧合併同步（已完整保留雲端與本機資料）！');
        return;
      }

      // First-ever upload to empty cloud table
      const pushed = await pushCloudState(user.id, localSnapshot);
      if (pushed.error) {
        setSyncStatus('error');
        setSyncError(pushed.error);
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        if (!silent) showNotice('已首次同步至雲端！');
      }
    },
    [showNotice]
  );

  const refreshCloudAuth = useCallback(async () => {
    const user = await getCurrentUser();
    setCloudUser(user);
    if (user) {
      await performSyncWithUser(user, stateRef.current);
    } else {
      setSyncStatus('idle');
    }
  }, [performSyncWithUser]);

  // Boot sequence: hydrate full state (including all images) from IndexedDB BEFORE enabling writes or cloud sync
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const idbRaw = await loadStateFromIDB();
      if (cancelled) return;
      if (idbRaw) {
        const idbState = normalizeState(idbRaw);
        const mergedLocal = mergeWorkbenchStates(idbState, stateRef.current);
        suppressNextPushRef.current = true;
        stateRef.current = mergedLocal;
        setState(mergedLocal);
      } else {
        // Seed IndexedDB with current localStorage state on first migration
        await saveStateToIDB(stateRef.current);
      }
      idbReadyRef.current = true;
      await refreshCloudAuth();
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshCloudAuth]);

  // Auto-pull & merge whenever user switches back to this device/tab (using live stateRef, never stale localStorage!)
  useEffect(() => {
    if (!cloudUser) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible' && idbReadyRef.current) {
        performSyncWithUser(cloudUser, stateRef.current, true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [cloudUser, performSyncWithUser]);

  const updateState = useCallback((updater: (prev: WorkbenchState) => WorkbenchState) => {
    setState((prev) => {
      const next = updater(prev);
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const triggerCelebration = useCallback((ev: Omit<CelebrationEvent, 'id'>) => {
    setCelebration({ ...ev, id: Date.now() });
  }, []);

  // Automatically protect streak if yesterday was missed while user holds a Freeze Shield
  useEffect(() => {
    const { nextState, usedFreezeForDate } = autoApplyStreakFreeze(state);
    if (usedFreezeForDate) {
      setState(nextState);
      showNotice(`🛡️ 免死金牌已自動發動！幫你保住 ${usedFreezeForDate} 的連勝火苗！`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getStageIdxForXp = (xpVal: number): number => {
    let idx = 0;
    for (let i = COMPANION_STAGES.length - 1; i >= 0; i--) {
      if (xpVal >= COMPANION_STAGES[i].minXp) {
        idx = i;
        break;
      }
    }
    return idx;
  };

  /**
   * Applies dual-track XP gain (wolf = blind calculation practice, knight = flashcards),
   * checks 3/3 daily bounty bonus (+15 XP to BOTH partners), 5-day streak shield grant,
   * partner evolution, and Engineer level-up transitions.
   */
  const enrichWithGamification = (
    prev: WorkbenchState,
    next: WorkbenchState,
    baseXp: number,
    bossDefeatedNow = false,
    xpTarget: 'wolf' | 'knight' = 'wolf'
  ): {
    finalState: WorkbenchState;
    evolvedPartner: { icon: string; routeName: string; rankLabel: string; name: string } | null;
    leveledUpTo: { level: number; title: string } | null;
    earnedShield: boolean;
    earnedBountyBonus: boolean;
    totalXpGain: number;
  } => {
    const today = todayISO();
    const prevG = prev.gamification || createDefaultGamification();
    const prevLevel = getLevelInfo(prevG.xp).level;
    const prevWolfXp =
      typeof prevG.wolfXp === 'number' ? prevG.wolfXp : Math.floor((prevG.xp || 0) / 2);
    const prevKnightXp =
      typeof prevG.knightXp === 'number' ? prevG.knightXp : (prevG.xp || 0) - prevWolfXp;

    let totalXpGain = baseXp;
    let wolfGain = xpTarget === 'wolf' ? baseXp : 0;
    let knightGain = xpTarget === 'knight' ? baseXp : 0;
    let bountyBonusDate = prevG.bountyBonusDate;
    let earnedBountyBonus = false;
    const allBountiesDone = getDailyBounties(next).every((b) => b.done);
    if (allBountiesDone && bountyBonusDate !== today) {
      totalXpGain += 30;
      wolfGain += 15;
      knightGain += 15;
      bountyBonusDate = today;
      earnedBountyBonus = true;
    }

    const nextStreak = computeStreakWithFreezes(next.activityLog, prevG.frozenDates);
    let freezes = prevG.freezes;
    let lastFreezeGrantStreak = prevG.lastFreezeGrantStreak || 0;
    let earnedShield = false;
    if (nextStreak >= 5 && nextStreak % 5 === 0 && nextStreak > lastFreezeGrantStreak) {
      lastFreezeGrantStreak = nextStreak;
      if (freezes < 2) {
        freezes += 1;
        earnedShield = true;
      }
    }

    const nextXp = (prevG.xp || 0) + totalXpGain;
    const nextWolfXp = prevWolfXp + wolfGain;
    const nextKnightXp = prevKnightXp + knightGain;

    let evolvedPartner: {
      icon: string;
      routeName: string;
      rankLabel: string;
      name: string;
    } | null = null;
    const nextWolfStage = getStageIdxForXp(nextWolfXp);
    const nextKnightStage = getStageIdxForXp(nextKnightXp);
    if (nextWolfStage > getStageIdxForXp(prevWolfXp)) {
      const st = COMPANION_STAGES[nextWolfStage];
      evolvedPartner = {
        icon: '🐺',
        routeName: '蒼狼戰系',
        rankLabel: st.rankLabel,
        name: st.wolfName
      };
    } else if (nextKnightStage > getStageIdxForXp(prevKnightXp)) {
      const st = COMPANION_STAGES[nextKnightStage];
      evolvedPartner = {
        icon: '🛡️',
        routeName: '皇家聖騎',
        rankLabel: st.rankLabel,
        name: st.knightName
      };
    }

    const nextLevelInfo = getLevelInfo(nextXp);
    const leveledUpTo =
      nextLevelInfo.level > prevLevel
        ? { level: nextLevelInfo.level, title: nextLevelInfo.title }
        : null;

    return {
      finalState: {
        ...next,
        gamification: {
          ...prevG,
          xp: nextXp,
          wolfXp: nextWolfXp,
          knightXp: nextKnightXp,
          freezes,
          lastFreezeGrantStreak,
          bossesDefeated: (prevG.bossesDefeated || 0) + (bossDefeatedNow ? 1 : 0),
          bountyBonusDate
        }
      },
      evolvedPartner,
      leveledUpTo,
      earnedShield,
      earnedBountyBonus,
      totalXpGain
    };
  };

  const handleRateCard = (cardId: string, quality: 1 | 2 | 3 | 4) => {
    const today = todayISO();
    let hitDailyGoal = false;
    let pendingCeleb: Omit<CelebrationEvent, 'id'> | null = null;
    const baseXp = quality === 1 ? 0 : quality === 2 ? 10 : 15;

    updateState((prev) => {
      const target = prev.cards.find((c) => c.id === cardId);
      if (!target) return prev;
      const nextInt = previewNextInterval(target, quality);
      const updatedCard: StudyCard =
        quality === 1
          ? {
              ...target,
              reps: 0,
              interval: 0,
              ease: Math.max(1.3, (target.ease || 2.5) - 0.2),
              dueDate: today
            }
          : {
              ...target,
              reps: (target.reps || 0) + 1,
              interval: nextInt.days,
              ease:
                quality === 2
                  ? Math.max(1.3, (target.ease || 2.5) - 0.1)
                  : quality === 4
                    ? Math.min(3.0, (target.ease || 2.5) + 0.15)
                    : target.ease || 2.5,
              dueDate: addDaysISO(today, nextInt.days)
            };

      const nextCards =
        quality === 1
          ? [...prev.cards.filter((c) => c.id !== cardId), updatedCard]
          : prev.cards.map((c) => (c.id === cardId ? updatedCard : c));

      const prevCount = prev.activityLog[today] || 0;
      const nextCount = prevCount + 1;
      if (prevCount < prev.settings.dailyGoal && nextCount >= prev.settings.dailyGoal) {
        hitDailyGoal = true;
      }

      const isQuickWin = target.subjectId === 'construction' || target.subjectId === 'surveying';
      const draftNext: WorkbenchState = {
        ...prev,
        cards: nextCards,
        activityLog: { ...prev.activityLog, [today]: nextCount },
        todayTasksDone: {
          ...prev.todayTasksDone,
          date: today,
          quickWinCount: prev.todayTasksDone.quickWinCount + (isQuickWin ? 1 : 0),
          calcCardCount: prev.todayTasksDone.calcCardCount + (isQuickWin ? 0 : 1)
        }
      };

      const res = enrichWithGamification(prev, draftNext, baseXp, false, 'knight');
      if (res.evolvedPartner) {
        pendingCeleb = {
          title: `⚡ 進化成功！${res.evolvedPartner.icon} ${res.evolvedPartner.name}！`,
          subtitle: `${res.evolvedPartner.routeName}突破至「${res.evolvedPartner.rankLabel}」，快回基地看新造型！`,
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (res.leveledUpTo) {
        pendingCeleb = {
          title: `升級 Lv.${res.leveledUpTo.level}・${res.leveledUpTo.title}！`,
          subtitle: '🛡️ 皇家聖騎吸收閃卡能量，持續推進榜單！',
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (res.earnedShield) {
        pendingCeleb = {
          title: '🛡️ 獲得 1 張連勝免死金牌！',
          subtitle: '連續打卡 5 天獎勵，忙到爆那天幫你保住火苗',
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (res.earnedBountyBonus) {
        pendingCeleb = {
          title: '🎯 今日 3 格養成任務全破關！',
          subtitle: '🐺 蒼狼 ＋ 🛡️ 聖騎 各獲得 +15 XP 額外獎勵！',
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (hitDailyGoal) {
        pendingCeleb = {
          title: '🔥 今日微目標達標！',
          subtitle: '就算等下直接去睡覺也已經贏過昨天了！',
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      }
      return res.finalState;
    });

    if (pendingCeleb) {
      triggerCelebration(pendingCeleb);
    } else if (quality >= 3) {
      showNotice(`✓ 已記錄！🛡️ 皇家聖騎 +${baseXp} XP`);
    }
  };

  const handleRateExample = (
    exampleId: string,
    maxHintLevel: number,
    failed: boolean,
    mode: PracticeMode
  ) => {
    const today = todayISO();
    const now = new Date().toISOString();
    let scheduleLabel = '';
    let earnedBaseXp = 20;
    let pendingCeleb: Omit<CelebrationEvent, 'id'> | null = null;

    updateState((prev) => {
      let defeatedBossLabel: string | null = null;
      const nextExamples = prev.examples.map((ex) => {
        if (ex.id !== exampleId) return ex;
        const sched = previewExampleSchedule(ex, maxHintLevel, failed);
        scheduleLabel = `${sched.familiarityLabel} → ${sched.label}`;
        const struggled = failed || maxHintLevel >= 3;
        const wasBoss = ex.status === 'stuck' || (ex.struggleCount || 0) > 0;
        if (wasBoss && !failed && maxHintLevel <= 1) {
          defeatedBossLabel = ex.exampleLabel;
        }
        return {
          ...ex,
          status: sched.status,
          lastMode: mode,
          lastPracticed: today,
          dueDate: addDaysISO(today, sched.days),
          interval: sched.days,
          reps: sched.nextReps,
          lastHintLevel: failed ? 4 : Math.max(0, Math.min(4, maxHintLevel)),
          attempts: (ex.attempts || 0) + 1,
          struggleCount: (ex.struggleCount || 0) + (struggled ? 1 : 0),
          updatedAt: now
        };
      });

      const prevCount = prev.activityLog[today] || 0;
      const nextCount = prevCount + (mode === 'fullcalc' ? 3 : 2);
      const hitDailyGoal =
        prevCount < prev.settings.dailyGoal && nextCount >= prev.settings.dailyGoal;

      const baseXp =
        (defeatedBossLabel ? 50 : 0) +
        (failed ? 0 : maxHintLevel === 0 ? 35 : mode === 'fullcalc' ? 35 : 20);
      earnedBaseXp = baseXp;

      const draftNext: WorkbenchState = {
        ...prev,
        examples: nextExamples,
        activityLog: {
          ...prev.activityLog,
          [today]: nextCount
        },
        todayTasksDone: {
          ...prev.todayTasksDone,
          date: today,
          blindExCount: prev.todayTasksDone.blindExCount + 1
        },
        weeklyPracticeRatio: {
          skeletonCount: prev.weeklyPracticeRatio.skeletonCount + (mode === 'skeleton' ? 1 : 0),
          fullCalcCount: prev.weeklyPracticeRatio.fullCalcCount + (mode === 'fullcalc' ? 1 : 0)
        }
      };

      const res = enrichWithGamification(
        prev,
        draftNext,
        baseXp,
        Boolean(defeatedBossLabel),
        'wolf'
      );

      if (res.evolvedPartner) {
        pendingCeleb = {
          title: `⚡ 進化成功！${res.evolvedPartner.icon} ${res.evolvedPartner.name}！`,
          subtitle: `${res.evolvedPartner.routeName}突破至「${res.evolvedPartner.rankLabel}」，快回基地看新造型！`,
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (res.leveledUpTo) {
        pendingCeleb = {
          title: `升級 Lv.${res.leveledUpTo.level}・${res.leveledUpTo.title}！`,
          subtitle: defeatedBossLabel
            ? `同時擊敗大魔王 ${defeatedBossLabel}！`
            : scheduleLabel,
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (defeatedBossLabel) {
        pendingCeleb = {
          title: `🏆 擊敗大魔王 ${defeatedBossLabel}！`,
          subtitle: `🐺 蒼狼吸收大量實戰能量 → ${scheduleLabel}`,
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (res.earnedShield) {
        pendingCeleb = {
          title: '🛡️ 獲得 1 張連勝免死金牌！',
          subtitle: '連續打卡 5 天獎勵，忙到爆那天幫你保住火苗',
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (res.earnedBountyBonus) {
        pendingCeleb = {
          title: '🎯 今日 3 格養成任務全破關！',
          subtitle: '🐺 蒼狼 ＋ 🛡️ 聖騎 各獲得 +15 XP 額外獎勵！',
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (hitDailyGoal) {
        pendingCeleb = {
          title: '🔥 今日微目標達標！',
          subtitle: scheduleLabel,
          xpDelta: res.totalXpGain,
          intensity: 'big'
        };
      } else if (!failed && maxHintLevel === 0) {
        pendingCeleb = {
          title: '⚡ 0 提示獨立秒殺！',
          subtitle: `🐺 蒼狼戰系 +${baseXp} XP · ${scheduleLabel}`,
          xpDelta: res.totalXpGain,
          intensity: 'mini'
        };
      }

      return res.finalState;
    });

    if (pendingCeleb) {
      triggerCelebration(pendingCeleb);
    } else if (failed) {
      showNotice('已標記為大魔王題（本次不加 XP・下次獨立攻克拿 +50 XP 賞金！）');
    } else {
      showNotice(
        scheduleLabel
          ? `已記錄（🐺 蒼狼 +${earnedBaseXp} XP）：${scheduleLabel}`
          : `已記錄本次盲測（🐺 蒼狼 +${earnedBaseXp} XP）！`
      );
    }
  };

  const handleImportAssets = (newCards: StudyCard[], newExamples: BlindExample[]) => {
    updateState((prev) => ({
      ...prev,
      cards: [...newCards, ...prev.cards],
      examples: [...newExamples, ...prev.examples]
    }));
    showNotice(`已入庫 ${newCards.length} 張卡 ＋ ${newExamples.length} 題盲測！原文已保留，可直接寫入 Obsidian`);
  };

  const handleAddManualCard = (
    draft: Omit<StudyCard, 'id' | 'dueDate' | 'interval' | 'ease' | 'reps'>
  ) => {
    const newCard: StudyCard = {
      id: `man_${Date.now()}`,
      ...draft,
      dueDate: todayISO(),
      interval: 0,
      ease: 2.5,
      reps: 0
    };
    updateState((prev) => ({ ...prev, cards: [newCard, ...prev.cards] }));
    showNotice('已儲存新卡片並排入今日複習！');
  };

  const handleChangeCardsSubject = (ids: string[], newSubjectId: SubjectId) => {
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    const isQuickWinSub = newSubjectId === 'construction' || newSubjectId === 'surveying';
    updateState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => {
        if (!idSet.has(c.id)) return c;
        let nextType = c.type;
        if (isQuickWinSub && c.type === 'sop') nextType = 'quick_win';
        else if (!isQuickWinSub && c.type === 'quick_win') nextType = 'sop';
        return {
          ...c,
          subjectId: newSubjectId,
          type: nextType,
          updatedAt: now
        };
      })
    }));
    showNotice(
      `已將 ${ids.length} 張卡片改歸類至「${getSubjectById(newSubjectId).name}」！`
    );
  };

  const handleChangeExamplesSubject = (
    ids: string[],
    newSubjectId: SubjectId,
    newSubSubject?: string
  ) => {
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.map((ex) =>
        idSet.has(ex.id)
          ? {
              ...ex,
              subjectId: newSubjectId,
              subSubject: newSubSubject !== undefined ? newSubSubject || undefined : undefined,
              updatedAt: now
            }
          : ex
      )
    }));
    const label = newSubSubject
      ? `${getSubjectById(newSubjectId).name}・${newSubSubject}`
      : getSubjectById(newSubjectId).name;
    showNotice(`已將 ${ids.length} 題盲測例題改歸類至「${label}」！`);
  };

  const handleChangeExamplesChapter = (ids: string[], newChapter: string) => {
    const cleanCh = newChapter.trim();
    if (!cleanCh) return;
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.map((ex) =>
        idSet.has(ex.id) ? { ...ex, chapter: cleanCh, updatedAt: now } : ex
      )
    }));
    showNotice(`已將 ${ids.length} 題改歸類至章節「${cleanCh}」！`);
  };

  const handleUpdateExampleImage = (exampleId: string, imageData: string | undefined) => {
    const now = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.map((ex) =>
        ex.id === exampleId ? { ...ex, questionImage: imageData, updatedAt: now } : ex
      )
    }));
    showNotice(imageData ? '已更新題目截圖並同步雲端！' : '已移除題目截圖');
  };

  const handleUpdateExampleNote = (exampleId: string, note: string) => {
    const now = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.map((ex) =>
        ex.id === exampleId
          ? { ...ex, personalNote: note || undefined, updatedAt: now }
          : ex
      )
    }));
    showNotice(note ? '已儲存個人防呆備忘並同步！' : '已清除個人備忘');
  };

  const handleUpdateExampleAiGrade = (exampleId: string, grade: SavedAiGrade | null) => {
    const now = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.map((ex) =>
        ex.id === exampleId
          ? {
              ...ex,
              lastAiGrade: grade || undefined,
              aiGradeHistory: grade ? [grade, ...(ex.aiGradeHistory || [])].slice(0, 5) : undefined,
              updatedAt: now
            }
          : ex
      )
    }));
    showNotice(grade ? '✨ AI 批改紀錄已自動存進這題並同步！' : '已清除此題全部 AI 批改紀錄');
  };

  const handleUpdateCardVisual = (
    cardId: string,
    patch: {
      imageData?: string | null;
      visualExplain?: string | null;
      lastAiGrade?: SavedAiGrade | null;
    }
  ) => {
    const now = new Date().toISOString();
    updateState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => {
        if (c.id !== cardId) return c;
        return {
          ...c,
          imageData:
            patch.imageData === undefined ? c.imageData : patch.imageData || undefined,
          visualExplain:
            patch.visualExplain === undefined
              ? c.visualExplain
              : patch.visualExplain || undefined,
          lastAiGrade:
            patch.lastAiGrade === undefined
              ? c.lastAiGrade
              : patch.lastAiGrade || undefined,
          aiGradeHistory:
            patch.lastAiGrade === undefined
              ? c.aiGradeHistory
              : patch.lastAiGrade
                ? [patch.lastAiGrade, ...(c.aiGradeHistory || [])].slice(0, 5)
                : undefined,
          updatedAt: now
        };
      })
    }));
    if (patch.imageData !== undefined) {
      showNotice(patch.imageData ? '已貼上現場示意圖並同步雲端！' : '已移除卡片示意圖');
    } else if (patch.visualExplain !== undefined) {
      showNotice(
        patch.visualExplain ? '💡 AI 白話圖解已自動存進這張卡片並同步！' : '已清除 AI 白話圖解'
      );
    } else if (patch.lastAiGrade !== undefined) {
      showNotice(
        patch.lastAiGrade ? '✨ AI 批改與估分已自動存進這張卡片並同步！' : '已清除此卡 AI 批改紀錄'
      );
    }
  };

  const handleRequestVisualExplain = useCallback(
    async (card: StudyCard) => {
      if (pendingExplainRef.current.has(card.id)) return;
      pendingExplainRef.current.add(card.id);
      const shortTitle = extractCardSearchTerm(card).slice(0, 14) || '這張卡片';

      setAiExplainPending((prev) => ({ ...prev, [card.id]: shortTitle }));
      setAiExplainErrors((prev) => {
        if (!prev[card.id]) return prev;
        const next = { ...prev };
        delete next[card.id];
        return next;
      });

      showNotice(`⏳ 背景生成「${shortTitle}」AI 圖解中…可先看下一張或切分頁，完成會自動存卡！`);

      try {
        const text = await explainCardVisually(state.settings, card);
        const now = new Date().toISOString();
        updateState((prev) => ({
          ...prev,
          cards: prev.cards.map((c) =>
            c.id === card.id ? { ...c, visualExplain: text, updatedAt: now } : c
          )
        }));
        showNotice(`💡 「${shortTitle}」AI 白話圖解已完成並自動存卡！`);
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'AI 產生失敗';
        const displayMsg =
          rawMsg === 'NO_API_KEY'
            ? '尚未設定免費 AI Key（Gemini 或 Groq）— 請點右邊前往設定貼上即可秒用！'
            : rawMsg;
        setAiExplainErrors((prev) => ({ ...prev, [card.id]: displayMsg }));
        showNotice(`⚠️ 「${shortTitle}」AI 圖解未完成：${displayMsg}`);
      } finally {
        pendingExplainRef.current.delete(card.id);
        setAiExplainPending((prev) => {
          const next = { ...prev };
          delete next[card.id];
          return next;
        });
      }
    },
    [state.settings, updateState, showNotice]
  );

  const makeCompactDraftThumb = (dataUrl: string): Promise<string | undefined> =>
    new Promise((resolve) => {
      if (!dataUrl || !dataUrl.startsWith('data:image/')) {
        resolve(undefined);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 480;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (!ctx) {
            resolve(undefined);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const out = c.toDataURL('image/jpeg', 0.52);
          c.width = 0;
          c.height = 0;
          resolve(out);
        } catch {
          resolve(undefined);
        }
      };
      img.onerror = () => resolve(undefined);
      img.src = dataUrl;
    });

  const handleRequestExampleAiGrade = useCallback(
    async (ex: BlindExample, canvasDataUrl: string) => {
      if (pendingGradeRef.current.has(ex.id)) return;
      pendingGradeRef.current.add(ex.id);
      const label = ex.exampleLabel.slice(0, 16) || '計算題';
      setAiGradePending((prev) => ({ ...prev, [ex.id]: label }));
      setAiGradeErrors((prev) => {
        if (!prev[ex.id]) return prev;
        const next = { ...prev };
        delete next[ex.id];
        return next;
      });
      showNotice(`⏳ 背景批改「${label}」中…可先縮小、看別題或切分頁，完成會自動存題！`);
      try {
        const [result, thumb] = await Promise.all([
          gradeHandwritingWithAI(ex, canvasDataUrl, stateRef.current.settings),
          makeCompactDraftThumb(canvasDataUrl)
        ]);
        const now = new Date().toISOString();
        const saved: SavedAiGrade = {
          feedbackMarkdown: result.feedbackMarkdown,
          memoSuggestion: result.memoSuggestion,
          scoreOutOf25: result.scoreOutOf25,
          userAnswerImage: thumb,
          providerLabel: result.providerLabel,
          gradedAt: now
        };
        updateState((prev) => ({
          ...prev,
          examples: prev.examples.map((item) => {
            if (item.id !== ex.id) return item;
            const existingHist =
              item.aiGradeHistory && item.aiGradeHistory.length > 0
                ? item.aiGradeHistory
                : item.lastAiGrade
                  ? [item.lastAiGrade]
                  : [];
            return {
              ...item,
              lastAiGrade: saved,
              aiGradeHistory: [saved, ...existingHist].slice(0, 5),
              updatedAt: now
            };
          })
        }));
        const assess = getMasteryAssessment(result.scoreOutOf25);
        const scoreTag =
          typeof result.scoreOutOf25 === 'number'
            ? `（預估 ${result.scoreOutOf25}/25 分${assess ? ` · ${assess.label}` : ''}）`
            : '';
        showNotice(`✨ 「${label}」AI 批改完成${scoreTag}，已保留歷次紀錄！`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 批改發生未知錯誤';
        setAiGradeErrors((prev) => ({ ...prev, [ex.id]: msg }));
        showNotice(`⚠️ 「${label}」AI 批改未完成：${msg}`);
      } finally {
        pendingGradeRef.current.delete(ex.id);
        setAiGradePending((prev) => {
          const next = { ...prev };
          delete next[ex.id];
          return next;
        });
      }
    },
    [updateState, showNotice]
  );

  const handleRequestCardAiGrade = useCallback(
    async (card: StudyCard, payload: { mode: 'draw' | 'type'; data: string }) => {
      if (pendingGradeRef.current.has(card.id)) return;
      pendingGradeRef.current.add(card.id);
      const label = extractCardSearchTerm(card).slice(0, 14) || '這張卡片';
      setAiGradePending((prev) => ({ ...prev, [card.id]: label }));
      setAiGradeErrors((prev) => {
        if (!prev[card.id]) return prev;
        const next = { ...prev };
        delete next[card.id];
        return next;
      });
      showNotice(`⏳ 背景批改「${label}」中…可先看別張卡或切分頁，完成會自動存卡！`);
      try {
        const [result, thumb] = await Promise.all([
          payload.mode === 'type'
            ? gradeCardTextWithAI(card, payload.data, stateRef.current.settings)
            : gradeCardHandwritingWithAI(card, payload.data, stateRef.current.settings),
          payload.mode === 'draw' ? makeCompactDraftThumb(payload.data) : Promise.resolve(undefined)
        ]);
        const now = new Date().toISOString();
        const saved: SavedAiGrade = {
          feedbackMarkdown: result.feedbackMarkdown,
          memoSuggestion: result.memoSuggestion,
          scoreOutOf25: result.scoreOutOf25,
          userAnswerText: payload.mode === 'type' ? payload.data.trim().slice(0, 2000) : undefined,
          userAnswerImage: thumb,
          providerLabel: result.providerLabel,
          gradedAt: now
        };
        updateState((prev) => ({
          ...prev,
          cards: prev.cards.map((item) => {
            if (item.id !== card.id) return item;
            const existingHist =
              item.aiGradeHistory && item.aiGradeHistory.length > 0
                ? item.aiGradeHistory
                : item.lastAiGrade
                  ? [item.lastAiGrade]
                  : [];
            return {
              ...item,
              lastAiGrade: saved,
              aiGradeHistory: [saved, ...existingHist].slice(0, 5),
              updatedAt: now
            };
          })
        }));
        const assess = getMasteryAssessment(result.scoreOutOf25);
        const scoreTag =
          typeof result.scoreOutOf25 === 'number'
            ? `（預估 ${result.scoreOutOf25}/25 分${assess ? ` · ${assess.label}` : ''}）`
            : '';
        showNotice(`✨ 「${label}」AI 批改完成${scoreTag}，已保留歷次紀錄！`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 批改發生未知錯誤';
        setAiGradeErrors((prev) => ({ ...prev, [card.id]: msg }));
        showNotice(`⚠️ 「${label}」AI 批改未完成：${msg}`);
      } finally {
        pendingGradeRef.current.delete(card.id);
        setAiGradePending((prev) => {
          const next = { ...prev };
          delete next[card.id];
          return next;
        });
      }
    },
    [updateState, showNotice]
  );

  const handleSaveAiConfig = (patch: {
    aiVisionProvider?: AiVisionProvider;
    geminiApiKey?: string;
    groqApiKey?: string;
    openrouterApiKey?: string;
  }) => {
    updateState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch }
    }));
    showNotice('已儲存 AI 視覺引擎設定！');
  };

  const handleBatchImportPdfImages = (
    attachments: BatchImageAttachment[],
    newExamples: BlindExample[]
  ) => {
    const now = new Date().toISOString();
    const imgMap = new Map(attachments.map((a) => [a.exampleId, a.imageData]));
    updateState((prev) => ({
      ...prev,
      examples: [
        ...newExamples,
        ...prev.examples.map((ex) =>
          imgMap.has(ex.id)
            ? { ...ex, questionImage: imgMap.get(ex.id), updatedAt: now }
            : ex
        )
      ]
    }));
    const parts: string[] = [];
    if (attachments.length > 0) parts.push(`已貼圖至 ${attachments.length} 題既有例題`);
    if (newExamples.length > 0) parts.push(`新增 ${newExamples.length} 題盲測`);
    showNotice(`PDF 切題匯入完成！${parts.join('，')}並已自動同步雲端。`);
  };

  const handleUpdateScoreHistory = (nextHistory: ExamScoreRecord[]) => {
    const latest = nextHistory[0];
    updateState((prev) => {
      const nextScores = { ...prev.scores };
      if (latest) {
        (Object.keys(nextScores) as SubjectId[]).forEach((subId) => {
          const val = latest.scores[subId];
          nextScores[subId] = typeof val === 'number' ? val : 0;
        });
      }
      return {
        ...prev,
        scores: nextScores,
        scoreHistory: nextHistory
      };
    });
  };

  const handleDeleteCard = (cardId: string) => {
    updateState((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== cardId),
      deletedCardIds: Array.from(new Set([...(prev.deletedCardIds || []), cardId]))
    }));
    showNotice('已刪除卡片');
  };

  const handleDeleteCardsBatch = (ids: string[]) => {
    const idSet = new Set(ids);
    updateState((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => !idSet.has(c.id)),
      deletedCardIds: Array.from(new Set([...(prev.deletedCardIds || []), ...ids]))
    }));
    showNotice(`已批次刪除 ${ids.length} 張卡片`);
  };

  const handleDeleteExample = (exampleId: string) => {
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.filter((ex) => ex.id !== exampleId),
      deletedExampleIds: Array.from(new Set([...(prev.deletedExampleIds || []), exampleId]))
    }));
    showNotice('已刪除該盲測例題');
  };

  const handleDeleteExamplesBatch = (ids: string[]) => {
    const idSet = new Set(ids);
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.filter((ex) => !idSet.has(ex.id)),
      deletedExampleIds: Array.from(new Set([...(prev.deletedExampleIds || []), ...ids]))
    }));
    showNotice(`已批次刪除 ${ids.length} 題盲測例題`);
  };

  const handleSyncStarterPack = () => {
    let addedC = 0;
    let removedL = 0;
    updateState((prev) => {
      const res = mergeStarterPackIntoState(prev);
      addedC = res.addedCards;
      removedL = res.removedLegacy;
      return res.next;
    });
    if (addedC === 0 && removedL === 0) {
      showNotice('內建施工法（30張）與工程測量（24張）共 54 張高頻卡已全部齊全！');
    } else if (addedC > 0 && removedL > 0) {
      showNotice(`已擴充 ${addedC} 張施工／測量高頻卡，並清除 ${removedL} 筆舊版示範題！`);
    } else if (addedC > 0) {
      showNotice(`已補齊／擴充 ${addedC} 張施工法與工程測量高頻卡（共 54 張）！`);
    } else {
      showNotice(`已清除 ${removedL} 筆舊版示範題，僅保留純施工法與工程測量題庫！`);
    }
  };

  const handleClearAllContent = () => {
    updateState((prev) => ({
      ...prev,
      cards: [],
      examples: [],
      deletedCardIds: Array.from(
        new Set([...(prev.deletedCardIds || []), ...prev.cards.map((c) => c.id)])
      ),
      deletedExampleIds: Array.from(
        new Set([...(prev.deletedExampleIds || []), ...prev.examples.map((e) => e.id)])
      ),
      conceptParkingLot: []
    }));
    showNotice('已清空全部閃卡與盲測題庫，現在可以開始匯入你自己的講義！');
  };

  const handleConfirmStopLoss = (note: string) => {
    const item = {
      id: `pk_${Date.now()}`,
      subjectId: stopLossModal.subjectId,
      source: stopLossModal.source,
      note,
      createdAt: todayISO(),
      resolved: false
    };
    updateState((prev) => ({
      ...prev,
      conceptParkingLot: [item, ...prev.conceptParkingLot]
    }));
    const cb = stopLossModal.afterCb;
    setStopLossModal({ open: false, subjectId: 'struct_analysis', source: '' });
    if (cb) cb();
    showNotice('已存入「10 分鐘觀念待補箱」，立刻換下一題不卡死！');
  };

  const handleResolveParking = (id: string) => {
    updateState((prev) => ({
      ...prev,
      conceptParkingLot: prev.conceptParkingLot.map((p) =>
        p.id === id ? { ...p, resolved: true } : p
      )
    }));
    showNotice('太棒了！又消滅一個卡關觀念！');
  };

  const handleImportJson = (raw: string) => {
    try {
      const parsed = normalizeState(JSON.parse(raw) as WorkbenchState);
      updateState(() => parsed);
      showNotice('已成功還原完整備份資料！');
    } catch {
      showNotice('備份檔格式錯誤，請確認選擇正確的 JSON 檔案');
    }
  };

  const today = todayISO();
  const countdown = daysUntil(state.settings.examDate);
  const todayCount = state.activityLog[today] || 0;
  const streak = computeStreakWithFreezes(
    state.activityLog,
    state.gamification?.frozenDates || []
  );
  const dueCount = state.cards.filter(
    (c) => !state.exemptSubjects[c.subjectId] && (!c.dueDate || c.dueDate <= today)
  ).length;
  const pendingExamples = state.examples.filter(
    (ex) => !state.exemptSubjects[ex.subjectId] && isExampleDue(ex, today)
  ).length;
  const openParkingCount = state.conceptParkingLot.filter((p) => !p.resolved).length;
  const activeCount = SUBJECTS.filter((s) => !state.exemptSubjects[s.id]).length;

  const navItems: {
    key: TabKey;
    shortLabel: string;
    fullLabel: string;
    icon: React.FC<{ className?: string }>;
    badge: string | null;
    badgeTone: 'primary' | 'warning' | 'neutral';
  }[] = [
    {
      key: 'today',
      shortLabel: '今日',
      fullLabel: '今日交錯菜單',
      icon: CalendarCheck,
      badge: openParkingCount > 0 ? String(openParkingCount) : null,
      badgeTone: 'warning'
    },
    {
      key: 'practice',
      shortLabel: '盲測',
      fullLabel: '講義盲測（雙模式）',
      icon: Crosshair,
      badge: pendingExamples > 0 ? String(pendingExamples) : null,
      badgeTone: 'neutral'
    },
    {
      key: 'review',
      shortLabel: '閃卡',
      fullLabel: '公式 / SOP / 避雷卡',
      icon: Layers,
      badge: dueCount > 0 ? String(dueCount) : null,
      badgeTone: 'primary'
    },
    {
      key: 'convert',
      shortLabel: '轉化',
      fullLabel: '一貼全自動轉化箱',
      icon: Sparkles,
      badge: null,
      badgeTone: 'neutral'
    },
    {
      key: 'subjects',
      shortLabel: `${activeCount}科`,
      fullLabel: `${activeCount}科診斷 / 免試`,
      icon: BarChart3,
      badge: null,
      badgeTone: 'neutral'
    }
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] flex flex-col">
      {/* Native-style Sticky Translucent App Header */}
      <header className="sticky top-0 z-30 glass-bar border-b border-[var(--border)] safe-top">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/icon.svg" alt="技師破關" className="w-9 h-9 rounded-xl shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="text-base font-bold tracking-tight leading-tight whitespace-nowrap">
                  技師破關
                </h1>
                <span className="inline-flex text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--primary)] whitespace-nowrap">
                  倒數 {countdown} 天
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--muted)] mt-0.5 whitespace-nowrap">
                <span className="inline-flex items-center gap-0.5 text-[var(--success)] font-medium tabular-nums">
                  <Flame className="w-3 h-3" /> {streak}天
                </span>
                <span className="opacity-40">·</span>
                <span className="tabular-nums">
                  今日 {todayCount}/{state.settings.dailyGoal}
                </span>
              </div>
            </div>
          </div>

          {/* Right Native Utility Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setShowCloudModal(true)}
              className={`tap-scale h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl bg-[var(--surface)] border flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer ${
                cloudUser
                  ? 'border-[var(--success)] text-[var(--success)]'
                  : 'border-[var(--border)] text-[var(--muted)]'
              }`}
              title="跨裝置雲端同步"
            >
              {cloudUser ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{cloudUser ? '已同步' : '雲端同步'}</span>
            </button>

            <button
              onClick={() => setShowGuide(true)}
              className="tap-scale w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              title="新手快速指南"
              aria-label="新手快速指南"
            >
              <BookOpen className="w-4 h-4" />
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="tap-scale w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              title="設定"
              aria-label="設定"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop / Tablet Top Tabs (hidden on iPhone portrait) */}
        <nav
          className="hidden md:flex max-w-5xl mx-auto px-6 items-center gap-1.5 pb-2.5"
          aria-label="桌面導覽"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => switchTab(item.key)}
                className={`tap-scale whitespace-nowrap px-3.5 py-2 rounded-xl text-sm font-medium transition flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.fullLabel}</span>
                {item.badge && (
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-current'
                        : item.badgeTone === 'warning'
                          ? 'bg-[var(--warning)] text-white'
                          : item.badgeTone === 'primary'
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Scrollable App Content (extra bottom padding for mobile tab bar) */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 pb-28 md:pb-12">
        {activeTab === 'today' && (
          <TodayView
            state={state}
            onPatchSettings={(patch) =>
              updateState((prev) => ({
                ...prev,
                settings: { ...prev.settings, ...patch }
              }))
            }
            onRateWarmupCard={handleRateCard}
            onLaunchStep1={() => {
              setReviewPresetType('quick_win');
              setReviewBanner('Step 1（3 分鐘）：施工法 ＋ 工程測量搶分包');
              switchTab('review');
            }}
            onLaunchStep2={() => {
              setReviewPresetType('formula');
              setReviewBanner('Step 2（5 分鐘）：必背公式/單位與解題 SOP');
              switchTab('review');
            }}
            onLaunchStep3={(mode) => {
              setPracticeBossPreset(false);
              setPracticeModePreset(mode);
              switchTab('practice');
            }}
            onResolveParking={handleResolveParking}
            onGotoTab={(tab) => switchTab(tab)}
          />
        )}

        {activeTab === 'practice' && (
          <PracticeView
            state={state}
            initialMode={practiceModePreset}
            initialBossOnly={practiceBossPreset}
            onRateExample={handleRateExample}
            onChangeExamplesSubject={handleChangeExamplesSubject}
            onChangeExamplesChapter={handleChangeExamplesChapter}
            onUpdateExampleImage={handleUpdateExampleImage}
            onUpdateExampleNote={handleUpdateExampleNote}
            onUpdateExampleAiGrade={handleUpdateExampleAiGrade}
            aiGradePending={aiGradePending}
            aiGradeErrors={aiGradeErrors}
            onRequestExampleAiGrade={handleRequestExampleAiGrade}
            onOpenPdfCropper={(subjectId) => {
              setPdfModalSubjectId(subjectId);
              setPdfModalOpen(true);
            }}
            onDeleteExample={handleDeleteExample}
            onDeleteExamplesBatch={handleDeleteExamplesBatch}
            onOpenStopLoss={(subjectId, source, afterCb) =>
              setStopLossModal({ open: true, subjectId, source, afterCb })
            }
            onGotoConvert={() => switchTab('convert')}
          />
        )}

        {activeTab === 'review' && (
          <ReviewView
            state={state}
            presetFilterType={reviewPresetType}
            presetBanner={reviewBanner}
            onClearBanner={() => {
              setReviewBanner(null);
              setReviewPresetType('all');
            }}
            onRateCard={handleRateCard}
            onAddManualCard={handleAddManualCard}
            onUpdateCardVisual={handleUpdateCardVisual}
            aiExplainPending={aiExplainPending}
            aiExplainErrors={aiExplainErrors}
            onRequestVisualExplain={handleRequestVisualExplain}
            aiGradePending={aiGradePending}
            aiGradeErrors={aiGradeErrors}
            onRequestCardAiGrade={handleRequestCardAiGrade}
            onChangeCardsSubject={handleChangeCardsSubject}
            onDeleteCard={handleDeleteCard}
            onDeleteCardsBatch={handleDeleteCardsBatch}
            onSyncStarterPack={handleSyncStarterPack}
            onOpenStopLoss={(subjectId, source, afterCb) =>
              setStopLossModal({ open: true, subjectId, source, afterCb })
            }
            onOpenSettings={() => setShowSettings(true)}
            onNotify={showNotice}
          />
        )}

        {activeTab === 'convert' && (
          <ConvertView
            settings={state.settings}
            isCloudLoggedIn={!!cloudUser}
            onOpenCloudSync={() => setShowCloudModal(true)}
            onImportAssets={handleImportAssets}
            onGotoAfterImport={(hasExamples) => switchTab(hasExamples ? 'practice' : 'review')}
            onOpenSettings={() => setShowSettings(true)}
            onNotify={showNotice}
          />
        )}

        {activeTab === 'subjects' && (
          <SubjectsView
            state={state}
            onUpdateScoreHistory={handleUpdateScoreHistory}
            onToggleExempt={(subjectId, exempt) =>
              updateState((prev) => ({
                ...prev,
                exemptSubjects: { ...prev.exemptSubjects, [subjectId]: exempt }
              }))
            }
            onCycleMastery={(key) =>
              updateState((prev) => ({
                ...prev,
                chapterMastery: {
                  ...prev.chapterMastery,
                  [key]: (((prev.chapterMastery[key] || 0) + 1) % 3) as MasteryLevel
                }
              }))
            }
            onLaunchBossCram={() => {
              setPracticeModePreset('skeleton');
              setPracticeBossPreset(true);
              switchTab('practice');
            }}
          />
        )}
      </main>

      {/* Native iOS Bottom Tab Bar (Mobile Only) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 glass-bar border-t border-[var(--border)] safe-bottom"
        aria-label="行動底部導覽"
      >
        <div className="grid grid-cols-5 h-15 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => switchTab(item.key)}
                className={`tap-scale relative flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
                  isActive ? 'text-[var(--primary)] font-semibold' : 'text-[var(--muted)]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                        item.badgeTone === 'warning'
                          ? 'bg-[var(--warning)] text-white'
                          : item.badgeTone === 'primary'
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-none">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Confetti & Achievement Celebration Overlay */}
      <CelebrationOverlay event={celebration} onDone={() => setCelebration(null)} />

      {/* Floating Background AI Status Pills (non-blocking while browsing other cards/tabs) */}
      {(Object.keys(aiExplainPending).length > 0 || Object.keys(aiGradePending).length > 0) && (
        <div className="fixed bottom-20 md:bottom-5 left-4 z-40 flex flex-col gap-1.5 max-w-[calc(100vw-2rem)]">
          {Object.keys(aiGradePending).length > 0 && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-violet-600 text-white text-xs font-bold shadow-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">
                背景 AI 批改中（{Object.values(aiGradePending).join('、')}）· 可先看別題或切頁
              </span>
            </div>
          )}
          {Object.keys(aiExplainPending).length > 0 && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-amber-500 text-white text-xs font-bold shadow-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">
                背景生成 AI 圖解中（{Object.keys(aiExplainPending).length} 張）· 可自由翻卡切頁
              </span>
            </div>
          )}
        </div>
      )}

      {/* Toast (positioned above bottom tab bar on mobile) */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-5 right-4 left-4 sm:left-auto z-50 px-4 py-3 rounded-xl bg-[var(--fg)] text-[var(--bg)] text-sm font-medium shadow-lg text-center sm:text-left">
          {toast}
        </div>
      )}

      {/* Modals */}
      <SettingsModal
        open={showSettings}
        state={state}
        cloudUser={cloudUser}
        onClose={() => setShowSettings(false)}
        onOpenCloudSync={() => setShowCloudModal(true)}
        onSaveSettings={(next: UserSettings) => {
          updateState((prev) => ({ ...prev, settings: next }));
          showNotice('設定已儲存！');
        }}
        onImportJson={handleImportJson}
        onSyncStarterPack={handleSyncStarterPack}
        onClearAllContent={handleClearAllContent}
        onResetDemo={() => {
          setState(createInitialState());
          showNotice('已重置為初始預設資料');
        }}
        onNotify={showNotice}
      />

      <CloudSyncModal
        open={showCloudModal}
        user={cloudUser}
        syncStatus={syncStatus}
        syncError={syncError}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setShowCloudModal(false)}
        onAuthChanged={refreshCloudAuth}
        onManualSync={async () => {
          if (cloudUser) {
            await performSyncWithUser(cloudUser, state);
            showNotice('手動雙向同步完成！');
          }
        }}
        onNotify={showNotice}
      />

      <StopLossModal
        open={stopLossModal.open}
        subjectId={stopLossModal.subjectId}
        source={stopLossModal.source}
        onClose={() => setStopLossModal({ open: false, subjectId: 'struct_analysis', source: '' })}
        onConfirm={handleConfirmStopLoss}
      />

      <GuideModal open={showGuide} onClose={() => setShowGuide(false)} />

      <PdfCropperModal
        open={pdfModalOpen}
        examples={state.examples}
        defaultSubjectId={pdfModalSubjectId}
        settings={state.settings}
        onSaveAiConfig={handleSaveAiConfig}
        onBatchImport={handleBatchImportPdfImages}
        onClose={() => setPdfModalOpen(false)}
      />
    </div>
  );
}
