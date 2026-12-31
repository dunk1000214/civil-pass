import { getSubjectById } from '../data/subjects';
import { AiVisionProvider, BlindExample, StudyCard, UserSettings } from '../types';
import { getDynamicGeminiModels } from './geminiModels';

export interface GradeHandwritingResult {
  feedbackMarkdown: string;
  memoSuggestion: string;
  scoreOutOf25?: number;
  providerLabel: string;
}

export interface MasteryAssessment {
  tier: 'mastered' | 'good' | 'partial' | 'weak';
  label: string;
  shortAction: string;
  badgeCls: string;
  /** Mapped hint level (0..4) for BlindExample SRS */
  exampleHintLevel: number;
  exampleFailed: boolean;
  /** Mapped SM-2 quality (1..4) for StudyCard SRS */
  cardQuality: 1 | 2 | 3 | 4;
  cardQualityLabel: string;
}

/**
 * Extracts a 0..25 score from AI grading markdown (supports "19 / 25 分" or fallback "%").
 */
export function extractScoreOutOf25(markdown: string): number | undefined {
  if (!markdown) return undefined;
  const direct = markdown.match(/(\d{1,2}(?:\.\d+)?)\s*\/\s*25/);
  if (direct) {
    const val = Math.round(parseFloat(direct[1]));
    if (!isNaN(val) && val >= 0 && val <= 25) return val;
  }
  const pct = markdown.match(/(\d{1,3})\s*%/);
  if (pct) {
    const p = parseInt(pct[1], 10);
    if (!isNaN(p) && p >= 0 && p <= 100) return Math.round((p / 100) * 25);
  }
  return undefined;
}

/**
 * Transparent 4-tier mastery rule based on estimated PE exam score (out of 25):
 * - 22..25 (88%+): 熟練（秒殺）→ 0 hint / SM-2 quality 4
 * - 16..21 (64..87%): 略懂（基本掌握）→ 1 hint / SM-2 quality 3
 * - 10..15 (40..63%): 半熟（不完整／卡關）→ 3 hints / SM-2 quality 2
 * - 0..9 (<40%): 不熟（觀念錯／空白）→ failed / SM-2 quality 1
 */
export function getMasteryAssessment(scoreOutOf25?: number): MasteryAssessment | null {
  if (typeof scoreOutOf25 !== 'number' || isNaN(scoreOutOf25)) return null;
  if (scoreOutOf25 >= 22) {
    return {
      tier: 'mastered',
      label: '熟練（秒殺級）',
      shortAction: '判定「熟練」並進下一題',
      badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
      exampleHintLevel: 0,
      exampleFailed: false,
      cardQuality: 4,
      cardQualityLabel: '秒殺'
    };
  }
  if (scoreOutOf25 >= 16) {
    return {
      tier: 'good',
      label: '略懂（基本掌握）',
      shortAction: '判定「略懂」並進下一題',
      badgeCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40',
      exampleHintLevel: 1,
      exampleFailed: false,
      cardQuality: 3,
      cardQualityLabel: '記得'
    };
  }
  if (scoreOutOf25 >= 10) {
    return {
      tier: 'partial',
      label: '半熟（步驟不完整）',
      shortAction: '判定「半熟」明天重測',
      badgeCls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
      exampleHintLevel: 3,
      exampleFailed: false,
      cardQuality: 2,
      cardQualityLabel: '模糊'
    };
  }
  return {
    tier: 'weak',
    label: '不熟（需重補強）',
    shortAction: '判定「不熟」今日重抽',
    badgeCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
    exampleHintLevel: 4,
    exampleFailed: true,
    cardQuality: 1,
    cardQualityLabel: '忘記'
  };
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
  return `你是台灣土木技師專技高考的「嚴格」閱卷委員兼解題教練。
學生剛剛針對以下「${subj}」計算題在草稿紙上手寫了算式（附圖為學生的手寫草稿；若附有第 2 張圖則是題目截圖）。

【重要給分原則 — 務必嚴格遵守，絕不可寬鬆灌水！】
1. 允許「步驟速刷」：學生可以不按計算機算出數值，直接寫出完整公式代號或用「□」代表數值（不扣計算機數值分）。
2. **嚴格核對步驟完整度**：你必須把學生寫出的步驟，逐條對照下方的【標準解題步驟 SOP】與【必背公式】計算完成比例：
   - **22～25 分（熟練）**：**全部**關鍵 SOP 步驟、公式、規範檢核（如 $\\varepsilon_t$、$\\phi$、最小鋼筋量等）與最終求值式都已完整寫出且無錯。
   - **16～21 分（略懂）**：大部分步驟與最終式子都對，但漏 1 個次要檢核或符號不精確（如 $b_f$ 寫成 $b$）。
   - **10～15 分（半熟）**：只寫出前半段步驟（例如只做到起手判斷或前 1～2 步就停筆，後面還沒寫出求值／檢核／最終答案式），或漏核心公式。
   - **0～9 分（不熟）**：只寫 1～2 行開頭、幾乎空白、觀念錯誤或公式背錯。
   - ⚠️ **絕對禁止**學生只寫了第 1 步（後面 50% 以上 SOP 都沒寫）卻給 18～25 分！沒寫出的步驟一律扣分！

【題號與頁碼】${ex.exampleLabel}（${ex.pageRef}）
【題型方向】${ex.hint1Direction || '（無）'}
【必背公式】${ex.hint2Formulas || '（無）'}
【標準解題步驟 SOP】
${ex.hint3Sop || '（無）'}
【易錯地雷】${ex.hint4Trap || '（無）'}
【參考答案】${ex.summaryAndAnswer || '（無）'}

請用繁體中文、客觀嚴格但具建設性地批改學生的手寫草稿，嚴格依照以下 4 段格式輸出：
1. **🎯 考場預估得分**：預估 **X / 25 分**（約 Y%）—（1 句點出步驟完成度，例如：只完成前 1/3 起手步驟，後面求 $a$、檢核 $\\varepsilon_t$ 與 $\\phi M_n$ 尚未寫出！）
2. **✅ 寫對的地方**：（1 句肯定學生已經寫對的觀念、自由體圖或公式）
3. **🔍 漏寫步驟與扣分點**：（明確列出還沒寫到的後半段 SOP 步驟，以及符號／係數／正負號瑕疵，條列 2～3 點即可）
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
          scoreOutOf25: extractScoreOutOf25(text),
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
          scoreOutOf25: extractScoreOutOf25(text),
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
          scoreOutOf25: extractScoreOutOf25(text),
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
  return `你是台灣土木技師專技高考的「嚴格」閱卷委員兼背科教練。
學生剛剛針對以下「${subj}」記憶／申論／公式卡片，在手寫草稿紙上進行「默寫練習」（附圖為學生的手寫作答）。
注意：不扣字跡工整分，允許簡寫、條列關鍵字或示意草圖；但**給分必須嚴格按「已答出的得分重點占標準答案的比例」給分**（全對才給 22～25 分；漏 1～2 個重點給 16～21 分；只寫一半給 10～15 分；只寫皮毛或答錯給 0～9 分），絕不可寬鬆灌水！

【題目（卡片正面）】
${card.front}

【標準答案／考場得分重點（卡片背面）】
${card.back}
${card.visualExplain ? `\n【補充白話理解】\n${card.visualExplain.slice(0, 600)}` : ''}

請用繁體中文、客觀嚴格地批改學生的手寫默寫，嚴格依照以下 4 段格式輸出：
1. **🎯 考場預估得分**：預估 **X / 25 分**（約 Y%）—（1 句總評，明確說出涵蓋了幾成得分重點）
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
          scoreOutOf25: extractScoreOutOf25(text),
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
          scoreOutOf25: extractScoreOutOf25(text),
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
          scoreOutOf25: extractScoreOutOf25(text),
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
  return `你是台灣土木技師專技高考的「嚴格」閱卷委員兼背科教練。
學生剛剛針對以下「${subj}」記憶／申論／公式卡片，用鍵盤「打字默寫」作答。
注意：允許簡寫、條列關鍵字或口語表達核心觀念；但**給分必須嚴格按「已答出的得分重點占標準答案的比例」給分**（全對才給 22～25 分；漏 1～2 個重點給 16～21 分；只寫一半給 10～15 分；只寫皮毛或答錯給 0～9 分），絕不可寬鬆灌水！

【題目（卡片正面）】
${card.front}

【學生的打字默寫作答】
${typedAnswer.trim()}

【標準答案／考場得分重點（卡片背面）】
${card.back}
${card.visualExplain ? `\n【補充白話理解】\n${card.visualExplain.slice(0, 600)}` : ''}

請用繁體中文、客觀嚴格地批改學生的作答，嚴格依照以下 4 段格式輸出：
1. **🎯 考場預估得分**：預估 **X / 25 分**（約 Y%）—（1 句總評，明確說出涵蓋了幾成得分重點）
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
          scoreOutOf25: extractScoreOutOf25(text),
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
          scoreOutOf25: extractScoreOutOf25(text),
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
          scoreOutOf25: extractScoreOutOf25(text),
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
