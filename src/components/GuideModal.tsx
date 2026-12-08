import React from 'react';
import { BookOpen, X } from 'lucide-react';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 safe-bottom max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[var(--primary)]" />
            <h3 className="text-base font-bold">第一次打開怎麼用？（Day 1 路線）</h3>
          </div>
          <button onClick={onClose} className="p-2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm leading-relaxed">
          <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-bold text-[var(--primary)]">第 1 步：先花 1 分鐘設定好自己</div>
            <p className="text-[var(--muted)]">
              點底部「5科」把去年真實分數填進去（確認營管已勾免試）；若要三裝置同步，點右上角雲朵登入你的 Supabase 帳號；字太小可點右上角 <strong>A</strong> 直接放大字體！
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-bold text-[var(--primary)]">第 2 步：今天立刻完成 3 分鐘保底</div>
            <p className="text-[var(--muted)]">
              回到「今日」點 <strong>Step 1（3 分鐘必做）</strong>，直接刷預載好的 3 張施工法／測量卡片 → 今日微目標立刻亮綠燈！
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-bold text-[var(--primary)]">第 3 步：餵進你正在讀的講義章節</div>
            <p className="text-[var(--muted)]">
              切到底部「轉化」→ 計算科點「計算科提示詞」、施工法／測量觀念點「施工／申論提示詞」丟給 NotebookLM → 原文貼回來按「一鍵入庫」＋「一鍵寫入 Obsidian」。
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-bold text-[var(--primary)]">第 4 步：晚上 iPad 配 GoodNotes 盲測 1 題</div>
            <p className="text-[var(--muted)]">
              切到底部「盲測」：平日用 <strong>⚡ 步驟速刷（10分不按計算機）</strong>，週末切 <strong>🧮 實算到底（25分）</strong>。卡住先剝 4 層提示，觀念卡超 10 分鐘立刻點「停損跳題」不內耗！
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="tap-scale w-full min-h-[46px] py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
        >
          懂了，立刻開始！
        </button>
      </div>
    </div>
  );
};
