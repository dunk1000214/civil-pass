import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Calculator,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileCode2,
  Sparkles,
  Wand2
} from 'lucide-react';
import {
  ESSAY_NOTEBOOKLM_PROMPT,
  MASTER_NOTEBOOKLM_PROMPT,
  SAMPLE_CH8_RAW_NOTE
} from '../data/masterPrompt';
import { getSubjectById, SUBJECTS } from '../data/subjects';
import { downloadMarkdownFile, triggerObsidianWrite } from '../lib/obsidian';
import { materializeCards, parseNotebookLMDocument } from '../lib/parser';
import { BlindExample, StudyCard, SubjectId, UserSettings } from '../types';

interface ConvertViewProps {
  settings: UserSettings;
  onImportAssets: (cards: StudyCard[], examples: BlindExample[]) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
}

export const ConvertView: React.FC<ConvertViewProps> = ({
  settings,
  onImportAssets,
  onOpenSettings,
  onNotify
}) => {
  const [rawText, setRawText] = useState<string>('');
  const [subjectOverride, setSubjectOverride] = useState<SubjectId | 'auto'>('auto');
  const [outTab, setOutTab] = useState<'assets' | 'obsidian'>('assets');
  const [copiedWhich, setCopiedWhich] = useState<'calc' | 'essay' | null>(null);
  const [tagAsQuickWin, setTagAsQuickWin] = useState<boolean>(false);

  const parsed = useMemo(
    () =>
      parseNotebookLMDocument(
        rawText,
        subjectOverride === 'auto' ? null : subjectOverride
      ),
    [rawText, subjectOverride]
  );

  const detectedSub = getSubjectById(parsed.subjectId);
  const totalCards =
    parsed.formulaCards.length + parsed.sopCards.length + parsed.trapCards.length;

  // Auto-check "Add to Step 1 3-min quick-win pack" whenever Construction or Surveying is detected
  useEffect(() => {
    setTagAsQuickWin(parsed.subjectId === 'construction' || parsed.subjectId === 'surveying');
  }, [parsed.subjectId]);

  const handleCopyPrompt = (kind: 'calc' | 'essay') => {
    const promptText = kind === 'calc' ? MASTER_NOTEBOOKLM_PROMPT : ESSAY_NOTEBOOKLM_PROMPT;
    navigator.clipboard?.writeText(promptText).then(() => {
      setCopiedWhich(kind);
      onNotify(
        kind === 'calc'
          ? '已複製「計算科 6 節提示詞」（結分／結設／大地／測量計算）！'
          : '已複製「背誦申論 4 節提示詞」（施工法／工程地質／測量觀念）！'
      );
      setTimeout(() => setCopiedWhich(null), 2000);
    });
  };

  const handleCommitImport = () => {
    if (totalCards === 0 && parsed.examples.length === 0) {
      onNotify('尚未偵測到可拆解的 ## 題型／考點段落，請確認貼上的格式');
      return;
    }
    const cards = materializeCards(parsed, 'nlm', tagAsQuickWin);
    onImportAssets(cards, parsed.examples);
    setRawText('');
  };

  const handleWriteObsidian = () => {
    if (!parsed.cleanMd) return;
    const res = triggerObsidianWrite(
      parsed.chapterTitle,
      parsed.cleanMd,
      settings.obsidianVault,
      settings.obsidianFolder
    );
    if (res.mode === 'clipboard_fallback') {
      onNotify('本章字數較長，已自動複製全文並開啟 Obsidian 建新檔，直接貼上即可！');
    } else {
      onNotify('已呼叫 Obsidian 建立筆記！');
    }
  };

  const vaultLabel = settings.obsidianVault
    ? `Vault：${settings.obsidianVault}${settings.obsidianFolder ? ` / ${settings.obsidianFolder}` : ''}`
    : `預設 Vault${settings.obsidianFolder ? ` / ${settings.obsidianFolder}` : ''}（可在設定自訂）`;

  return (
    <div className="space-y-4">
      {/* Top Prompt Picker Banner */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
        <div>
          <h2 className="text-base font-bold">NotebookLM 一貼全自動轉化箱</h2>
          <p className="text-sm text-[var(--muted)] mt-1">
            依科目點一顆提示詞丟給 NotebookLM → 原文貼下方 → 一鍵同時「入庫卡片與盲測題」＋「直接寫入 Obsidian」。
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            onClick={() => handleCopyPrompt('calc')}
            className="tap-scale min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copiedWhich === 'calc' ? (
              <Check className="w-4 h-4 text-[var(--success)]" />
            ) : (
              <Calculator className="w-4 h-4 text-[var(--primary)]" />
            )}
            <span>計算科提示詞</span>
          </button>

          <button
            onClick={() => handleCopyPrompt('essay')}
            className="tap-scale min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copiedWhich === 'essay' ? (
              <Check className="w-4 h-4 text-[var(--success)]" />
            ) : (
              <BookMarked className="w-4 h-4 text-[var(--success)]" />
            )}
            <span>施工／申論提示詞</span>
          </button>

          <button
            onClick={() => {
              setRawText(SAMPLE_CH8_RAW_NOTE);
              setSubjectOverride('auto');
              onNotify('已載入《材力 CH8》示範原文，下方已自動完成拆解！');
            }}
            className="tap-scale min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>載入 CH8 示範測試</span>
          </button>
        </div>
      </section>

      {/* Main Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold">步驟 1：貼上 NotebookLM 原始文字</label>
            <select
              value={subjectOverride}
              onChange={(e) => setSubjectOverride(e.target.value as SubjectId | 'auto')}
              className="px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--fg)]"
            >
              <option value="auto">自動偵測（{detectedSub.name}）</option>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  指定：{s.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={11}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="把 NotebookLM 整理的文字整篇貼進來！不論是計算科 6 節、或施工法／測量申論 4 節，都會自動清洗公式並拆卡。"
            className="w-full p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-mono text-[var(--fg)] leading-relaxed"
          />
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3.5">
          <div className="grid grid-cols-2 gap-1.5 border-b border-[var(--border-subtle)] pb-3">
            <button
              onClick={() => setOutTab('assets')}
              className={`tap-scale min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                outTab === 'assets'
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              <Wand2 className="w-4 h-4" /> 自動拆出 ({totalCards}卡)
            </button>
            <button
              onClick={() => setOutTab('obsidian')}
              className={`tap-scale min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                outTab === 'obsidian'
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              <FileCode2 className="w-4 h-4" /> 一鍵進 Obsidian
            </button>
          </div>

          {!rawText.trim() ? (
            <div className="p-7 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center space-y-2">
              <div className="text-sm font-semibold">尚未貼入原文</div>
              <p className="text-sm text-[var(--muted)]">
                施工法、工程測量、結構、大地全部都能自己透過這裡自動建卡，完全免手動打字！
              </p>
            </div>
          ) : outTab === 'assets' ? (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-xl font-bold tabular-nums text-[var(--primary)]">
                    {parsed.formulaCards.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">公式/單位</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-xl font-bold tabular-nums text-[var(--primary)]">
                    {parsed.sopCards.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">SOP/申論卡</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-xl font-bold tabular-nums text-[var(--warning)]">
                    {parsed.trapCards.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">避雷卡</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-xl font-bold tabular-nums text-[var(--success)]">
                    {parsed.examples.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">盲測例題</div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={tagAsQuickWin}
                  onChange={(e) => setTagAsQuickWin(e.target.checked)}
                  className="w-4 h-4 accent-[var(--primary)]"
                />
                <span>
                  納入首頁 <strong>Step 1 每日 3 分鐘搶分包</strong>（施工法／測量推薦勾選）
                </span>
              </label>

              <button
                onClick={handleCommitImport}
                className="tap-scale w-full min-h-[48px] py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-fg)] text-sm font-semibold transition cursor-pointer"
              >
                一鍵全部入庫到複習與盲測池！
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--muted)]">{vaultLabel}</span>
                  <button
                    onClick={onOpenSettings}
                    className="text-[var(--primary)] font-medium hover:underline cursor-pointer"
                  >
                    修改 Vault
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleWriteObsidian}
                    className="tap-scale flex-1 min-h-[46px] inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" /> 一鍵寫入 Obsidian
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(parsed.cleanMd)
                        .then(() => onNotify('已複製 Obsidian 完美格式 Markdown！'));
                    }}
                    className="tap-scale min-h-[46px] inline-flex items-center gap-1 py-2.5 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-sm font-medium cursor-pointer"
                  >
                    <ClipboardCopy className="w-4 h-4" /> 複製
                  </button>
                  <button
                    onClick={() => {
                      downloadMarkdownFile(parsed.chapterTitle || '土木筆記', parsed.cleanMd);
                      onNotify('已下載 .md 檔案！');
                    }}
                    className="tap-scale min-h-[46px] inline-flex items-center gap-1 py-2.5 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-sm font-medium cursor-pointer"
                  >
                    <Download className="w-4 h-4" /> .md
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                rows={9}
                value={parsed.cleanMd}
                className="w-full p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] font-mono text-[var(--fg)] leading-relaxed"
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
