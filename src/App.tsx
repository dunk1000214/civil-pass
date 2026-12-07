import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  CloudOff,
  Flame,
  Settings,
  SlidersHorizontal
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
import {
  getCurrentUser,
  pullCloudState,
  pushCloudState
} from './lib/supabase';
import {
  BlindExample,
  CardType,
  ExampleStatus,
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

  // Navigation presets
  const [practiceModePreset, setPracticeModePreset] = useState<PracticeMode>('skeleton');
  const [reviewPresetType, setReviewPresetType] = useState<CardType | 'all'>('all');
  const [reviewBanner, setReviewBanner] = useState<string | null>(null);

  // Modals
  const [showSettings, setShowSettings] = useState(false);
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [stopLossModal, setStopLossModal] = useState<{
    open: boolean;
    subjectId: SubjectId;
    source: string;
    afterCb?: () => void;
  }>({ open: false, subjectId: 'struct_analysis', source: '' });

  // Cloud Sync State
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const suppressNextPushRef = useRef<boolean>(false);

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Apply light/dark theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [state.settings.theme]);

  // Persist locally & debounced push to Supabase when logged in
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
      const res = await pushCloudState(cloudUser.id, state);
      if (res.error) {
        setSyncStatus('error');
      } else {
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      }
    }, 1200);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [state, cloudUser]);

  // Two-way sync helper
  const performSyncWithUser = useCallback(
    async (user: User, localSnapshot: WorkbenchState) => {
      setSyncStatus('syncing');
      const pulled = await pullCloudState(user.id);
      if (pulled.error) {
        setSyncStatus('error');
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

  // Mutator wrapper that always updates updatedAt timestamp
  const updateState = useCallback((updater: (prev: WorkbenchState) => WorkbenchState) => {
    setState((prev) => {
      const next = updater(prev);
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);

  // Handlers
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
      showNotice('今日微目標已達標！就算等下直接休息也已經維持不斷線了！');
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
        ? '完成 1 題實算到底！已計入本週 70/30 比例'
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
    setActiveTab(newExamples.length > 0 ? 'practice' : 'review');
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
    showNotice('已存入「10 分鐘觀念停損待補箱」，立刻換下一題不卡死！');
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

  // Header stats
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
  const exemptShorts = SUBJECTS.filter((s) => state.exemptSubjects[s.id]).map((s) => s.short);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-20">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon.svg"
              alt="技師破關"
              className="w-9 h-9 rounded-xl shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight">技師破關</h1>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]">
                  {exemptShorts.length > 0
                    ? `${activeCount} 科（${exemptShorts.join('、')}免試）`
                    : `${activeCount} 科全考`}
                </span>
              </div>
              <p className="text-xs text-[var(--muted)] truncate">
                土木技師碎片備考工作站・NotebookLM × Obsidian × GoodNotes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs">
              <span className="text-[var(--muted)]">倒數</span>
              <span className="font-bold tabular-nums text-[var(--primary)]">{countdown}</span>
              <span className="text-[var(--muted)]">天</span>
            </div>

            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs tabular-nums">
              <Flame className="w-3.5 h-3.5 text-[var(--success)]" />
              <span className="font-semibold">{streak} 天</span>
              <span className="text-[var(--muted)]">
                ({todayCount}/{state.settings.dailyGoal})
              </span>
            </div>

            <button
              onClick={() => setShowCloudModal(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border text-xs font-medium cursor-pointer transition ${
                cloudUser
                  ? 'border-[var(--success)] text-[var(--success)]'
                  : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
              title="跨裝置雲端同步"
            >
              {cloudUser ? <Cloud className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{cloudUser ? '已同步' : '雲端同步'}</span>
            </button>

            <button
              onClick={() => setShowGuide(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              title="快速操作指南"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">指南</span>
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              title="個人設定"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Tabs */}
        <nav
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-3 border-b border-[var(--border)]"
          aria-label="主要導覽"
        >
          {(
            [
              {
                key: 'today' as const,
                label: '今日交錯菜單',
                badge: openParkingCount > 0 ? `待補 ${openParkingCount}` : null,
                badgeTone: 'warning'
              },
              {
                key: 'practice' as const,
                label: '講義盲測（雙模式）',
                badge: String(pendingExamples),
                badgeTone: 'neutral'
              },
              {
                key: 'review' as const,
                label: '公式 / SOP / 避雷卡',
                badge: String(dueCount),
                badgeTone: 'primary'
              },
              { key: 'convert' as const, label: '一貼全自動轉化箱', badge: null, badgeTone: 'neutral' },
              { key: 'subjects' as const, label: '五科診斷 / 免試', badge: null, badgeTone: 'neutral' }
            ]
          ).map((t) => {
            const isActive = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`whitespace-nowrap px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)]'
                }`}
              >
                <span>{t.label}</span>
                {t.badge && (
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-current'
                        : t.badgeTone === 'warning'
                          ? 'bg-[var(--warning)] text-white'
                          : t.badgeTone === 'primary'
                            ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                            : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Main Content */}
        <main className="pt-5">
          {activeTab === 'today' && (
            <TodayView
              state={state}
              onLaunchStep1={() => {
                setReviewPresetType('quick_win');
                setReviewBanner('Step 1（3 分鐘）：施工法 ＋ 工程測量搶分包');
                setActiveTab('review');
              }}
              onLaunchStep2={() => {
                setReviewPresetType('formula');
                setReviewBanner('Step 2（5 分鐘）：必背公式/單位與解題 SOP');
                setActiveTab('review');
              }}
              onLaunchStep3={(mode) => {
                setPracticeModePreset(mode);
                setActiveTab('practice');
              }}
              onResolveParking={handleResolveParking}
              onGotoTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'practice' && (
            <PracticeView
              state={state}
              initialMode={practiceModePreset}
              onRateExample={handleRateExample}
              onOpenStopLoss={(subjectId, source, afterCb) =>
                setStopLossModal({ open: true, subjectId, source, afterCb })
              }
              onGotoConvert={() => setActiveTab('convert')}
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
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-4 left-4 sm:left-auto z-50 px-4 py-2.5 rounded-xl bg-[var(--fg)] text-[var(--bg)] text-xs font-medium shadow-lg text-center sm:text-left">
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
        onResetDemo={() => {
          setState(createInitialState());
          showNotice('已重置為初始預設資料');
        }}
      />

      <CloudSyncModal
        open={showCloudModal}
        user={cloudUser}
        syncStatus={syncStatus}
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

      {/* Subtle footer helper */}
      <footer className="sr-only">
        <SlidersHorizontal />
      </footer>
    </div>
  );
}
