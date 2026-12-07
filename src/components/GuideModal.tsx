import React from 'react';
import { BookOpen, X } from 'lucide-react';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4 my-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--primary)]" />
            <h3 className="text-sm font-semibold">技師破關・快速操作指南</h3>
          </div>
          <button onClick={onClose} className="p-1 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs leading-relaxed">
          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-semibold text-[var(--primary)]">一、每週餵新章節（免手打、免請 Gemini 轉格式）</div>
            <p className="text-[var(--muted)]">
              到<strong>「一貼全自動轉化箱」</strong>點「複製 NotebookLM 萬用提示詞」→ 貼進 NotebookLM → 把吐出來的原文直接貼回轉化箱 → 按「一鍵入庫」自動生出公式卡、SOP 卡、避雷卡與講義盲測題；切到「一鍵進 Obsidian」直接建好乾淨 .md 筆記。
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-semibold text-[var(--primary)]">二、平日碎片時間（零抗拒微習慣）</div>
            <p className="text-[var(--muted)]">
              打開首頁<strong>「今日交錯菜單」</strong>：太累時<strong>只做 Step 1（3 分鐘刷 3 張施工法／測量）</strong>就算達標不斷線！午休加刷 2 張公式／SOP。
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-semibold text-[var(--primary)]">三、GoodNotes 盲測 70/30 法則 ＋ 10 分鐘停損</div>
            <p className="text-[var(--muted)]">
              到<strong>「講義盲測」</strong>讓系統優先抽後段章節：平日用 <strong>⚡ 步驟速刷（10 分鐘不按計算機）</strong>練反應，週末用 <strong>🧮 實算到底（25 分鐘）</strong>抓單位換算雷。卡住先點 4 層漸進提示；觀念卡超過 10 分鐘立刻點「停損跳題」丟待補箱。
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
            <div className="font-semibold text-[var(--primary)]">四、加到 iPhone / iPad 主畫面 & 三裝置同步</div>
            <p className="text-[var(--muted)]">
              用 iOS Safari 打開此網址 → 點底部「分享」→「加入主畫面」即成獨立 App。點右上角「雲端同步」登入你的免費 Supabase 帳號，iPhone、iPad、公務電腦進度即刻互通。
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
          >
            我知道了，開始破關！
          </button>
        </div>
      </div>
    </div>
  );
};
