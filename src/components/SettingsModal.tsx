import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Send,
  Sun,
  Upload,
  X
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { todayISO } from '../lib/date';
import { AI_PROVIDER_META } from '../lib/geminiVision';
import {
  fetchPushServerConfig,
  getExistingPushSubscription,
  getPushEnvironment,
  sendTestPushNotification,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
  updatePushPreferences
} from '../lib/webPush';
import { AiVisionProvider, CompanionStyle, UserSettings, WorkbenchState } from '../types';

interface SettingsModalProps {
  open: boolean;
  state: WorkbenchState;
  cloudUser: User | null;
  onClose: () => void;
  onOpenCloudSync: () => void;
  onSaveSettings: (next: UserSettings) => void;
  onImportJson: (raw: string) => void;
  onSyncStarterPack: () => void;
  onClearAllContent: () => void;
  onResetDemo: () => void;
  onNotify: (msg: string) => void;
}

const NOON_SLOTS = ['11:30', '12:00', '12:30', '13:00', '13:30'];
const NIGHT_SLOTS = ['20:30', '21:00', '21:30', '22:00', '22:30', '23:00'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  state,
  cloudUser,
  onClose,
  onOpenCloudSync,
  onSaveSettings,
  onImportJson,
  onSyncStarterPack,
  onClearAllContent,
  onResetDemo,
  onNotify
}) => {
  const [examDate, setExamDate] = useState(state.settings.examDate);
  const [dailyGoal, setDailyGoal] = useState(state.settings.dailyGoal);
  const [weekdayStudyHours, setWeekdayStudyHours] = useState(
    state.settings.weekdayStudyHours ?? 1
  );
  const [weekendStudyHours, setWeekendStudyHours] = useState(
    state.settings.weekendStudyHours ?? 1
  );
  const [studyBufferPct, setStudyBufferPct] = useState(state.settings.studyBufferPct ?? 20);
  const [companionStyle, setCompanionStyle] = useState<CompanionStyle>(
    state.settings.companionStyle || 'monster'
  );
  const [obsidianVault, setObsidianVault] = useState(state.settings.obsidianVault);
  const [obsidianFolder, setObsidianFolder] = useState(state.settings.obsidianFolder);
  const [autoSubjectFolder, setAutoSubjectFolder] = useState(
    state.settings.obsidianAutoSubjectFolder !== false
  );
  const [aiVisionProvider, setAiVisionProvider] = useState<AiVisionProvider>(
    state.settings.aiVisionProvider || 'gemini'
  );
  const [geminiApiKey, setGeminiApiKey] = useState(state.settings.geminiApiKey || '');
  const [groqApiKey, setGroqApiKey] = useState(state.settings.groqApiKey || '');
  const [openrouterApiKey, setOpenrouterApiKey] = useState(state.settings.openrouterApiKey || '');
  const [showApiKey, setShowApiKey] = useState(false);

  const savedTimes = state.settings.pushReminderTimes || ['12:30', '21:30'];
  const initialNoon = savedTimes.find((t) => NOON_SLOTS.includes(t)) || '12:30';
  const initialNight = savedTimes.find((t) => NIGHT_SLOTS.includes(t)) || '21:30';
  const [remNoonOn, setRemNoonOn] = useState(savedTimes.some((t) => NOON_SLOTS.includes(t)));
  const [remNoonTime, setRemNoonTime] = useState(initialNoon);
  const [remNightOn, setRemNightOn] = useState(
    savedTimes.some((t) => NIGHT_SLOTS.includes(t)) || savedTimes.length === 0
  );
  const [remNightTime, setRemNightTime] = useState(initialNight);
  const [pushSmartMute, setPushSmartMute] = useState(state.settings.pushSmartMute !== false);

  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushServerReady, setPushServerReady] = useState<boolean | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>(state.settings.theme);

  const pushEnv = getPushEnvironment();

  useEffect(() => {
    if (!open) return;
    setExamDate(state.settings.examDate);
    setDailyGoal(state.settings.dailyGoal);
    setWeekdayStudyHours(state.settings.weekdayStudyHours ?? 1);
    setWeekendStudyHours(state.settings.weekendStudyHours ?? 1);
    setStudyBufferPct(state.settings.studyBufferPct ?? 20);
    setCompanionStyle(state.settings.companionStyle || 'monster');
    setTheme(state.settings.theme);
    setPushMsg('');

    let alive = true;
    Promise.all([fetchPushServerConfig(), getExistingPushSubscription()]).then(([cfg, sub]) => {
      if (!alive) return;
      setPushServerReady(cfg.configured);
      setPushSubscribed(Boolean(sub));
    });
    return () => {
      alive = false;
    };
  }, [open, state.settings]);

  if (!open) return null;

  const getSelectedTimes = (): string[] => {
    const out: string[] = [];
    if (remNoonOn) out.push(remNoonTime);
    if (remNightOn) out.push(remNightTime);
    return out;
  };

  const handleEnableOrUpdatePush = async () => {
    if (!cloudUser) {
      onClose();
      onOpenCloudSync();
      return;
    }
    const times = getSelectedTimes();
    if (times.length === 0) {
      setPushMsg('請至少勾選一個提醒時段');
      return;
    }
    setPushBusy(true);
    setPushMsg('');
    try {
      const res = pushSubscribed
        ? await updatePushPreferences(cloudUser.id, times, pushSmartMute)
        : await subscribeDeviceToPush(cloudUser.id, times, pushSmartMute);
      if (!res.ok) {
        setPushMsg(res.error || '推播設定失敗');
      } else {
        setPushSubscribed(true);
        setPushMsg('');
        onNotify(
          pushSubscribed
            ? '已更新推播時段與智慧靜音設定！'
            : '🔔 手機推播已開啟！可點「測試通知」立即確認'
        );
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    setPushMsg('');
    try {
      await unsubscribeDeviceFromPush(cloudUser?.id || null);
      setPushSubscribed(false);
      onNotify('已關閉此裝置的手機推播通知');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushBusy(true);
    setPushMsg('');
    try {
      const res = await sendTestPushNotification(companionStyle);
      if (!res.ok) setPushMsg(res.error || '測試通知發送失敗');
      else onNotify('已送出測試通知，請留意手機上方橫幅！');
    } finally {
      setPushBusy(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civil-pass-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 overflow-y-auto overflow-x-hidden">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y rounded-t-3xl sm:rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 safe-bottom">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">個人設定</h3>
          <button
            onClick={onClose}
            className="p-2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5 min-w-0">
          {/* Theme Switch */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
            <span className="text-sm font-medium">深夜護眼主題</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)]'
                }`}
              >
                <Sun className="w-4 h-4" /> 淺色
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)]'
                }`}
              >
                <Moon className="w-4 h-4" /> 深色
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
            <div className="min-w-0">
              <label className="block text-xs text-[var(--muted)] mb-1">目標土木技師考期</label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full max-w-full min-w-0 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">每日最低達標點數</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={dailyGoal === 0 ? '' : String(dailyGoal)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  if (!digits) setDailyGoal(0);
                  else setDailyGoal(Math.min(50, parseInt(digits, 10)));
                }}
                onBlur={() => {
                  if (dailyGoal < 1) setDailyGoal(3);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
              />
            </div>
          </div>

          {/* Realistic Study Hours (Anti-Illusion) + Companion Style */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="text-sm font-semibold">真實可用讀書時數（反樂觀倒數）</div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--muted)]">平日每晚(h)</span>
                <select
                  value={weekdayStudyHours}
                  onChange={(e) => setWeekdayStudyHours(parseFloat(e.target.value))}
                  className="w-full px-2 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-semibold"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3].map((v) => (
                    <option key={v} value={v}>
                      {v}h
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--muted)]">假日每天(h)</span>
                <select
                  value={weekendStudyHours}
                  onChange={(e) => setWeekendStudyHours(parseFloat(e.target.value))}
                  className="w-full px-2 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-semibold"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4].map((v) => (
                    <option key={v} value={v}>
                      {v}h
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--muted)]">育兒/累倒折損</span>
                <select
                  value={studyBufferPct}
                  onChange={(e) => setStudyBufferPct(parseInt(e.target.value, 10))}
                  className="w-full px-2 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-semibold"
                >
                  {[0, 10, 15, 20, 25, 30, 40].map((v) => (
                    <option key={v} value={v}>
                      {v}%
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--muted)]">首頁養成夥伴風格</span>
              <div className="inline-flex rounded-xl bg-[var(--surface)] border border-[var(--border)] p-0.5">
                <button
                  type="button"
                  onClick={() => setCompanionStyle('monster')}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    companionStyle === 'monster'
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  🦖 守護獸
                </button>
                <button
                  type="button"
                  onClick={() => setCompanionStyle('building')}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    companionStyle === 'building'
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  🏗️ 蓋建築
                </button>
              </div>
            </div>
          </div>

          {/* Native PWA Web Push Notifications (Zero Calendar Clutter!) */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Bell className="w-4 h-4 text-[var(--primary)]" /> 手機推播通知
              </div>
              {pushSubscribed && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 本機已開啟
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              直接從手機鎖定畫面跳通知提醒餵養夥伴，完全不寫入行事曆！
              {pushEnv.isIOS && !pushEnv.isStandalone && (
                <strong className="text-[var(--warning)] block mt-0.5">
                  ⚠️ iPhone 請從「桌面主畫面圖示」打開本 App 才能啟用推播。
                </strong>
              )}
            </p>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs">
                <input
                  type="checkbox"
                  checked={remNoonOn}
                  onChange={(e) => setRemNoonOn(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[var(--primary)]"
                />
                <span>午休</span>
                <select
                  value={remNoonTime}
                  disabled={!remNoonOn}
                  onChange={(e) => setRemNoonTime(e.target.value)}
                  className="ml-auto bg-transparent font-mono text-xs disabled:opacity-40"
                >
                  {NOON_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs">
                <input
                  type="checkbox"
                  checked={remNightOn}
                  onChange={(e) => setRemNightOn(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[var(--primary)]"
                />
                <span>晚上</span>
                <select
                  value={remNightTime}
                  disabled={!remNightOn}
                  onChange={(e) => setRemNightTime(e.target.value)}
                  className="ml-auto bg-transparent font-mono text-xs disabled:opacity-40"
                >
                  {NIGHT_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pushSmartMute}
                onChange={(e) => setPushSmartMute(e.target.checked)}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              <span>智慧不打擾：今天已經打卡過就自動靜音</span>
            </label>

            {pushServerReady === false && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                尚未在 Vercel 設定 VAPID 推播金鑰（設定完成重新部署後，點下方按鈕即可秒開推播）。
              </div>
            )}

            {pushMsg && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-[var(--error)]">
                {pushMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleEnableOrUpdatePush}
                className="tap-scale flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {pushBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Bell className="w-3.5 h-3.5" />
                )}
                {!cloudUser
                  ? '請先登入雲端同步以啟用推播'
                  : pushSubscribed
                    ? '更新推播時間設定'
                    : '開啟本機手機推播'}
              </button>

              {pushSubscribed && (
                <>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={handleSendTestPush}
                    className="tap-scale min-h-[40px] py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-[var(--primary)]" /> 測試
                  </button>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={handleDisablePush}
                    className="tap-scale min-h-[40px] py-2 px-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--error)] inline-flex items-center gap-1 cursor-pointer"
                    title="關閉此裝置推播"
                  >
                    <BellOff className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="text-sm font-semibold">Obsidian 一鍵寫入設定</div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">
                Vault 名稱（留白則自動用預設 Vault）
              </label>
              <input
                type="text"
                value={obsidianVault}
                onChange={(e) => setObsidianVault(e.target.value)}
                placeholder="例：土木技師筆記（可留白）"
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">主資料夾路徑（選填）</label>
              <input
                type="text"
                value={obsidianFolder}
                onChange={(e) => setObsidianFolder(e.target.value)}
                placeholder="例：土木技師"
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={autoSubjectFolder}
                onChange={(e) => setAutoSubjectFolder(e.target.checked)}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              <span>自動依科目建立子資料夾（例：{obsidianFolder.trim() || '根目錄'}/結構設計）</span>
            </label>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">AI 視覺切題 ＋ 白話圖解引擎</span>
              <a
                href={AI_PROVIDER_META[aiVisionProvider].keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
              >
                免費申請 {AI_PROVIDER_META[aiVisionProvider].short} Key{' '}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['gemini', 'groq', 'openrouter'] as AiVisionProvider[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAiVisionProvider(p)}
                  className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    aiVisionProvider === p
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]'
                      : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]'
                  }`}
                >
                  {AI_PROVIDER_META[p].short}
                </button>
              ))}
            </div>
            <div className="text-[11px] text-[var(--muted)]">
              {AI_PROVIDER_META[aiVisionProvider].quotaHint}
            </div>
            <div className="relative">
              <input
                type={showApiKey ? 'text' : 'password'}
                value={
                  aiVisionProvider === 'groq'
                    ? groqApiKey
                    : aiVisionProvider === 'openrouter'
                      ? openrouterApiKey
                      : geminiApiKey
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (aiVisionProvider === 'groq') setGroqApiKey(v);
                  else if (aiVisionProvider === 'openrouter') setOpenrouterApiKey(v);
                  else setGeminiApiKey(v);
                }}
                placeholder={AI_PROVIDER_META[aiVisionProvider].keyPlaceholder}
                className="w-full pl-3 pr-10 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                aria-label={showApiKey ? '隱藏 API Key' : '顯示 API Key'}
              >
                {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <button
              type="button"
              onClick={() => {
                onSyncStarterPack();
                onClose();
              }}
              className="tap-scale w-full min-h-[44px] py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--primary)] text-[var(--primary)] text-sm font-semibold cursor-pointer"
            >
              📥 補回／更新內建「施工法＋測量」高頻題庫包
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm font-medium cursor-pointer"
              >
                <Download className="w-4 h-4" /> 備份 JSON
              </button>
              <label className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm font-medium cursor-pointer">
                <Upload className="w-4 h-4" /> 還原 JSON
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => onImportJson(String(ev.target?.result || ''));
                    reader.readAsText(f);
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    '確定要清空「全部閃卡與盲測題庫」從零開始嗎？（你的個人設定、免試與五科分數會保留）'
                  )
                ) {
                  onClearAllContent();
                  onClose();
                }
              }}
              className="text-xs font-medium text-[var(--error)] hover:underline cursor-pointer"
            >
              清空全部題庫
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('確定要重置為初始預設資料嗎？建議先下載 JSON 備份。')) {
                  onResetDemo();
                  onClose();
                }
              }}
              className="text-xs text-[var(--muted)] hover:underline cursor-pointer"
            >
              恢復預設示範
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onSaveSettings({
                examDate,
                dailyGoal: Math.max(1, dailyGoal || 3),
                weekdayStudyHours,
                weekendStudyHours,
                studyBufferPct,
                companionStyle,
                pushReminderTimes: getSelectedTimes(),
                pushSmartMute,
                obsidianVault: obsidianVault.trim(),
                obsidianFolder: obsidianFolder.trim(),
                obsidianAutoSubjectFolder: autoSubjectFolder,
                aiVisionProvider,
                geminiApiKey: geminiApiKey.trim(),
                groqApiKey: groqApiKey.trim(),
                openrouterApiKey: openrouterApiKey.trim(),
                theme,
                fontScale: 'normal'
              });
              onClose();
            }}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
          >
            儲存設定
          </button>
        </div>
      </div>
    </div>
  );
};
