import { getSubjectById } from '../data/subjects';
import { AiVisionProvider, BlindExample, UserSettings } from '../types';

export interface GradeHandwritingResult {
  feedbackMarkdown: string;
  memoSuggestion: string;
  providerLabel: string;
}

/**
 * Splits a question's SOP text into concise, tappable checklist items for 3-second mistake tagging.
 */
export function parseSopSteps(sopText: string, trapText?: string): string[] {
  const rawLines = (sopText || '')
    .split(/\n+/)
    .map((l) =>
      l
        .replace(/^[-*•\d.、()（）]+\s*/, '')
        .replace(/\*\*/g, '')
        .trim()
    )
    .filter((l) => l.length >= 4);

  const steps: string[] = [];
  for (const line of rawLines) {
    if (steps.length >= 6) break;
    const clipped = line.length > 42 ? `${line.slice(0, 40)}…` : line;
    steps.push(clipped);
  }

  if (trapText && trapText.trim().length >= 4 && steps.length < 7) {
    const firstTrap = trapText
      .split(/\n+/)
      .map((l) => l.replace(/^[-*•⚠️]+\s*/, '').replace(/\*\*/g, '').trim())
      .find((l) => l.length >= 4);
    if (firstTrap) {
      steps.push(`⚠️ 避雷：${firstTrap.length > 36 ? `${firstTrap.slice(0, 34)}…` : firstTrap}`);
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

const GEMINI_VISION_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash',
  'gemini-flash-latest'
];

const discoveredVisionModelsCache = new Map<string, string[]>();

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

async function getCandidateGeminiVisionModels(apiKey: string): Promise<string[]> {
  const cached = discoveredVisionModelsCache.get(apiKey);
  if (cached && cached.length > 0) return cached;

  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
      { method: 'GET' },
      6000
    );
    if (res.ok) {
      const data = await res.json();
      const rawModels: { name?: string; supportedGenerationMethods?: string[] }[] = Array.isArray(
        data?.models
      )
        ? data.models
        : [];
      const discovered = rawModels
        .filter((m) => {
          const name = (m.name || '').replace(/^models\//, '').toLowerCase();
          const methods = m.supportedGenerationMethods || [];
          if (!methods.includes('generateContent')) return false;
          if (!name.startsWith('gemini-')) return false;
          if (!name.includes('flash')) return false;
          if (/(tts|audio|image|embedding|aqa|robotics|computer-use|live)/.test(name)) return false;
          return true;
        })
        .map((m) => (m.name || '').replace(/^models\//, ''));

      // Prefer lite / 2.0-flash first because 2.5-flash frequently hits 503 high-demand spikes
      const merged = Array.from(new Set([...GEMINI_VISION_FALLBACK_MODELS, ...discovered]));
      const filtered = discovered.length > 0
        ? merged.filter((m) => discovered.includes(m) || m === 'gemini-flash-latest')
        : GEMINI_VISION_FALLBACK_MODELS;
      const finalOrder = filtered.length > 0 ? filtered : GEMINI_VISION_FALLBACK_MODELS;
      discoveredVisionModelsCache.set(apiKey, finalOrder);
      return finalOrder;
    }
  } catch {
    // ignore discovery error and fall back to static list
  }
  return GEMINI_VISION_FALLBACK_MODELS;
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

請用繁體中文、親切精準且不囉嗦的方式批改學生的手寫草稿，嚴格依照以下 3 段格式輸出：
1. **✅ 寫對的地方**：（1 句肯定學生已經抓對的觀念、自由體圖或公式；若幾乎空白就鼓勵起手式）
2. **🔍 抓漏與訂正**：（明確指出手寫哪一行公式／係數／正負號／單位算錯，或寫到一半卡住時「下一步該怎麼接」，條列 2～3 點即可）
3. **📌 考場防呆金句**：（最後一行務必以「防呆金句：」開頭，給一句 35 字以內、最值得存進錯題備忘的提醒）`;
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
  scratchpadDataUrl: string,
  questionImageUrl?: string
): Promise<string> {
  const scratchPart = splitDataUrl(scratchpadDataUrl);
  if (!scratchPart) throw new Error('手寫草稿圖片格式錯誤');

  const parts: Array<Record<string, unknown>> = [
    { text: prompt },
    { inlineData: { mimeType: scratchPart.mimeType, data: scratchPart.base64 } }
  ];

  if (questionImageUrl && questionImageUrl.startsWith('data:image/')) {
    const qPart = splitDataUrl(questionImageUrl);
    if (qPart) {
      parts.push({ inlineData: { mimeType: qPart.mimeType, data: qPart.base64 } });
    }
  }

  const candidateModels = await getCandidateGeminiVisionModels(apiKey);
  let lastErr = '';

  for (const model of candidateModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: { temperature: 0.25, maxOutputTokens: 900 }
            })
          },
          22000
        );
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          lastErr = errJson?.error?.message || `HTTP ${res.status}`;
          // Retry once on transient 503/429 high demand, otherwise immediately try next model
          if ((res.status === 503 || res.status === 429) && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          break;
        }
        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text || '')
            .join('\n')
            .trim() || '';
        if (text) return text;
        break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : '連線逾時';
        break;
      }
    }
  }
  throw new Error(lastErr || 'Gemini Vision 目前尖峰塞車，請稍後再試或切換 Groq');
}

async function gradeViaOpenAICompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  prompt: string,
  scratchpadDataUrl: string,
  questionImageUrl?: string
): Promise<string> {
  const content: Array<Record<string, unknown>> = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: scratchpadDataUrl } }
  ];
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
        const text = await gradeViaGemini(
          settings.geminiApiKey.trim(),
          prompt,
          scratchpadDataUrl,
          ex.questionImage
        );
        return {
          feedbackMarkdown: text,
          memoSuggestion: extractMemoSuggestion(text),
          providerLabel: 'Gemini Vision'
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
