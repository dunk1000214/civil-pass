import React, { useMemo } from 'react';
import katex from 'katex';
import { stripNotebookCitations } from '../lib/parser';

interface RichContentProps {
  content: string;
  className?: string;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: 'ignore'
    });
  } catch {
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

function renderInlineChunk(text: string): string {
  const inlineParts = text.split(/\$([^$\n]+)\$/g);
  return inlineParts
    .map((sub, idx) => {
      if (idx % 2 === 1) {
        return renderKatexSafe(sub, false);
      }
      let safe = escapeHtml(sub);
      safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold">$1</strong>');
      safe = safe.replace(
        /`([^`]+)`/g,
        '<code class="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-xs font-mono">$1</code>'
      );
      return safe;
    })
    .join('');
}

function renderMathAndText(text: string): string {
  const blockParts = text.split(/\$\$([\s\S]*?)\$\$/g);
  return blockParts
    .map((part, idx) => {
      if (idx % 2 === 1) {
        return renderKatexSafe(part, true);
      }
      return renderInlineChunk(part).replace(/\n/g, '<br/>');
    })
    .join('');
}

function renderMarkdownWithCallouts(raw: string): string {
  if (!raw) return '';
  // Normalize any uncleaned \\(...\\) or \\[...\\] and strip NotebookLM [cite: ...] tags
  const normalized = stripNotebookCitations(
    String(raw)
      .replace(/\\\\?\[([\s\S]*?)\\\\?\]/g, (_, inner: string) => `\n$$\n${inner.trim()}\n$$\n`)
      .replace(/\\\\?\(([\s\S]*?)\\\\?\)/g, (_, inner: string) => `$${inner.trim()}$`)
  );

  const lines = normalized.split('\n');
  let html = '';
  let inCallout = false;
  let calloutKind = 'warning';
  let calloutTitle = '';
  let calloutBuf: string[] = [];
  const regularBuf: string[] = [];

  const flushRegular = () => {
    if (regularBuf.length === 0) return;
    html += renderMathAndText(regularBuf.join('\n'));
    regularBuf.length = 0;
  };

  const flushCallout = () => {
    if (!inCallout) return;
    const cls =
      calloutKind === 'danger'
        ? 'danger'
        : calloutKind === 'abstract' || calloutKind === 'info'
          ? 'info'
          : '';
    html += `<div class="obs-callout ${cls}"><div class="text-xs font-semibold mb-1">${renderInlineChunk(
      calloutTitle
    )}</div><div class="text-xs sm:text-sm space-y-1">${renderMathAndText(
      calloutBuf.join('\n')
    )}</div></div>`;
    inCallout = false;
    calloutBuf = [];
  };

  for (const line of lines) {
    const m = line.match(/^>\s*\[!(\w+)\]\s*(.*)$/);
    if (m) {
      flushRegular();
      flushCallout();
      inCallout = true;
      calloutKind = m[1].toLowerCase();
      calloutTitle = m[2] || m[1];
    } else if (inCallout && /^>\s?/.test(line)) {
      calloutBuf.push(line.replace(/^>\s?/, ''));
    } else {
      if (inCallout) flushCallout();
      regularBuf.push(line);
    }
  }
  flushCallout();
  flushRegular();

  return html;
}

export const RichContent: React.FC<RichContentProps> = ({ content, className = '' }) => {
  const html = useMemo(() => renderMarkdownWithCallouts(content), [content]);
  return (
    <div
      className={`leading-relaxed break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

/** Lightweight inline KaTeX + bold renderer safe to place inside <button> or pill chips */
export const InlineRichContent: React.FC<RichContentProps> = ({ content, className = '' }) => {
  const html = useMemo(() => {
    if (!content) return '';
    const normalized = stripNotebookCitations(
      String(content)
        .replace(/\\\\?\(([\s\S]*?)\\\\?\)/g, (_, inner: string) => `$${inner.trim()}$`)
        .replace(/\\\\?\[([\s\S]*?)\\\\?\]/g, (_, inner: string) => `$${inner.trim()}$`)
        .replace(/\$\$([\s\S]*?)\$\$/g, (_, inner: string) => `$${inner.trim()}$`)
    );
    return renderInlineChunk(normalized);
  }, [content]);

  return (
    <span
      className={`break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
