import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileCode2,
  RotateCcw,
  Wand2
} from 'lucide-react';
import {
  ESSAY_NOTEBOOKLM_PROMPT,
  MASTER_NOTEBOOKLM_PROMPT
} from '../data/masterPrompt';
import { getSubjectById, SUBJECTS } from '../data/subjects';
import { downloadMarkdownFile, triggerObsidianWrite } from '../lib/obsidian';
import { materializeCards, parseNotebookLMDocument } from '../lib/parser';
import { getSupabaseConfig } from '../lib/supabase';
import { BlindExample, StudyCard, SubjectId, UserSettings } from '../types';

interface ConvertViewProps {
  settings: UserSettings;
  isCloudLoggedIn: boolean;
  onOpenCloudSync: () => void;
  onImportAssets: (cards: StudyCard[], examples: BlindExample[]) => void;
  onGotoAfterImport: (hasExamples: boolean) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
}

export const ConvertView: React.FC<ConvertViewProps> = ({
  settings,
  isCloudLoggedIn,
  onOpenCloudSync,
  onImportAssets,
  onGotoAfterImport,
  onOpenSettings,
  onNotify
}) => {
  const [rawText, setRawText] = useState<string>('');
  const [subjectOverride, setSubjectOverride] = useState<SubjectId | 'auto'>('auto');
  const [outTab, setOutTab] = useState<'assets' | 'obsidian'>('assets');
  const [copiedWhich, setCopiedWhich] = useState<'calc' | 'essay' | null>(null);
  const [importedSnapshot, setImportedSnapshot] = useState<string | null>(null);
  const [obsidianExported, setObsidianExported] = useState<boolean>(false);

  const hasCloudConfig = getSupabaseConfig().source !== 'none';

  const parsed = useMemo(
    () =>
      parseNotebookLMDocument(
        rawText,
        subjectOverride === 'auto' ? null : subjectOverride
      ),
    [rawText, subjectOverride]
  );

  const detectedSub = getSubjectById(parsed.subjectId);
  const isQuickWinSubject =
    parsed.subjectId === 'construction' || parsed.subjectId === 'surveying';
  const totalCards =
    parsed.formulaCards.length + parsed.sopCards.length + parsed.trapCards.length;

  const isAlreadyImported = !!rawText.trim() && importedSnapshot === rawText.trim();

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
    const cards = materializeCards(parsed, 'nlm', isQuickWinSubject);
    onImportAssets(cards, parsed.examples);
    setImportedSnapshot(rawText.trim());
    // Keep rawText intact so the user can immediately switch to "一鍵進 Obsidian" without re-pasting!
  };

  const baseFolder = (settings.obsidianFolder || '').trim().replace(/^\/+|\/+$/g, '');
  const useSubjectSubfolder = settings.obsidianAutoSubjectFolder !== false;
  const effectiveObsidianFolder = useSubjectSubfolder
    ? baseFolder
      ? `${baseFolder}/${detectedSub.name}`
      : detectedSub.name
    : baseFolder;

  const handleWriteObsidian = () => {
    if (!parsed.cleanMd) return;
    const res = triggerObsidianWrite(
      parsed.chapterTitle,
      parsed.cleanMd,
      settings.obsidianVault,
      effectiveObsidianFolder
    );
    setObsidianExported(true);
    if (res.mode === 'clipboard_fallback') {
      onNotify(`本章字數較長，已複製全文並開啟 Obsidian（${effectiveObsidianFolder || '根目錄'}），直接貼上即可！`);
    } else {
      onNotify(`已呼叫 Obsidian 寫入至「${effectiveObsidianFolder || '根目錄'}」！`);
    }
  };

  const handleClearBox = () => {
    setRawText('');
    setImportedSnapshot(null);
    setObsidianExported(false);
    setOutTab('assets');
  };

  const vaultLabel = `${settings.obsidianVault ? `Vault：${settings.obsidianVault}` : '預設 Vault'}${
    effectiveObsidianFolder ? ` ／ ${effectiveObsidianFolder}` : ''
  }`;

  return (
    <div className="space-y-4">
      {/* Unlogged Cloud Reminder Banner */}
      {hasCloudConfig && !isCloudLoggedIn && (
        <div className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--warning)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span>
              目前此裝置<strong>尚未登入雲端同步</strong>（即使現在匯入，之後登入也會自動智慧合併、不會覆蓋舊資料，但建議先登入）。
            </span>
          </div>
          <button
            onClick={onOpenCloudSync}
            className="tap-scale px-3.5 py-1.5 rounded-xl bg-[var(--warning)] text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            立即登入同步
          </button>
        </div>
      )}

      {/* Top Prompt Picker Banner */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
        <div>
          <h2 className="text-base font-bold">NotebookLM 一貼全自動轉化箱</h2>
          <p className="text-sm text-[var(--muted)] mt-1">
            貼入一次原文，可連續完成「① 入庫卡片與盲測題」＋「② 一鍵寫入 Obsidian」（入庫後不會清空文字，兩邊都能安心點完再清空）。
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            onClick={() => handleCopyPrompt('calc')}
            className="tap-scale min-h-[46px] px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            {copiedWhich === 'calc' ? (
              <Check className="w-4 h-4 text-[var(--success)]" />
            ) : (
              <Calculator className="w-4 h-4 text-[var(--primary)]" />
            )}
            <span>複製：計算科提示詞（結分/結設/大地/測量計算）</span>
          </button>

          <button
            onClick={() => handleCopyPrompt('essay')}
            className="tap-scale min-h-[46px] px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            {copiedWhich === 'essay' ? (
              <Check className="w-4 h-4 text-[var(--success)]" />
            ) : (
              <BookMarked className="w-4 h-4 text-[var(--success)]" />
            )}
            <span>複製：施工／申論提示詞（施工法/地質/測量觀念）</span>
          </button>
        </div>
      </section>

      {/* Main Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold">步驟 1：貼上 NotebookLM 原始文字</label>
            <div className="flex items-center gap-2">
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
              {rawText.trim() && (
                <button
                  onClick={handleClearBox}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--error)] cursor-pointer"
                  title="清空輸入框準備下一章"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> 清空
                </button>
              )}
            </div>
          </div>
          <textarea
            rows={11}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (importedSnapshot && e.target.value.trim() !== importedSnapshot) {
                setImportedSnapshot(null);
              }
              setObsidianExported(false);
            }}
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
              {isAlreadyImported ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              <span>① 拆卡入庫 ({totalCards}卡)</span>
            </button>
            <button
              onClick={() => setOutTab('obsidian')}
              className={`tap-scale min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                outTab === 'obsidian'
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'bg-[var(--surface)] text-[var(--muted)]'
              }`}
            >
              {obsidianExported ? (
                <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
              ) : (
                <FileCode2 className="w-4 h-4" />
              )}
              <span>② 進 Obsidian</span>
            </button>
          </div>

          {!rawText.trim() ? (
            <div className="p-7 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center space-y-2">
              <div className="text-sm font-semibold">尚未貼入原文</div>
              <p className="text-sm text-[var(--muted)]">
                貼上後先按「① 拆卡入庫」，再切到「② 進 Obsidian」一鍵建檔，兩件事一次搞定！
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

              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--muted)]">
                {isQuickWinSubject ? (
                  <span>
                    自動歸類：偵測為 <strong className="text-[var(--fg)]">{detectedSub.name}</strong>，入庫後自動納入首頁{' '}
                    <strong className="text-[var(--primary)]">Step 1 每日 3 分鐘搶分包</strong>
                    {parsed.examples.length > 0 ? '與講義盲測池' : ''}。
                  </span>
                ) : (
                  <span>
                    自動歸類：偵測為 <strong className="text-[var(--fg)]">{detectedSub.name}</strong>，入庫後自動排入首頁{' '}
                    <strong className="text-[var(--primary)]">Step 2 公式/SOP 複習</strong>與講義盲測池。
                  </span>
                )}
              </div>

              {!isAlreadyImported ? (
                <button
                  onClick={handleCommitImport}
                  className="tap-scale w-full min-h-[48px] py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-fg)] text-sm font-semibold transition cursor-pointer"
                >
                  ① 一鍵全部入庫到 App（保留原文供寫入 Obsidian）
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--success)] text-sm font-semibold text-[var(--success)] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>本篇已完成入庫！原文已幫你保留，可直接寫入 Obsidian：</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => setOutTab('obsidian')}
                      className="tap-scale min-h-[46px] px-4 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileCode2 className="w-4 h-4" /> ② 前往寫入 Obsidian →
                    </button>
                    <button
                      onClick={() => onGotoAfterImport(parsed.examples.length > 0)}
                      className="tap-scale min-h-[46px] px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      直接去複習／盲測 <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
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
                        .then(() => {
                          setObsidianExported(true);
                          onNotify('已複製 Obsidian 完美格式 Markdown！');
                        });
                    }}
                    className="tap-scale min-h-[46px] inline-flex items-center gap-1 py-2.5 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-sm font-medium cursor-pointer"
                  >
                    <ClipboardCopy className="w-4 h-4" /> 複製
                  </button>
                  <button
                    onClick={() => {
                      downloadMarkdownFile(parsed.chapterTitle || '土木筆記', parsed.cleanMd);
                      setObsidianExported(true);
                      onNotify('已下載 .md 檔案！');
                    }}
                    className="tap-scale min-h-[46px] inline-flex items-center gap-1 py-2.5 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-sm font-medium cursor-pointer"
                  >
                    <Download className="w-4 h-4" /> .md
                  </button>
                </div>
                {!isAlreadyImported && (
                  <button
                    onClick={() => setOutTab('assets')}
                    className="text-xs text-[var(--primary)] font-medium hover:underline cursor-pointer"
                  >
                    ← 還沒入庫到 App？點此切回「① 拆卡入庫」
                  </button>
                )}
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
