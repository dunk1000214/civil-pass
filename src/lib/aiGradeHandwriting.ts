import { getSubjectById } from '../data/subjects';
import { AiVisionProvider, BlindExample, StudyCard, UserSettings } from '../types';
import { getDynamicGeminiModels } from './geminiModels';

export interface GradeHandwritingResult {
  feedbackMarkdown: string;
  memoSuggestion: string;
  providerLabel: string;
}

/**
 * Truncates text to roughly `maxVisualLen` visible characters without ever slicing
 * inside an inline `$...$` LaTeX expression (so KaTeX always renders cleanly).
 */
function truncateMathSafe(text: string, maxVisualLen = 46): string {
  const tokens = text.split(/(\$[^$\n]+\$)/g).filter(Boolean);
  let out = '';
  let visualLen = 0;

  for (const tok of tokens) {
    const isMath = tok.startsWith('$') && tok.endsWith('$') && tok.length > 2;
    if (isMath) {
      // Count a math expression as ~6 visual characters so formulas aren't unfairly chopped
      const approxLen = Math.min(12, Math.max(4, Math.round((tok.length - 2) / 3)));
      if (visualLen + approxLen > maxVisualLen + 6 && out.length > 0) {
        return `${out.replace(/[，、：:(\s]+$/, '')}…`;
      }
      out += tok;
      visualLen += approxLen;
    } else {
      const remaining = maxVisualLen - visualLen;
      if (remaining <= 0) {
        return `${out.replace(/[，、：:(\s]+$/, '')}…`;
      }
      if (tok.length > remaining) {
        return `${(out + tok.slice(0, remaining)).replace(/[，、：:(\s]+$/, '')}…`;
      }
      out += tok;
      visualLen += tok.length;
    }
  }
  return out;
}

function cleanStepLine(line: string): string {
  return line
    .replace(/^>\s*\[!\w+\]\s*/i, '')
    .replace(/^>\s*/, '')
    .replace(/^[-*•\d.、()（）]+\s*/, '')
    .replace(/\*\*/g, '')
    .trim();
}

/**
 * Splits a question's SOP text into concise, tappable checklist items for 3-second mistake tagging.
 */
export function parseSopSteps(sopText: string, trapText?: string): string[] {
  const rawLines = (sopText || '')
    .split(/\n+/)
    .map(cleanStepLine)
    .filter((l) => l.length >= 4);

  const steps: string[] = [];
  for (const line of rawLines) {
    if (steps.length >= 6) break;
    steps.push(truncateMathSafe(line, 44));
  }

  if (trapText && trapText.trim().length >= 4 && steps.length < 7) {
    const firstTrap = trapText
      .split(/\n+/)
      .map((l) => cleanStepLine(l).replace(/^[⚠️🚨❌]+\s*/, '').trim())
      .find((l) => l.length >= 4);
    if (firstTrap) {
      steps.push(`⚠️ 避雷：${truncateMathSafe(firstTrap, 36)}`);
    }
  }

  return steps;
}

export const COMMON_ERROR_TAGS = [
  '公式背錯／漏係數',
  '正負號／方向搞反',
  '單位換算／計算機按錯',
  '幾何尺寸／條件看錯'
] as const;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

function buildGradePrompt(ex: BlindExample): string {
  const subj = getSubjectById(ex.subjectId).name;
  return `你是台灣土木技師專技高考的資深解題教練。
學生剛剛針對以下「${subj}」計算題在草稿紙上手寫了算式（附圖為學生的手寫草稿；若附有第 2 張圖則是題目截圖）。
注意：若學生在做「步驟速刷」，會刻意用方框「□」或空白省略計算機數值，這完全正確，請只批改公式、參數代換、流程與規範檢核條件是否正確，不要抱怨沒算出數值。

【題號與頁碼】${ex.exampleLabel}（${ex.pageRef}）
【題型方向】${ex.hint1Direction || '（無）'}
【必背公式】${ex.hint2Formulas || '（無）'}
【標準解題步驟 SOP】
${ex.hint3Sop || '（無）'}
【易錯地雷】${ex.hint4Trap || '（無）'}
【參考答案】${ex.summaryAndAnswer || '（無）'}

請用繁體中文、親切精準且不囉嗦的方式批改學生的手寫草稿，嚴格依照以下 4 段格式輸出：
1. **🎯 考場預估得分**：（以土木技師單題常見滿分 25 分估分並附百分比與 1 句總評，例如：預估 **19 / 25 分**（約 76%）— 公式與起手式都對了，補上最後檢核步驟就能拿滿分！）
2. **✅ 寫對的地方**：（1 句肯定學生已經抓對的觀念、自由體圖或公式；若幾乎空白就鼓勵起手式）
3. **🔍 抓漏與訂正**：（明確指出手寫哪一行公式／係數／正負號／單位算錯，或寫到一半卡住時「下一步該怎麼接」，條列 2～3 點即可）
4. **📌 考場防呆金句**：（最後一行務必以「防呆金句：」開頭，給一句 35 字以內、最值得存進錯題備忘的提醒）`;
}

function extractMemoSuggestion(markdown: string): string {
  const m = markdown.match(/防呆金句[：:]\s*(.+)/);
  if (m && m[1]) {
    return m[1].replace(/\*\*/g, '').replace(/[「」]/g, '').trim().slice(0, 60);
  }
  const lines = markdown
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return (lines[lines.length - 1] || '').replace(/\*\*/g, '').slice(0, 60);
}

async function gradeViaGemini(
  apiKey: string,
  prompt: string,
  scratchpadDataUrl?: string,
  questionImageUrl?: string
): Promise<{ text: string; model: string }> {
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];

  if (scratchpadDataUrl) {
    const scratchPart = splitDataUrl(scratchpadDataUrl);
    if (!scratchPart) throw new Error('手寫草稿圖片格式錯誤');
    parts.push({ inlineData: { mimeType: scratchPart.mimeType, data: scratchPart.base64 } });
  }

  if (questionImageUrl && questionImageUrl.startsWith('data:image/')) {
    const qPart = splitDataUrl(questionImageUrl);
    if (qPart) {
      parts.push({ inlineData: { mimeType: qPart.mimeType, data: qPart.base64 } });
    }
  }

  const candidateModels = await getDynamicGeminiModels(apiKey);
  let lastErr = '';

  for (const model of candidateModels) {
    const isGemini4Family = /(helium|hydrogen|gemini-4)/i.test(model);
    const supportsLegacyThinkingBudget =
      /(2\.5|gemini-3|flash-latest)/i.test(model) && !isGemini4Family;

    const genConfig: Record<string, unknown> = isGemini4Family
      ? { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: 'LOW' } }
      : supportsLegacyThinkingBudget
        ? { temperature: 0.25, maxOutputTokens: 4096, thinkingConfig: { thinkingBudget: 0 } }
        : { temperature: 0.25, maxOutputTokens: 4096 };

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: attempt === 0 ? genConfig : { maxOutputTokens: 4096 }
            })
          },
          28000
        );
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          lastErr = errJson?.error?.message || `HTTP ${res.status}`;
          if ((res.status === 503 || res.status === 429 || res.status === 400) && attempt === 0) {
            if (res.status !== 400) {
              await new Promise((r) => setTimeout(r, 1200));
            }
            continue;
          }
          break;
        }
        const data = await res.json();
        const candidate = data?.candidates?.[0];
        const text =
          candidate?.content?.parts
            ?.filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === 'string')
            .map((p: { text?: string }) => p.text || '')
            .join('\n')
            .trim() || '';
        if (text && candidate?.finishReason !== 'MAX_TOKENS') {
          return { text, model };
        }
        if (text) return { text, model };
        break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : '連線逾時';
        break;
      }
    }
  }
  throw new Error(lastErr || 'Gemini 目前尖峰塞車，請稍後再試或切換 Groq');
}

async function gradeViaOpenAICompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  prompt: string,
  scratchpadDataUrl?: string,
  questionImageUrl?: string
): Promise<string> {
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
  if (scratchpadDataUrl) {
    content.push({ type: 'image_url', image_url: { url: scratchpadDataUrl } });
  }
  if (questionImageUrl && (questionImageUrl.startsWith('data:image/') || questionImageUrl.startsWith('http'))) {
    content.push({ type: 'image_url', image_url: { url: questionImageUrl } });
  }

  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        max_tokens: 900,
        messages: [{ role: 'user', content }]
      })
    },
    24000
  );

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `HTTP ${res.status}`);
  }
  const data = await res.json();
  const text = (data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('AI 未回傳批改內容');
  return text;
}

/**
 * Grades a student's handwritten scratchpad canvas against the question's SOP & answer
 * using the user's configured Vision AI provider (with automatic fallback across configured keys).
 */
export async function gradeHandwritingWithAI(
  ex: BlindExample,
  scratchpadDataUrl: string,
  settings: UserSettings
): Promise<GradeHandwritingResult> {
  const prompt = buildGradePrompt(ex);

  const preferred: AiVisionProvider = settings.aiVisionProvider || 'gemini';
  const order: AiVisionProvider[] = [
    preferred,
    ...(['gemini', 'groq', 'openrouter'] as AiVisionProvider[]).filter((p) => p !== preferred)
  ];

  const errors: string[] = [];
  let triedAny = false;

  for (const prov of order) {
    if (prov === 'gemini' && settings.geminiApiKey?.trim()) {
      triedAny = true;
      try {
        const { text, model } = await gradeViaGemini(
          settings.geminiApiKey.trim(),
          prompt,
          scratchpadDataUrl,
          ex.questionImage
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: `Gemini (${model})`
        };
      } catch (e) {
        errors.push(`Gemini: ${e instanceof Error ? e.message : '失敗'}`);
      }
    } else if (prov === 'groq' && settings.groqApiKey?.trim()) {
      triedAny = true;
      try {
        const text = await gradeViaOpenAICompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          settings.groqApiKey.trim(),
          'meta-llama/llama-4-scout-17b-16e-instruct',
          prompt,
          scratchpadDataUrl,
          ex.questionImage
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: 'Groq Vision'
        };
      } catch (e) {
        errors.push(`Groq: ${e instanceof Error ? e.message : '失敗'}`);
      }
    } else if (prov === 'openrouter' && settings.openrouterApiKey?.trim()) {
      triedAny = true;
      try {
        const text = await gradeViaOpenAICompatible(
          'https://openrouter.ai/api/v1/chat/completions',
          settings.openrouterApiKey.trim(),
          'google/gemini-2.0-flash-exp:free',
          prompt,
          scratchpadDataUrl,
          ex.questionImage
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: 'OpenRouter Vision'
        };
      } catch (e) {
        errors.push(`OpenRouter: ${e instanceof Error ? e.message : '失敗'}`);
      }
    }
  }

  if (!triedAny) {
    throw new Error('尚未設定 AI API Key（請先到「PDF 智慧切題」或「設定」填入 Gemini / Groq Key）');
  }
  throw new Error(`AI 批改失敗：${errors.join('；')}`);
}

function buildCardGradePrompt(card: StudyCard): string {
  const subj = getSubjectById(card.subjectId).name;
  return `你是台灣土木技師專技高考的閱卷委員兼背科教練。
學生剛剛針對以下「${subj}」記憶／申論／公式卡片，在手寫草稿紙上進行「默寫練習」（附圖為學生的手寫作答）。
注意：學生手寫常會用簡寫、條列式關鍵字、流程箭頭或示意草圖來默寫，只要核心觀念與專有名詞正確就應給予肯定，不要吹毛求疵字跡。

【題目（卡片正面）】
${card.front}

【標準答案／考場得分重點（卡片背面）】
${card.back}
${card.visualExplain ? `\n【補充白話理解】\n${card.visualExplain.slice(0, 600)}` : ''}

請用繁體中文、精準且具鼓勵性地批改學生的手寫默寫，嚴格依照以下 4 段格式輸出：
1. **🎯 考場預估得分**：（以土木技師單題常見滿分 25 分給出具體預估分數與百分比及 1 句總評，例如：預估 **19 / 25 分**（約 76%）— 核心工法已抓到，補上 2 個關鍵數值就能衝上 23 分！）
2. **✅ 已寫對的得分關鍵字**：（條列學生手寫已經答對的專有名詞、步驟、公式或示意圖）
3. **🔍 漏寫／寫錯的扣分點**：（對照標準答案，明確點出少了哪幾個關鍵得分詞、規範數值或因果順序，條列 2～3 點即可）
4. **📌 考場防忘提醒**：（最後一行務必以「防呆金句：」開頭，給一句 35 字以內最容易記住的口訣或提醒）`;
}

/**
 * Grades a student's handwritten flashcard/essay/formula recall against the card's front & back
 * using the configured Vision AI provider (with automatic dynamic Gemini model discovery & fallback).
 */
export async function gradeCardHandwritingWithAI(
  card: StudyCard,
  scratchpadDataUrl: string,
  settings: UserSettings
): Promise<GradeHandwritingResult> {
  const prompt = buildCardGradePrompt(card);

  const preferred: AiVisionProvider = settings.aiVisionProvider || 'gemini';
  const order: AiVisionProvider[] = [
    preferred,
    ...(['gemini', 'groq', 'openrouter'] as AiVisionProvider[]).filter((p) => p !== preferred)
  ];

  const errors: string[] = [];
  let triedAny = false;

  for (const prov of order) {
    if (prov === 'gemini' && settings.geminiApiKey?.trim()) {
      triedAny = true;
      try {
        const { text, model } = await gradeViaGemini(
          settings.geminiApiKey.trim(),
          prompt,
          scratchpadDataUrl
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: `Gemini (${model})`
        };
      } catch (e) {
        errors.push(`Gemini: ${e instanceof Error ? e.message : '失敗'}`);
      }
    } else if (prov === 'groq' && settings.groqApiKey?.trim()) {
      triedAny = true;
      try {
        const text = await gradeViaOpenAICompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          settings.groqApiKey.trim(),
          'meta-llama/llama-4-scout-17b-16e-instruct',
          prompt,
          scratchpadDataUrl
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: 'Groq Vision'
        };
      } catch (e) {
        errors.push(`Groq: ${e instanceof Error ? e.message : '失敗'}`);
      }
    } else if (prov === 'openrouter' && settings.openrouterApiKey?.trim()) {
      triedAny = true;
      try {
        const text = await gradeViaOpenAICompatible(
          'https://openrouter.ai/api/v1/chat/completions',
          settings.openrouterApiKey.trim(),
          'google/gemini-2.0-flash-exp:free',
          prompt,
          scratchpadDataUrl
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: 'OpenRouter Vision'
        };
      } catch (e) {
        errors.push(`OpenRouter: ${e instanceof Error ? e.message : '失敗'}`);
      }
    }
  }

  if (!triedAny) {
    throw new Error('尚未設定 AI API Key（請先到「設定」或「PDF 智慧切題」填入 Gemini / Groq Key）');
  }
  throw new Error(`AI 批改失敗：${errors.join('；')}`);
}

function buildCardTextGradePrompt(card: StudyCard, typedAnswer: string): string {
  const subj = getSubjectById(card.subjectId).name;
  return `你是台灣土木技師專技高考的閱卷委員兼背科教練。
學生剛剛針對以下「${subj}」記憶／申論／公式卡片，用鍵盤「打字默寫」作答。
注意：學生練習時常會用簡寫、條列關鍵字或口語表達核心觀念，只要專業意思與關鍵得分詞正確就應給予肯定。

【題目（卡片正面）】
${card.front}

【學生的打字默寫作答】
${typedAnswer.trim()}

【標準答案／考場得分重點（卡片背面）】
${card.back}
${card.visualExplain ? `\n【補充白話理解】\n${card.visualExplain.slice(0, 600)}` : ''}

請用繁體中文、精準且具鼓勵性地批改學生的作答，嚴格依照以下 4 段格式輸出：
1. **🎯 考場預估得分**：（以土木技師單題常見滿分 25 分給出具體預估分數與百分比及 1 句總評，例如：預估 **20 / 25 分**（約 80%）— 核心步驟都對了，補上 1 個規範數值就穩拿高分！）
2. **✅ 已答對的得分關鍵字**：（條列學生已經答對的專有名詞、步驟、公式或關鍵條件）
3. **🔍 漏寫／寫錯的扣分點**：（對照標準答案，明確點出少了哪幾個關鍵得分詞、規範數值或因果順序，條列 2～3 點即可）
4. **📌 考場防忘提醒**：（最後一行務必以「防呆金句：」開頭，給一句 35 字以內最容易記住的口訣或提醒）`;
}

/**
 * Grades a student's typed flashcard/essay/formula recall against the card's front & back
 * (fast text-only grading with automatic dynamic Gemini model discovery & Groq/OpenRouter fallback).
 */
export async function gradeCardTextWithAI(
  card: StudyCard,
  typedAnswer: string,
  settings: UserSettings
): Promise<GradeHandwritingResult> {
  if (!typedAnswer.trim()) {
    throw new Error('請先輸入你的默寫內容再送出批改');
  }
  const prompt = buildCardTextGradePrompt(card, typedAnswer);

  const preferred: AiVisionProvider = settings.aiVisionProvider || 'gemini';
  const order: AiVisionProvider[] = [
    preferred,
    ...(['gemini', 'groq', 'openrouter'] as AiVisionProvider[]).filter((p) => p !== preferred)
  ];

  const errors: string[] = [];
  let triedAny = false;

  for (const prov of order) {
    if (prov === 'gemini' && settings.geminiApiKey?.trim()) {
      triedAny = true;
      try {
        const { text, model } = await gradeViaGemini(settings.geminiApiKey.trim(), prompt);
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: `Gemini (${model})`
        };
      } catch (e) {
        errors.push(`Gemini: ${e instanceof Error ? e.message : '失敗'}`);
      }
    } else if (prov === 'groq' && settings.groqApiKey?.trim()) {
      triedAny = true;
      try {
        const text = await gradeViaOpenAICompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          settings.groqApiKey.trim(),
          'meta-llama/llama-4-scout-17b-16e-instruct',
          prompt
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: 'Groq'
        };
      } catch (e) {
        errors.push(`Groq: ${e instanceof Error ? e.message : '失敗'}`);
      }
    } else if (prov === 'openrouter' && settings.openrouterApiKey?.trim()) {
      triedAny = true;
      try {
        const text = await gradeViaOpenAICompatible(
          'https://openrouter.ai/api/v1/chat/completions',
          settings.openrouterApiKey.trim(),
          'google/gemini-2.0-flash-exp:free',
          prompt
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: 'OpenRouter'
        };
      } catch (e) {
        errors.push(`OpenRouter: ${e instanceof Error ? e.message : '失敗'}`);
      }
    }
  }

  if (!triedAny) {
    throw new Error('尚未設定 AI API Key（請先到「設定」或「PDF 智慧切題」填入 Gemini / Groq Key）');
  }
  throw new Error(`AI 批改失敗：${errors.join('；')}`);
}
