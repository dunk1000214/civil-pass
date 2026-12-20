import React, { useState } from 'react';
import { Bell, Download, ExternalLink, Eye, EyeOff, Moon, Sun, Upload, X } from 'lucide-react';
import { todayISO } from '../lib/date';
import { downloadDailyReminderIcs } from '../lib/gamification';
import { AI_PROVIDER_META } from '../lib/geminiVision';
import { AiVisionProvider, UserSettings, WorkbenchState } from '../types';

interface SettingsModalProps {
  open: boolean;
  state: WorkbenchState;
  onClose: () => void;
  onSaveSettings: (next: UserSettings) => void;
  onImportJson: (raw: string) => void;
  onSyncStarterPack: () => void;
  onClearAllContent: () => void;
  onResetDemo: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  state,
  onClose,
  onSaveSettings,
  onImportJson,
  onSyncStarterPack,
  onClearAllContent,
  onResetDemo
}) => {
  const [examDate, setExamDate] = useState(state.settings.examDate);
  const [dailyGoal, setDailyGoal] = useState(state.settings.dailyGoal);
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
  const [remNoonOn, setRemNoonOn] = useState(true);
  const [remNoonTime, setRemNoonTime] = useState('12:30');
  const [remNightOn, setRemNightOn] = useState(true);
  const [remNightTime, setRemNightTime] = useState('21:30');
  const [theme, setTheme] = useState<'light' | 'dark'>(state.settings.theme);

  if (!open) return null;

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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 safe-bottom">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">個人設定</h3>
          <button onClick={onClose} className="p-2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">目標土木技師考期</label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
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
              <span className="text-sm font-semibold">PDF AI 切題引擎設定</span>
              <a
                href={AI_PROVIDER_META[aiVisionProvider].keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
              >
                免費申請 {AI_PROVIDER_META[aiVisionProvider].short} Key <ExternalLink className="w-3 h-3" />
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
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <Bell className="w-4 h-4 text-[var(--primary)]" /> 每日 3 分鐘定時提醒（iPhone 行事曆）
            </div>
            <p className="text-[11px] text-[var(--muted)]">
              下載 `.ics` 並點「加入行事曆」，每天到點會跳通知輕推你 30 秒保住連勝火苗！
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
                <input
                  type="time"
                  value={remNoonTime}
                  disabled={!remNoonOn}
                  onChange={(e) => setRemNoonTime(e.target.value)}
                  className="ml-auto bg-transparent font-mono text-xs disabled:opacity-40"
                />
              </label>
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs">
                <input
                  type="checkbox"
                  checked={remNightOn}
                  onChange={(e) => setRemNightOn(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[var(--primary)]"
                />
                <span>睡前</span>
                <input
                  type="time"
                  value={remNightTime}
                  disabled={!remNightOn}
                  onChange={(e) => setRemNightTime(e.target.value)}
                  className="ml-auto bg-transparent font-mono text-xs disabled:opacity-40"
                />
              </label>
            </div>
            <button
              type="button"
              disabled={!remNoonOn && !remNightOn}
              onClick={() => {
                const times: string[] = [];
                if (remNoonOn) times.push(remNoonTime);
                if (remNightOn) times.push(remNightTime);
                downloadDailyReminderIcs(times, window.location.origin);
              }}
              className="tap-scale w-full min-h-[40px] py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[var(--primary)]" /> 一鍵匯入每日循環提醒 (.ics)
            </button>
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
