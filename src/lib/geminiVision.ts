import { AiVisionProvider, BlindExample } from '../types';

export interface DetectedQuestionBox {
  pageNum: number;
  label: string;
  /** Normalized coordinates [ymin, xmin, ymax, xmax] in range 0..1000 */
  box_2d: [number, number, number, number];
  questionSummary?: string;
}

export interface VisionPageInput {
  pageNum: number;
  dataUrl: string;
}

export interface VisionRequestConfig {
  provider: AiVisionProvider;
  apiKey: string;
}

export const AI_PROVIDER_META: Record<
  AiVisionProvider,
  {
    name: string;
    short: string;
    keyUrl: string;
    keyPlaceholder: string;
    quotaHint: string;
    batchSize: number;
  }
> = {
  gemini: {
    name: 'Google Gemini（4 頁合 1 次・極速模式）',
    short: 'Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: '貼上 AIzaSy... 開頭的 Gemini API Key',
    quotaHint: '免費申請・已開啟 4 頁合 1 次請求＋關閉思考加速，額度滿會自動切 Flash-Lite',
    batchSize: 4
  },
  groq: {
    name: 'Groq Llama 4 Vision（免費 1,000 次/天・不到 1 秒）',
    short: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    keyPlaceholder: '貼上 gsk_... 開頭的 Groq API Key',
    quotaHint: '免費申請免綁卡・每日約 1,000 次免費額度、回應極快（~1 秒/頁）',
    batchSize: 1
  },
  openrouter: {
    name: 'OpenRouter（免費 Qwen / Llama 視覺模型）',
    short: 'OpenRouter',
    keyUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: '貼上 sk-or-v1-... 開頭的 OpenRouter API Key',
    quotaHint: '免費申請・自動輪替多款免費開源視覺模型（Qwen2.5-VL 等）',
    batchSize: 1
  }
};

const GEMINI_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-flash-latest',
  'gemini-2.0-flash'
];

const GROQ_VISION_MODELS = [
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct'
];

const OPENROUTER_VISION_MODELS = [
  'qwen/qwen2.5-vl-72b-instruct:free',
  'qwen/qwen2.5-vl-32b-instruct:free',
  'meta-llama/llama-3.2-11b-vision-instruct:free',
  'google/gemini-2.0-flash-exp:free'
];

// Cache discovered working Gemini models per API key for this session
const discoveredModelsCache = new Map<string, string[]>();

async function getCandidateGeminiModels(apiKey: string): Promise<string[]> {
  const cached = discoveredModelsCache.get(apiKey);
  if (cached && cached.length > 0) return cached;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`
    );
    if (res.ok) {
      const data = await res.json();
      const rawModels: { name?: string; supportedGenerationMethods?: string[] }[] = Array.isArray(
        data?.models
      )
        ? data.models
        : [];

      const valid = rawModels
        .filter((m) => {
          const name = (m.name || '').replace(/^models\//, '').toLowerCase();
          const methods = m.supportedGenerationMethods || [];
          if (!methods.includes('generateContent')) return false;
          if (!name.startsWith('gemini-')) return false;
          if (/(tts|audio|image|embedding|aqa|robotics|computer-use|live)/.test(name)) return false;
          return true;
        })
        .map((m) => (m.name || '').replace(/^models\//, ''));

      // Prefer flash-lite first for much higher free-tier quota & speed, then flash
      const scoreModel = (name: string): number => {
        const lower = name.toLowerCase();
        let score = 0;
        if (lower.includes('flash')) score += 100;
        if (lower.includes('lite')) score += 25; // higher free RPD + faster
        if (lower.includes('2.5')) score += 35;
        else if (lower.includes('3.0') || lower.includes('gemini-3')) score += 30;
        else if (lower.includes('flash-latest')) score += 28;
        else if (lower.includes('2.0')) score += 15;
        if (lower.includes('exp') || lower.includes('preview')) score -= 8;
        if (lower.includes('pro')) score += 10;
        return score;
      };

      const sorted = valid.sort((a, b) => scoreModel(b) - scoreModel(a));
      if (sorted.length > 0) {
        discoveredModelsCache.set(apiKey, sorted);
        return sorted;
      }
    }
  } catch {
    // Fall back to static list
  }

  return GEMINI_FALLBACK_MODELS;
}

function buildBatchPrompt(pages: VisionPageInput[], candidateLabels: string[]): string {
  const hintList =
    candidateLabels.length > 0
      ? `\n參考題庫例題編號：${candidateLabels.slice(0, 60).join('、')}`
      : '';
  const pageListText = pages.map((p) => p.pageNum).join('、');
  const multi = pages.length > 1;

  return `你是台灣土木技師補習班講義的視覺排版分析師。
${multi ? `接下來依序附上 ${pages.length} 張講義頁（頁碼分別為：${pageListText}），每張圖前都會標註「【第 X 頁】」。` : `請檢視這張講義頁（第 ${pages[0].pageNum} 頁）。`}
請找出每頁所有「例題 / 範例 / 考題 / 習題」的【純題目區域】：
1. 每個框【必須包含】題號、完整題目文字、已知條件與緊鄰的結構/斷面/幾何圖表。
2. 每個框【嚴格排除】解答區（「【解】」、「解：」、「Sol:」、「詳解」以下全部排除）。
3. 若該頁無新題目（只有觀念或解答），該頁不要輸出任何項目。
4. box_2d 為該頁內 [ymin, xmin, ymax, xmax]，範圍 0～1000 整數，留少量邊距避免切字。
5. label 填寫畫面上看到的精確題號（例如「例題2-14」、「例題 8-3」）。${hintList}

嚴格只回傳 JSON 陣列（勿加說明文字）：
[
  {"page": ${pages[0].pageNum}, "label": "例題2-1", "box_2d": [120, 40, 420, 960]}
]`;
}

function parseJsonBoxes(rawText: string, defaultPageNum: number): DetectedQuestionBox[] {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  if (!cleaned) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    if (!arrMatch) return [];
    try {
      parsed = JSON.parse(arrMatch[0]);
    } catch {
      return [];
    }
  }

  // Handle object wrapper like { "questions": [...] }
  const arr = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
      ? Object.values(parsed as Record<string, unknown>).find((v) => Array.isArray(v))
      : null;
  if (!Array.isArray(arr)) return [];

  return arr
    .map((item): DetectedQuestionBox | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const b = obj.box_2d || obj.bbox || obj.box;
      if (!Array.isArray(b) || b.length !== 4) return null;
      const rawNums = b.map((v) => Number(v) || 0);
      // Normalize if a model outputs 0..1 floats instead of 0..1000
      const isUnit = rawNums.every((n) => n >= 0 && n <= 1.05);
      const nums = rawNums.map((v) =>
        Math.max(0, Math.min(1000, Math.round(isUnit ? v * 1000 : v)))
      );
      const [ymin, xmin, ymax, xmax] = nums;
      if (ymax - ymin < 20 || xmax - xmin < 40) return null;
      const pNum = Number(obj.page ?? obj.pageNum) || defaultPageNum;
      return {
        pageNum: pNum,
        label: String(obj.label || '偵測題目').trim(),
        box_2d: [ymin, xmin, ymax, xmax],
        questionSummary: obj.questionSummary ? String(obj.questionSummary).trim() : undefined
      };
    })
    .filter((x): x is DetectedQuestionBox => x !== null);
}

async function callGeminiBatch(
  apiKey: string,
  pages: VisionPageInput[],
  candidateLabels: string[],
  signal?: AbortSignal
): Promise<{ boxes: DetectedQuestionBox[]; modelUsed: string }> {
  const prompt = buildBatchPrompt(pages, candidateLabels);
  const parts: Record<string, unknown>[] = [{ text: prompt }];

  for (const p of pages) {
    const base64 = p.dataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const mimeMatch = p.dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    if (pages.length > 1) {
      parts.push({ text: `【第 ${p.pageNum} 頁】` });
    }
    parts.push({ inlineData: { mimeType, data: base64 } });
  }

  if (signal?.aborted) throw new Error('USER_ABORTED');
  const modelsToTry = await getCandidateGeminiModels(apiKey);
  let lastError = '找不到可用的 Gemini 視覺模型';
  let sawRateLimit = false;

  for (const model of modelsToTry.slice(0, 6)) {
    if (signal?.aborted) throw new Error('USER_ABORTED');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const genConfig: Record<string, unknown> = {
      temperature: 0.1,
      responseMimeType: 'application/json'
    };
    // Disable thinking on Gemini 2.5 models for 3-5x faster bounding-box responses
    if (/2\.5/.test(model)) {
      genConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: genConfig
        })
      });
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw new Error('USER_ABORTED');
      }
      throw err;
    }

    if (res.status === 404) {
      lastError = `模型 ${model} 不可用`;
      continue;
    }

    if (res.status === 429) {
      sawRateLimit = true;
      lastError = `模型 ${model} 達到免費額度上限，已嘗試切換備用模型`;
      // Automatically try the next model (e.g. flash-lite vs flash) before throwing RATE_LIMIT!
      continue;
    }

    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      // If thinkingConfig isn't accepted by a preview model, retry next
      if (res.status === 400 && /thinking/i.test(detail)) {
        continue;
      }
      if (res.status === 400 || res.status === 403) {
        throw new Error(`Gemini API Key 無效或無權限（${detail || res.status}）`);
      }
      lastError = `Gemini API 錯誤 (${res.status})：${detail || '請稍後再試'}`;
      continue;
    }

    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') ||
      '';
    const boxes = parseJsonBoxes(rawText, pages[0].pageNum);
    discoveredModelsCache.set(apiKey, [model, ...modelsToTry.filter((m) => m !== model)]);
    return { boxes, modelUsed: model };
  }

  if (sawRateLimit) {
    throw new Error('RATE_LIMIT');
  }
  throw new Error(lastError);
}

async function callOpenAICompatibleVision(
  endpoint: string,
  apiKey: string,
  models: string[],
  providerLabel: string,
  pages: VisionPageInput[],
  candidateLabels: string[],
  extraHeaders: Record<string, string> = {},
  signal?: AbortSignal
): Promise<{ boxes: DetectedQuestionBox[]; modelUsed: string }> {
  const prompt = buildBatchPrompt(pages, candidateLabels);
  const content: Record<string, unknown>[] = [{ type: 'text', text: prompt }];
  for (const p of pages) {
    if (pages.length > 1) {
      content.push({ type: 'text', text: `【第 ${p.pageNum} 頁】` });
    }
    content.push({
      type: 'image_url',
      image_url: { url: p.dataUrl }
    });
  }

  let lastError = `${providerLabel} 無可用視覺模型`;
  let sawRateLimit = false;

  for (const model of models) {
    if (signal?.aborted) throw new Error('USER_ABORTED');
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...extraHeaders
        },
        signal,
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: 1200,
          messages: [{ role: 'user', content }]
        })
      });
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw new Error('USER_ABORTED');
      }
      throw err;
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error(`${providerLabel} API Key 無效或無權限 (${res.status})`);
    }
    if (res.status === 429) {
      sawRateLimit = true;
      lastError = `${providerLabel} 達到免費頻率限制`;
      continue;
    }
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      lastError = `${providerLabel} 錯誤 (${res.status})：${detail || model}`;
      continue;
    }

    const data = await res.json();
    const rawText: string = data?.choices?.[0]?.message?.content || '';
    const boxes = parseJsonBoxes(rawText, pages[0].pageNum);
    return { boxes, modelUsed: model.split('/').pop() || model };
  }

  if (sawRateLimit) throw new Error('RATE_LIMIT');
  throw new Error(lastError);
}

/**
 * Multi-provider batch question detector:
 * - Gemini: up to 4 pages in ONE request + thinking disabled + automatic 429 model fallback
 * - Groq: Llama 4 Scout Vision (~1,000 req/day free, <1s response)
 * - OpenRouter: Free vision models (Qwen2.5-VL / Llama 3.2 Vision)
 */
export async function detectQuestionsBatch(
  config: VisionRequestConfig,
  pages: VisionPageInput[],
  candidateLabels: string[],
  signal?: AbortSignal
): Promise<{ boxes: DetectedQuestionBox[]; modelUsed: string }> {
  const key = config.apiKey.trim();
  if (!key) {
    throw new Error(`請先設定 ${AI_PROVIDER_META[config.provider].short} API Key`);
  }
  if (pages.length === 0) return { boxes: [], modelUsed: '' };

  if (config.provider === 'groq') {
    return callOpenAICompatibleVision(
      'https://api.groq.com/openai/v1/chat/completions',
      key,
      GROQ_VISION_MODELS,
      'Groq',
      pages,
      candidateLabels,
      {},
      signal
    );
  }

  if (config.provider === 'openrouter') {
    return callOpenAICompatibleVision(
      'https://openrouter.ai/api/v1/chat/completions',
      key,
      OPENROUTER_VISION_MODELS,
      'OpenRouter',
      pages,
      candidateLabels,
      {
        'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://civil-pass.vercel.app',
        'X-Title': 'CivilPass'
      },
      signal
    );
  }

  return callGeminiBatch(key, pages, candidateLabels, signal);
}

/**
 * Extracts normalized numeric tokens (e.g. "2-14", "8-1", "12") from a label for fuzzy matching.
 */
function extractNumTokens(text: string): string[] {
  const matches = text.match(/\d+(?:[-–.]\d+)?/g);
  return matches ? matches.map((m) => m.replace(/[–.]/g, '-')) : [];
}

/**
 * Tries to automatically match a detected box label (e.g. "例題2-14" or "例題 4")
 * to the closest existing BlindExample in the current subject/pool.
 * Strictly avoids partial digit collisions like "2-3" falsely matching "2-31".
 */
export function autoMatchExampleId(
  detectedLabel: string,
  examples: BlindExample[]
): string | null {
  if (!detectedLabel || examples.length === 0) return null;
  const cleanTarget = detectedLabel.replace(/[【】\[\]\s]/g, '').toLowerCase();
  const targetNums = extractNumTokens(cleanTarget);

  const ordered = [
    ...examples.filter((e) => !e.questionImage),
    ...examples.filter((e) => !!e.questionImage)
  ];

  // 1. Exact normalized label match
  for (const ex of ordered) {
    const cleanEx = ex.exampleLabel.replace(/[【】\[\]\s]/g, '').toLowerCase();
    if (cleanEx && cleanEx === cleanTarget) {
      return ex.id;
    }
  }

  // 2. Exact numeric token match (e.g. "2-3" matches ["2-3"], NEVER "2-31")
  if (targetNums.length > 0) {
    const primaryToken = targetNums[targetNums.length - 1];
    for (const ex of ordered) {
      const exNums = extractNumTokens(ex.exampleLabel);
      if (exNums.includes(primaryToken)) {
        return ex.id;
      }
    }
    // 3. Fallback: if detected is "2-4" and example only has a bare number like "例題 4"
    if (primaryToken.includes('-')) {
      const tail = primaryToken.split('-').pop()!;
      for (const ex of ordered) {
        const exNums = extractNumTokens(ex.exampleLabel);
        if (exNums.length === 1 && !exNums[0].includes('-') && exNums[0] === tail) {
          return ex.id;
        }
      }
    }
  }

  return null;
}
