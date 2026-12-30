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
    name: 'Google Gemini（4 頁合 1 次・極速防卡死）',
    short: 'Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: '貼上 AIzaSy... 開頭的 Gemini API Key',
    quotaHint: '免費申請・4 頁合 1 次＋低思考極速＋25 秒防卡死自動切換模型',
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

import { getDynamicGeminiModels, promoteWorkingGeminiModel } from './geminiModels';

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

async function getCandidateGeminiModels(apiKey: string): Promise<string[]> {
  return getDynamicGeminiModels(apiKey);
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
1. 每個框【必須完整包含】題號、全部小題文字、已知條件，以及題目下方或旁邊所有緊鄰的【結構圖、T型梁/斷面圖、剪力圖/彎矩圖、尺寸標註（如 a, b, c, CL）與附表】！
2. 寧可多留一點空白，【絕對不要切斷附圖或最右邊的文字】！若題目下方緊接著附圖，ymax 務必延伸到「整張附圖與圖底標註完全結束後」的空白處，直到真正出現「【解】」、「解：」、「Sol:」之前。
3. 每個框【嚴格排除】解答區（「【解】」、「解：」、「Sol:」、「詳解」以下全部排除）；若題目本身有黑色矩形外框線，ymax 請緊貼外框線底緣，不要多包到框外的「【解】」。
4. 講義多為全幅寬度排版，xmin 請靠近左緣（約 15～45）、xmax 請靠近右緣（約 955～985），避免最右側文字被裁切。
5. 若該頁無新題目（只有觀念或解答），該頁不要輸出任何項目。
6. box_2d 為該頁內 [ymin, xmin, ymax, xmax]，範圍 0～1000 整數。
7. label 填寫畫面上看到的精確題號（例如「例題2-14」、「範例 1」、「例題 8-3」）。${hintList}

嚴格只回傳 JSON 陣列（勿加說明文字）：
[
  {"page": ${pages[0].pageNum}, "label": "例題2-1", "box_2d": [110, 25, 480, 975]}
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

  const boxes = arr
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

  // Apply generous safety padding so rightmost Chinese characters and bottom diagrams are never clipped,
  // while ensuring boxes on the same page don't overlap each other vertically.
  return boxes.map((box) => {
    const [ymin, xmin, ymax, xmax] = box.box_2d;
    const nextBoxTop = boxes
      .filter((other) => other !== box && other.pageNum === box.pageNum && other.box_2d[0] > ymin)
      .reduce((minTop, other) => Math.min(minTop, other.box_2d[0]), 992);

    const padYmin = Math.max(8, ymin - 12);
    // Full-width textbook boxes often clip the first 1-2 characters on the left or last 1-2 on the right -> snap wide boxes near margins
    const isWideBox = xmax - xmin >= 520 || xmin <= 220;
    const padXmin = isWideBox
      ? Math.min(Math.max(10, xmin - 36), 30)
      : Math.max(10, xmin - 30);
    const padXmax =
      xmax >= 780 ? Math.min(990, Math.max(xmax + 38, 975)) : Math.min(990, xmax + 34);
    const padYmax = Math.min(992, Math.min(nextBoxTop - 6, ymax + 10));

    return {
      ...box,
      box_2d: [padYmin, padXmin, Math.max(padYmin + 20, padYmax), padXmax]
    };
  });
}

async function fetchWithAbortAndTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  userSignal?: AbortSignal
): Promise<Response> {
  if (userSignal?.aborted) throw new Error('USER_ABORTED');
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onUserAbort = () => controller.abort();
  userSignal?.addEventListener('abort', onUserAbort, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (userSignal?.aborted) throw new Error('USER_ABORTED');
    if (timedOut) throw new Error('REQUEST_TIMEOUT');
    throw err;
  } finally {
    window.clearTimeout(timer);
    userSignal?.removeEventListener('abort', onUserAbort);
  }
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
    const isHelium = /helium/i.test(model);
    const isGemini4 = /(hydrogen|gemini-4)/i.test(model) && !isHelium;
    const isLegacyBudget = /(2\.5|gemini-3|flash-latest)/i.test(model) && !isHelium && !isGemini4;

    const primaryConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
      maxOutputTokens: 4096
    };
    if (isHelium) {
      primaryConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
    } else if (isGemini4) {
      primaryConfig.thinkingConfig = { thinkingLevel: 'LOW' };
    } else if (isLegacyBudget) {
      primaryConfig.temperature = 0.1;
      primaryConfig.thinkingConfig = { thinkingBudget: 0 };
    } else {
      primaryConfig.temperature = 0.1;
    }

    const plainConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
      maxOutputTokens: 4096
    };
    const configsToTry = primaryConfig.thinkingConfig ? [primaryConfig, plainConfig] : [primaryConfig];

    for (let cIdx = 0; cIdx < configsToTry.length; cIdx++) {
      let res: Response;
      try {
        res = await fetchWithAbortAndTimeout(
          endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: configsToTry[cIdx]
            })
          },
          25000,
          signal
        );
      } catch (err) {
        if (err instanceof Error && err.message === 'USER_ABORTED') {
          throw err;
        }
        if (err instanceof Error && err.message === 'REQUEST_TIMEOUT') {
          lastError = `模型 ${model} 回應逾時（超過 25 秒），已自動切換下一個模型`;
          break;
        }
        lastError = err instanceof Error ? err.message : '網路連線異常';
        break;
      }

      if (res.status === 404) {
        lastError = `模型 ${model} 不可用`;
        break;
      }

      if (res.status === 429) {
        sawRateLimit = true;
        lastError = `模型 ${model} 達到免費額度上限，已嘗試切換備用模型`;
        break;
      }

      if (!res.ok) {
        let detail = '';
        try {
          const errJson = await res.json();
          detail = errJson?.error?.message || '';
        } catch {
          // ignore
        }
        // Only treat 401/403 or explicit API key errors as invalid key!
        if (res.status === 401 || res.status === 403 || /api.?key|permission|invalid.*key/i.test(detail)) {
          throw new Error(`Gemini API Key 無效或無權限（${detail || res.status}）`);
        }
        // If HTTP 400 (e.g. "Request contains an invalid argument.") occurred with thinkingConfig,
        // retry this same model once with plainConfig, otherwise move on to next model!
        if (res.status === 400 && cIdx === 0 && configsToTry.length > 1) {
          continue;
        }
        // Transient 503 high-demand spikes often recover after a brief pause or on the next model
        if (res.status === 503) {
          lastError = `Gemini 伺服器目前尖峰塞車 (503)，稍等幾秒再按一次「批次掃描」即可無縫接續`;
          if (cIdx === 0 && configsToTry.length > 1 && !signal?.aborted) {
            await new Promise((r) => window.setTimeout(r, 2000));
            continue;
          }
          break;
        }
        lastError = `Gemini API 錯誤 (${res.status})：${detail || '請稍後再試'}`;
        break;
      }

      const data = await res.json();
      const rawText: string =
        data?.candidates?.[0]?.content?.parts
          ?.filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === 'string')
          .map((p: { text?: string }) => p.text || '')
          .join('') || '';
      const boxes = parseJsonBoxes(rawText, pages[0].pageNum);
      promoteWorkingGeminiModel(apiKey, model);
      return { boxes, modelUsed: model };
    }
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
      res = await fetchWithAbortAndTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            ...extraHeaders
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 1200,
            messages: [{ role: 'user', content }]
          })
        },
        25000,
        signal
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'USER_ABORTED') {
        throw err;
      }
      if (err instanceof Error && err.message === 'REQUEST_TIMEOUT') {
        lastError = `${providerLabel} (${model}) 回應逾時，已切換備用模型`;
        continue;
      }
      lastError = err instanceof Error ? err.message : '網路連線異常';
      continue;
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
