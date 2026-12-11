import React, { useState } from 'react';
import { Download, Moon, Sun, Type, Upload, X } from 'lucide-react';
import { todayISO } from '../lib/date';
import { FontScale, UserSettings, WorkbenchState } from '../types';

interface SettingsModalProps {
  open: boolean;
  state: WorkbenchState;
  onClose: () => void;
  onSaveSettings: (next: UserSettings) => void;
  onImportJson: (raw: string) => void;
  onClearAllContent: () => void;
  onResetDemo: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  state,
  onClose,
  onSaveSettings,
  onImportJson,
  onClearAllContent,
  onResetDemo
}) => {
  const [examDate, setExamDate] = useState(state.settings.examDate);
  const [dailyGoal, setDailyGoal] = useState(state.settings.dailyGoal);
  const [obsidianVault, setObsidianVault] = useState(state.settings.obsidianVault);
  const [obsidianFolder, setObsidianFolder] = useState(state.settings.obsidianFolder);
  const [theme, setTheme] = useState<'light' | 'dark'>(state.settings.theme);
  const [fontScale, setFontScale] = useState<FontScale>(state.settings.fontScale || 'normal');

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
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 safe-bottom">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">個人設定</h3>
          <button onClick={onClose} className="p-2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5">
          {/* Font Scale Switch */}
          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-medium">
              <Type className="w-4 h-4 text-[var(--primary)]" /> 手機閱讀字體大小
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'normal' as const, label: '標準' },
                  { id: 'large' as const, label: '偏大（推薦）' },
                  { id: 'xlarge' as const, label: '特大護眼' }
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFontScale(opt.id)}
                  className={`py-2 rounded-lg text-sm font-medium cursor-pointer ${
                    fontScale === opt.id
                      ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      : 'bg-[var(--card)] text-[var(--muted)] border border-[var(--border)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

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
                type="number"
                min={1}
                max={50}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Math.max(1, Math.min(50, Number(e.target.value) || 3)))}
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
              <label className="block text-xs text-[var(--muted)] mb-1">預設資料夾（選填）</label>
              <input
                type="text"
                value={obsidianFolder}
                onChange={(e) => setObsidianFolder(e.target.value)}
                placeholder="例：土木技師/解題SOP"
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-2">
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
                dailyGoal,
                obsidianVault: obsidianVault.trim(),
                obsidianFolder: obsidianFolder.trim(),
                theme,
                fontScale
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
