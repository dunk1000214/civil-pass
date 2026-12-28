import { CARD_TYPE_META, getSubjectById } from '../data/subjects';
import { StudyCard } from '../types';
import { todayISO } from './date';
import { stripNotebookCitations } from './parser';

export function buildObsidianNewUrl(
  title: string,
  markdown: string,
  vault?: string,
  folder?: string
): string {
  const cleanVault = (vault || '').trim();
  const cleanFolder = (folder || '').trim().replace(/^\/+|\/+$/g, '');
  const cleanTitle = (title || '土木技師筆記').replace(/[\\/:*?"<>|]/g, '_');
  const filePath = cleanFolder ? `${cleanFolder}/${cleanTitle}` : cleanTitle;

  const params = new URLSearchParams();
  if (cleanVault) params.set('vault', cleanVault);
  params.set('file', filePath);
  params.set('content', stripNotebookCitations(markdown));
  return `obsidian://new?${params.toString()}`;
}

export function triggerObsidianWrite(
  title: string,
  markdown: string,
  vault?: string,
  folder?: string
): { mode: 'direct' | 'clipboard_fallback' } {
  const cleanMd = stripNotebookCitations(markdown);
  const url = buildObsidianNewUrl(title, cleanMd, vault, folder);
  if (url.length > 12000) {
    navigator.clipboard?.writeText(cleanMd).catch(() => {});
    const shortUrl = buildObsidianNewUrl(title, '', vault, folder);
    window.location.href = shortUrl;
    return { mode: 'clipboard_fallback' };
  }
  window.location.href = url;
  return { mode: 'direct' };
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const safeName = filename.replace(/[\\/:*?"<>|]/g, '_');
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName.endsWith('.md') ? safeName : `${safeName}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCardsToObsidianMd(cards: StudyCard[]): string {
  const header = `---\ntitle: 技師破關卡片備份\nexported_at: ${todayISO()}\ncount: ${cards.length}\ntags:\n  - 土木技師\n  - 技師破關\n---\n\n`;
  const body = cards
    .map((c) => {
      const sub = getSubjectById(c.subjectId);
      const t = CARD_TYPE_META[c.type]?.label || c.type;
      const cleanFront = stripNotebookCitations(c.front);
      const cleanBack = stripNotebookCitations(c.back);
      const meta = [
        `> 科目：${sub.name} ｜ 類型：${t}`,
        c.sourceRef ? `> 來源：${c.sourceRef}` : '',
        c.goodnotesRef ? `> GoodNotes：\`${c.goodnotesRef}\`` : '',
        c.errorTags && c.errorTags.length > 0 ? `> 錯因：${c.errorTags.map((x) => `#${x}`).join(' ')}` : ''
      ]
        .filter(Boolean)
        .join('\n');
      return `## ${cleanFront.split('\n')[0]}\n\n${meta}\n\n${cleanFront}\n\n### 解答 / SOP\n\n${cleanBack}\n`;
    })
    .join('\n---\n\n');
  return header + body;
}
