import { BlindExample } from '../types';

export interface DetectedQuestionBox {
  label: string;
  /** Normalized coordinates [ymin, xmin, ymax, xmax] in range 0..1000 */
  box_2d: [number, number, number, number];
  questionSummary?: string;
}

const FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash'
];

// Cache discovered working models per API key for this session
const discoveredModelsCache = new Map<string, string[]>();

async function getCandidateModels(apiKey: string): Promise<string[]> {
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
          // Exclude audio/tts/image-gen/embedding/robotics/veo/learnlm specialized models
          if (/(tts|audio|image|embedding|aqa|robotics|computer-use|live)/.test(name)) return false;
          return true;
        })
        .map((m) => (m.name || '').replace(/^models\//, ''));

      // Sort: prefer newest stable flash models first, then flash-lite, then pro
      const scoreModel = (name: string): number => {
        const lower = name.toLowerCase();
        let score = 0;
        if (lower.includes('flash')) score += 100;
        if (lower.includes('flash-latest')) score += 40;
        if (lower.includes('3.5') || lower.includes('3.0') || lower.includes('gemini-3')) score += 35;
        else if (lower.includes('2.5')) score += 30;
        else if (lower.includes('2.0')) score += 15;
        if (lower.includes('lite')) score -= 10;
        if (lower.includes('exp') || lower.includes('preview')) score -= 5;
        if (lower.includes('pro')) score += 20;
        return score;
      };

      const sorted = valid.sort((a, b) => scoreModel(b) - scoreModel(a));
      if (sorted.length > 0) {
        discoveredModelsCache.set(apiKey, sorted);
        return sorted;
      }
    }
  } catch {
    // Fall back to static list if listModels fails
  }

  return FALLBACK_MODELS;
}

/**
 * Calls Google Gemini Vision API directly from the browser using the user's own API key
 * to detect bounding boxes of every exam/example question (including diagrams, excluding solutions).
 */
export async function detectQuestionsOnPage(
  apiKey: string,
  pageDataUrl: string,
  candidateLabels: string[]
): Promise<{ boxes: DetectedQuestionBox[]; modelUsed: string }> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('請先輸入 Gemini API Key');
  }

  const base64 = pageDataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const mimeMatch = pageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  const hintList =
    candidateLabels.length > 0
      ? `\n參考題庫中可能出現的例題名稱：${candidateLabels.slice(0, 50).join('、')}`
      : '';

  const prompt = `你是台灣土木技師補習班講義的視覺排版分析師。
請仔細檢視這張講義掃描頁，找出頁面上所有「例題 / 範例 / 考題 / 習題」的【純題目區域】：
1. 每個框選區域【必須包含】題號、完整題目文字、已知條件，以及緊鄰該題的結構圖／斷面圖／幾何圖／表格。
2. 每個框選區域【嚴格排除】解答區（例如「【解】」、「解：」、「Sol:」、「詳解」、「解析」以及下方的計算過程與答案）。
3. 如果本頁只有觀念講解或全是上一題的解答（沒有新題目），請回傳空陣列 []。
4. 座標 box_2d 格式為 [ymin, xmin, ymax, xmax]，範圍 0 到 1000（整數），請稍微留一點邊距避免切到字或圖。
5. label 請填寫畫面上看到的題號（例如「例題 2-1」、「例題 8-3」、「112土木技師」）。${hintList}

請嚴格只回傳 JSON 陣列（不要任何 Markdown 說明文字），格式如下：
[
  {
    "label": "例題 2-1",
    "box_2d": [120, 40, 420, 960],
    "questionSummary": "簡述此題問什麼（20字內）"
  }
]`;

  const modelsToTry = await getCandidateModels(key);
  let lastError = '找不到可用的 Gemini 視覺模型';

  for (const model of modelsToTry.slice(0, 6)) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    if (res.status === 404) {
      lastError = `模型 ${model} 不可用`;
      continue;
    }

    if (res.status === 429) {
      throw new Error('RATE_LIMIT');
    }

    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      if (res.status === 400 || res.status === 403) {
        throw new Error(`API Key 無效或無權限（${detail || res.status}）`);
      }
      lastError = `Gemini API 錯誤 (${res.status})：${detail || '請稍後再試'}`;
      continue;
    }

    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') ||
      '';

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    if (!cleaned) return { boxes: [], modelUsed: model };

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const arrMatch = cleaned.match(/\[[\s\S]*\]/);
      if (!arrMatch) return { boxes: [], modelUsed: model };
      parsed = JSON.parse(arrMatch[0]);
    }

    if (!Array.isArray(parsed)) return { boxes: [], modelUsed: model };

    const boxes = parsed
      .map((item): DetectedQuestionBox | null => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        const b = obj.box_2d;
        if (!Array.isArray(b) || b.length !== 4) return null;
        const nums = b.map((v) => Math.max(0, Math.min(1000, Math.round(Number(v) || 0))));
        const [ymin, xmin, ymax, xmax] = nums;
        if (ymax - ymin < 20 || xmax - xmin < 40) return null;
        return {
          label: String(obj.label || '偵測題目').trim(),
          box_2d: [ymin, xmin, ymax, xmax],
          questionSummary: obj.questionSummary ? String(obj.questionSummary).trim() : undefined
        };
      })
      .filter((x): x is DetectedQuestionBox => x !== null);

    // Promote working model to front of cache
    discoveredModelsCache.set(key, [model, ...modelsToTry.filter((m) => m !== model)]);
    return { boxes, modelUsed: model };
  }

  throw new Error(lastError);
}

/**
 * Extracts normalized numeric tokens (e.g. "2-1", "8-1", "12") from a label for fuzzy matching.
 */
function extractNumTokens(text: string): string[] {
  const matches = text.match(/\d+(?:[-–.]\d+)?/g);
  return matches ? matches.map((m) => m.replace(/[–.]/g, '-')) : [];
}

/**
 * Tries to automatically match a detected box label (e.g. "例題2-3" or "例題 4")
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

  // Prefer examples that don't have an image yet when breaking ties
  const ordered = [
    ...examples.filter((e) => !e.questionImage),
    ...examples.filter((e) => !!e.questionImage)
  ];

  // 1. Exact normalized label match (e.g. "例題2-3" === "例題2-3")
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
    // 3. Fallback: if detected is "2-4" and example only has a bare number like "例題 4" (no hyphen)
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
