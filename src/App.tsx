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
  Settings,
  Sparkles,
  Type
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { CloudSyncModal } from './components/CloudSyncModal';
import { ConvertView } from './components/ConvertView';
import { GuideModal } from './components/GuideModal';
import { PracticeView } from './components/PracticeView';
import { ReviewView } from './components/ReviewView';
import { SettingsModal } from './components/SettingsModal';
import { StopLossModal } from './components/StopLossModal';
import { SubjectsView } from './components/SubjectsView';
import { TodayView } from './components/TodayView';
import { SUBJECTS } from './data/subjects';
import { addDaysISO, daysUntil, todayISO } from './lib/date';
import {
  computeStreak,
  createInitialState,
  loadLocalState,
  normalizeState,
  previewNextInterval,
  saveLocalState
} from './lib/srs';
import { getCurrentUser, pullCloudState, pushCloudState } from './lib/supabase';
import {
  BlindExample,
  CardType,
  ExampleStatus,
  FontScale,
  MasteryLevel,
  PracticeMode,
  StudyCard,
  SubjectId,
  UserSettings,
  WorkbenchState
} from './types';

type TabKey = 'today' | 'practice' | 'review' | 'convert' | 'subjects';

const FONT_SCALE_ORDER: FontScale[] = ['normal', 'large', 'xlarge'];
const FONT_SCALE_LABELS: Record<FontScale, string> = {
  normal: '標準字體',
  large: '大字體',
  xlarge: '特大字體'
};

export default function App() {
  const [state, setState] = useState<WorkbenchState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [toast, setToast] = useState<string | null>(null);

  const [practiceModePreset, setPracticeModePreset] = useState<PracticeMode>('skeleton');
  const [reviewPresetType, setReviewPresetType] = useState<CardType | 'all'>('all');
  const [reviewBanner, setReviewBanner] = useState<string | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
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

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Apply theme & fontScale classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');

    root.classList.remove('font-large', 'font-xlarge');
    if (state.settings.fontScale === 'large') root.classList.add('font-large');
    if (state.settings.fontScale === 'xlarge') root.classList.add('font-xlarge');
  }, [state.settings.theme, state.settings.fontScale]);

  // Persist locally & debounced push to Supabase
  useEffect(() => {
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
      const res = await pushCloudState(cloudUser.id, state);
      if (res.error) {
        setSyncStatus('error');
        setSyncError(res.error);
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      }
    }, 1200);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [state, cloudUser]);

  const performSyncWithUser = useCallback(
    async (user: User, localSnapshot: WorkbenchState) => {
      setSyncStatus('syncing');
      setSyncError(null);
      const pulled = await pullCloudState(user.id);
      if (pulled.error) {
        setSyncStatus('error');
        setSyncError(pulled.error);
        return;
      }
      if (pulled.state && pulled.updatedAt) {
        const cloudTime = new Date(pulled.updatedAt).getTime();
        const localTime = new Date(localSnapshot.updatedAt || 0).getTime();
        if (cloudTime > localTime) {
          suppressNextPushRef.current = true;
          setState(pulled.state);
          saveLocalState(pulled.state);
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toISOString());
          showNotice('已從雲端同步最新備考進度！');
          return;
        }
      }
      const pushed = await pushCloudState(user.id, localSnapshot);
      if (pushed.error) {
        setSyncStatus('error');
        setSyncError(pushed.error);
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      }
    },
    [showNotice]
  );

  const refreshCloudAuth = useCallback(async () => {
    const user = await getCurrentUser();
    setCloudUser(user);
    if (user) {
      await performSyncWithUser(user, loadLocalState());
    } else {
      setSyncStatus('idle');
    }
  }, [performSyncWithUser]);

  useEffect(() => {
    refreshCloudAuth();
  }, [refreshCloudAuth]);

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

  const handleCycleFontScale = () => {
    const cur = state.settings.fontScale || 'normal';
    const next = FONT_SCALE_ORDER[(FONT_SCALE_ORDER.indexOf(cur) + 1) % FONT_SCALE_ORDER.length];
    updateState((prev) => ({
      ...prev,
      settings: { ...prev.settings, fontScale: next }
    }));
    showNotice(`已切換為「${FONT_SCALE_LABELS[next]}」`);
  };

  const handleRateCard = (cardId: string, quality: 1 | 2 | 3 | 4) => {
    const today = todayISO();
    let hitDailyGoal = false;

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

      const nextCount = (prev.activityLog[today] || 0) + 1;
      if (nextCount === prev.settings.dailyGoal) hitDailyGoal = true;

      const isQuickWin = target.subjectId === 'construction' || target.subjectId === 'surveying';
      return {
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
    });

    if (hitDailyGoal) {
      showNotice('今日微目標達標！就算等下直接去睡覺也已經贏了！');
    }
  };

  const handleRateExample = (exampleId: string, status: ExampleStatus, mode: PracticeMode) => {
    const today = todayISO();
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.map((ex) =>
        ex.id === exampleId ? { ...ex, status, lastMode: mode, lastPracticed: today } : ex
      ),
      activityLog: {
        ...prev.activityLog,
        [today]: (prev.activityLog[today] || 0) + (mode === 'fullcalc' ? 3 : 2)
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
    }));
    showNotice(
      mode === 'fullcalc'
        ? '完成 1 題實算到底！已更新 70/30 比例'
        : '完成 1 題步驟速刷！繼續保持節奏'
    );
  };

  const handleImportAssets = (newCards: StudyCard[], newExamples: BlindExample[]) => {
    updateState((prev) => ({
      ...prev,
      cards: [...newCards, ...prev.cards],
      examples: [...newExamples, ...prev.examples]
    }));
    showNotice(`一鍵入庫成功！新增 ${newCards.length} 張卡片 ＋ ${newExamples.length} 題盲測例題`);
    switchTab(newExamples.length > 0 ? 'practice' : 'review');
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

  const handleDeleteCard = (cardId: string) => {
    updateState((prev) => ({ ...prev, cards: prev.cards.filter((c) => c.id !== cardId) }));
    showNotice('已刪除卡片');
  };

  const handleDeleteCardsBatch = (ids: string[]) => {
    const idSet = new Set(ids);
    updateState((prev) => ({ ...prev, cards: prev.cards.filter((c) => !idSet.has(c.id)) }));
    showNotice(`已批次刪除 ${ids.length} 張卡片`);
  };

  const handleDeleteExample = (exampleId: string) => {
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.filter((ex) => ex.id !== exampleId)
    }));
    showNotice('已刪除該盲測例題');
  };

  const handleDeleteExamplesBatch = (ids: string[]) => {
    const idSet = new Set(ids);
    updateState((prev) => ({
      ...prev,
      examples: prev.examples.filter((ex) => !idSet.has(ex.id))
    }));
    showNotice(`已批次刪除 ${ids.length} 題盲測例題`);
  };

  const handleClearAllContent = () => {
    updateState((prev) => ({
      ...prev,
      cards: [],
      examples: [],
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
  const streak = computeStreak(state.activityLog);
  const dueCount = state.cards.filter(
    (c) => !state.exemptSubjects[c.subjectId] && (!c.dueDate || c.dueDate <= today)
  ).length;
  const pendingExamples = state.examples.filter(
    (ex) => !state.exemptSubjects[ex.subjectId] && ex.status !== 'mastered'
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
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight leading-tight whitespace-nowrap">
                  技師破關
                </h1>
                <span className="hidden sm:inline-flex text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--primary)] whitespace-nowrap">
                  倒數 {countdown} 天
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--muted)] mt-0.5 whitespace-nowrap">
                <span className="sm:hidden font-semibold text-[var(--primary)] tabular-nums">
                  倒數 {countdown} 天
                </span>
                <span className="sm:hidden opacity-40">·</span>
                <span className="inline-flex items-center gap-0.5 text-[var(--success)] font-medium tabular-nums">
                  <Flame className="w-3 h-3" /> {streak}天
                </span>
                <span className="hidden sm:inline opacity-40">·</span>
                <span className="hidden sm:inline tabular-nums">
                  今日 {todayCount}/{state.settings.dailyGoal}
                </span>
              </div>
            </div>
          </div>

          {/* Right Native Utility Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleCycleFontScale}
              className="tap-scale w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--fg)] cursor-pointer"
              title="切換字體大小（標準／大字／特大）"
              aria-label="切換字體大小"
            >
              <Type className="w-4 h-4" />
            </button>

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
            onRateExample={handleRateExample}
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
            onDeleteCard={handleDeleteCard}
            onDeleteCardsBatch={handleDeleteCardsBatch}
            onOpenStopLoss={(subjectId, source, afterCb) =>
              setStopLossModal({ open: true, subjectId, source, afterCb })
            }
            onNotify={showNotice}
          />
        )}

        {activeTab === 'convert' && (
          <ConvertView
            settings={state.settings}
            onImportAssets={handleImportAssets}
            onOpenSettings={() => setShowSettings(true)}
            onNotify={showNotice}
          />
        )}

        {activeTab === 'subjects' && (
          <SubjectsView
            state={state}
            onUpdateScore={(subjectId, score) =>
              updateState((prev) => ({
                ...prev,
                scores: { ...prev.scores, [subjectId]: score }
              }))
            }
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
        onClose={() => setShowSettings(false)}
        onSaveSettings={(next: UserSettings) => {
          updateState((prev) => ({ ...prev, settings: next }));
          showNotice('設定已儲存！');
        }}
        onImportJson={handleImportJson}
        onClearAllContent={handleClearAllContent}
        onResetDemo={() => {
          setState(createInitialState());
          showNotice('已重置為初始預設資料');
        }}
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
    </div>
  );
}
