import React, { useState } from 'react';
import { Download, Moon, Sun, Upload, X } from 'lucide-react';
import { todayISO } from '../lib/date';
import { UserSettings, WorkbenchState } from '../types';

interface SettingsModalProps {
  open: boolean;
  state: WorkbenchState;
  onClose: () => void;
  onSaveSettings: (next: UserSettings) => void;
  onImportJson: (raw: string) => void;
  onResetDemo: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  state,
  onClose,
  onSaveSettings,
  onImportJson,
  onResetDemo
}) => {
  const [examDate, setExamDate] = useState(state.settings.examDate);
  const [dailyGoal, setDailyGoal] = useState(state.settings.dailyGoal);
  const [obsidianVault, setObsidianVault] = useState(state.settings.obsidianVault);
  const [obsidianFolder, setObsidianFolder] = useState(state.settings.obsidianFolder);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 my-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">個人設定（考期・外觀・Obsidian・備份）</h3>
          <button onClick={onClose} className="p-1 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">目標土木技師考期</label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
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
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
              />
            </div>
          </div>

          {/* Theme Switch */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
            <span className="text-xs font-medium">深夜護眼主題模式</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" /> 淺色
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--muted)]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" /> 深色
              </button>
            </div>
          </div>

          {/* Obsidian Config */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="text-xs font-semibold">Obsidian 一鍵寫入（obsidian://new）</div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">
                Obsidian Vault 名稱（留白則開啟預設 Vault）
              </label>
              <input
                type="text"
                value={obsidianVault}
                onChange={(e) => setObsidianVault(e.target.value)}
                placeholder="例：土木技師筆記（可留白）"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--muted)] mb-1">預設存入資料夾路徑（選填）</label>
              <input
                type="text"
                value={obsidianFolder}
                onChange={(e) => setObsidianFolder(e.target.value)}
                placeholder="例：土木技師/解題SOP"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
              />
            </div>
          </div>

          {/* Local JSON Backup & Restore */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-xs font-semibold">完整資料備份 / 還原（JSON）</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> 下載完整備份
              </button>
              <label className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> 匯入還原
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

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => {
              if (window.confirm('確定要重置為初始預設資料嗎？建議先下載 JSON 備份。')) {
                onResetDemo();
                onClose();
              }
            }}
            className="text-xs text-[var(--error)] hover:underline cursor-pointer"
          >
            重置預設資料
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveSettings({
                examDate,
                dailyGoal,
                obsidianVault: obsidianVault.trim(),
                obsidianFolder: obsidianFolder.trim(),
                theme
              });
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
          >
            儲存設定
          </button>
        </div>
      </div>
    </div>
  );
};
