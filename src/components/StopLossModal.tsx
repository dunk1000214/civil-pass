import React, { useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { getSubjectById } from '../data/subjects';
import { SubjectId } from '../types';

interface StopLossModalProps {
  open: boolean;
  subjectId: SubjectId;
  source: string;
  onClose: () => void;
  onConfirm: (note: string) => void;
}

export const StopLossModal: React.FC<StopLossModalProps> = ({
  open,
  subjectId,
  source,
  onClose,
  onConfirm
}) => {
  const [note, setNote] = useState('');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[var(--card)] border border-[var(--border)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-[var(--warning)]" />
            <h3 className="text-sm font-semibold">啟動 10 分鐘觀念停損（先記下，立刻換題！）</h3>
          </div>
          <button onClick={onClose} className="p-1 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--muted)]">
          土木技師是 60 分及格制。卡超過 10 分鐘就先把這步當黑盒子記下來、丟進「待補箱」，繼續往後讀通常過兩章自然就通了。
        </p>

        <div className="text-xs px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-medium">
          {getSubjectById(subjectId).name}｜{source}
        </div>

        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">
            一句話記下哪裡卡住（選填）
          </label>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="例：不確定這題為何用第四象限負號／單位 tf-m 換算怪怪的"
            className="w-full p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs cursor-pointer"
          >
            取消
          </button>
          <button
            onClick={() => {
              onConfirm(note.trim() || '卡超過 10 分鐘先停損，週末再問 NotebookLM');
              setNote('');
            }}
            className="px-4 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
          >
            存入待補箱並跳下一題 →
          </button>
        </div>
      </div>
    </div>
  );
};
