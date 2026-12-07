import React, { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileCode2,
  Sparkles,
  Wand2
} from 'lucide-react';
import { MASTER_NOTEBOOKLM_PROMPT, SAMPLE_CH8_RAW_NOTE } from '../data/masterPrompt';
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
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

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

  const handleCopyPrompt = () => {
    navigator.clipboard?.writeText(MASTER_NOTEBOOKLM_PROMPT).then(() => {
      setCopiedPrompt(true);
      onNotify('已複製「NotebookLM 6 節萬用提示詞」，直接貼給 NotebookLM 即可！');
      setTimeout(() => setCopiedPrompt(false), 2000);
    });
  };

  const handleCommitImport = () => {
    if (totalCards === 0 && parsed.examples.length === 0) {
      onNotify('尚未偵測到可拆解的 ## 題型段落，請確認貼上的格式');
      return;
    }
    const cards = materializeCards(parsed, 'nlm');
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
      {/* Top Action Banner */}
      <section className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">NotebookLM 一貼全自動轉化箱</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            1. 複製提示詞給 NotebookLM → 2. 原文直接貼左邊（免找 Gemini 轉檔）→ 3. 右邊一鍵「入庫卡片」＋「直接寫入 Obsidian」。
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleCopyPrompt}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-medium cursor-pointer"
          >
            {copiedPrompt ? (
              <Check className="w-3.5 h-3.5 text-[var(--success)]" />
            ) : (
              <ClipboardCopy className="w-3.5 h-3.5" />
            )}
            複製 NotebookLM 萬用提示詞
          </button>
          <button
            onClick={() => {
              setRawText(SAMPLE_CH8_RAW_NOTE);
              setSubjectOverride('auto');
              onNotify('已載入《材力 CH8》示範原文，右側已即時完成格式清洗與拆卡！');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> 載入 CH8 示範測試
          </button>
        </div>
      </section>

      {/* Main Split Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Raw NotebookLM Paste */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold">貼上 NotebookLM / Gemini 原始輸出</label>
            <select
              value={subjectOverride}
              onChange={(e) => setSubjectOverride(e.target.value as SubjectId | 'auto')}
              className="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg)]"
            >
              <option value="auto">自動偵測科目（目前：{detectedSub.name}）</option>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  指定：{s.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={16}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="把 NotebookLM 整理的整章文字直接貼進來！就算公式是 \\( ... \\) 或 \\[ ... \\] 也會自動清洗成 Obsidian $...$ 與 $$...$$。"
            className="w-full p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono text-[var(--fg)] leading-relaxed"
          />
        </div>

        {/* Right: Auto-Extracted Assets + Obsidian Output */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3.5">
          <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] pb-2.5 flex-wrap">
            <button
              onClick={() => setOutTab('assets')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                outTab === 'assets'
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" /> 自動拆出資產 ({totalCards} 卡 / {parsed.examples.length} 題)
            </button>
            <button
              onClick={() => setOutTab('obsidian')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                outTab === 'obsidian'
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" /> 一鍵進 Obsidian (.md)
            </button>
          </div>

          {!rawText.trim() ? (
            <div className="p-8 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center space-y-2">
              <div className="text-xs font-semibold">尚未貼入原文</div>
              <p className="text-xs text-[var(--muted)]">
                平常從 NotebookLM 複製後直接貼到左邊，這裡會 0.1 秒幫你自動拆好卡片、盲測題與乾淨 Obsidian 筆記。
              </p>
            </div>
          ) : outTab === 'assets' ? (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-lg font-bold tabular-nums text-[var(--primary)]">
                    {parsed.formulaCards.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">必背公式/單位</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-lg font-bold tabular-nums text-[var(--primary)]">
                    {parsed.sopCards.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">題型 SOP 卡</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-lg font-bold tabular-nums text-[var(--warning)]">
                    {parsed.trapCards.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">考場避雷卡</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                  <div className="text-lg font-bold tabular-nums text-[var(--success)]">
                    {parsed.examples.length}
                  </div>
                  <div className="text-xs text-[var(--muted)]">講義盲測題</div>
                </div>
              </div>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {parsed.formulaCards.map((c, i) => (
                  <div
                    key={`f-${i}`}
                    className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] text-xs truncate"
                  >
                    📐 公式/單位 #{i + 1}：{c.sourceRef}
                  </div>
                ))}
                {parsed.sopCards.map((c, i) => (
                  <div
                    key={`s-${i}`}
                    className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] text-xs truncate"
                  >
                    🧭 題型 SOP #{i + 1}：{c.sourceRef}
                  </div>
                ))}
                {parsed.examples.slice(0, 6).map((ex) => (
                  <div
                    key={ex.id}
                    className="p-2 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] text-xs flex justify-between gap-2"
                  >
                    <span className="truncate">📝 {ex.exampleLabel}（綁定 4 層提示）</span>
                    <span className="shrink-0 text-[var(--muted)]">{ex.pageRef}</span>
                  </div>
                ))}
                {parsed.examples.length > 6 && (
                  <div className="text-xs text-center text-[var(--muted)]">
                    …還有 {parsed.examples.length - 6} 題講義例題將一併入庫
                  </div>
                )}
              </div>

              <button
                onClick={handleCommitImport}
                className="w-full py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-fg)] text-xs font-medium transition cursor-pointer"
              >
                一鍵全部入庫到複習與盲測池！
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[var(--muted)]">{vaultLabel}</span>
                  <button
                    onClick={onOpenSettings}
                    className="text-xs text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    修改 Vault / 資料夾
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleWriteObsidian}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-fg)] text-xs font-medium cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> 一鍵直接寫入 Obsidian
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(parsed.cleanMd)
                        .then(() => onNotify('已複製 Obsidian 完美格式 Markdown！'));
                    }}
                    className="inline-flex items-center gap-1 py-2 px-3 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-medium cursor-pointer"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" /> 複製
                  </button>
                  <button
                    onClick={() => {
                      downloadMarkdownFile(parsed.chapterTitle || '土木筆記', parsed.cleanMd);
                      onNotify('已下載 .md 檔案！');
                    }}
                    className="inline-flex items-center gap-1 py-2 px-3 rounded-lg bg-[var(--card)] border border-[var(--border)] text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> 下載 .md
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                rows={11}
                value={parsed.cleanMd}
                className="w-full p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono text-[var(--fg)] leading-relaxed"
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
