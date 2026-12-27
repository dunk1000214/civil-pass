import { getSubjectById } from '../data/subjects';
import { AiVisionProvider, StudyCard, UserSettings } from '../types';

/**
 * Extracts a clean engineering keyword from a flashcard for Google Images / YouTube visual search.
 */
export function extractCardSearchTerm(card: StudyCard): string {
  const lines = (card.front || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const boldLine = lines.find((l) => /\*\*[^*]+\*\*/.test(l));
  let raw = '';
  if (boldLine) {
    const m = boldLine.match(/\*\*([^*]+)\*\*/);
    if (m) raw = m[1];
  }
  if (!raw) {
    raw =
      lines.find((l) => !/^【[^】]+】$/.test(l) && !/^[📐⚠️⚡💡]/.test(l)) ||
      lines[0] ||
      card.sourceRef ||
      '';
  }

  const cleaned = raw
    .replace(/^[📐⚠️⚡💡🔥]+\s*/g, '')
    .replace(/^【[^】]+】\s*/g, '')
    .replace(/^(?:題型|考點|重點|名詞)[一二三四五六七八九十\d]+[：:]\s*/g, '')
    .replace(/^(?:請問|試述|說明|比較|何謂|簡述|請默背)\s*/g, '')
    .replace(/[？?！!：:。.，,（）()「」『』]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.slice(0, 26).trim() || getSubjectById(card.subjectId).name;
}

export function buildVisualSearchUrls(card: StudyCard): {
  keyword: string;
  googleImagesUrl: string;
  youtubeUrl: string;
} {
  const keyword = extractCardSearchTerm(card);
  const suffixImg =
    card.subjectId === 'construction'
      ? '施工 示意圖'
      : card.subjectId === 'surveying'
        ? '測量 示意圖'
        : card.subjectId === 'geotech'
          ? '大地 工程 剖面圖'
          : '土木 示意圖';
  const suffixYt =
    card.subjectId === 'construction'
      ? '施工 動畫 工程'
      : card.subjectId === 'surveying'
        ? '測量 原理 動畫'
        : '土木 原理 動畫';

  return {
    keyword,
    googleImagesUrl: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${keyword} ${suffixImg}`)}`,
    youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${keyword} ${suffixYt}`)}`
  };
}

const GEMINI_TEXT_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-flash-latest'
];

// Session cache: fastest working Gemini text models per API key
const discoveredTextModelsCache = new Map<string, string[]>();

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

async function getCandidateGeminiTextModels(apiKey: string): Promise<string[]> {
  const cached = discoveredTextModelsCache.get(apiKey);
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

      const valid = rawModels
        .filter((m) => {
          const name = (m.name || '').replace(/^models\//, '').toLowerCase();
          const methods = m.supportedGenerationMethods || [];
          if (!methods.includes('generateContent')) return false;
          if (!name.startsWith('gemini-')) return false;
          if (/(tts|audio|image|embedding|aqa|robotics|computer-use|live|pro)/.test(name)) {
            return false;
          }
          return true;
        })
        .map((m) => (m.name || '').replace(/^models\//, ''));

      // Prefer fast Flash-Lite first (highest speed & free quota), then Flash
      const scoreModel = (name: string): number => {
        const lower = name.toLowerCase();
        let score = 0;
        if (lower.includes('flash')) score += 100;
        if (lower.includes('lite')) score += 30;
        if (lower.includes('2.5')) score += 35;
        else if (lower.includes('3.0') || lower.includes('gemini-3')) score += 28;
        else if (lower.includes('flash-latest')) score += 25;
        else if (lower.includes('2.0')) score += 5;
        if (lower.includes('exp') || lower.includes('preview')) score -= 12;
        return score;
      };

      const sorted = valid.sort((a, b) => scoreModel(b) - scoreModel(a));
      if (sorted.length > 0) {
        discoveredTextModelsCache.set(apiKey, sorted);
        return sorted;
      }
    }
  } catch {
    // Fall back to static list
  }

  return GEMINI_TEXT_FALLBACK_MODELS;
}

function getConfiguredProviders(
  settings: UserSettings
): { provider: AiVisionProvider; apiKey: string }[] {
  const preferred = settings.aiVisionProvider || 'gemini';
  const map: Record<AiVisionProvider, string> = {
    gemini: (settings.geminiApiKey || '').trim(),
    groq: (settings.groqApiKey || '').trim(),
    openrouter: (settings.openrouterApiKey || '').trim()
  };

  // Try preferred first, then auto-fallback to any other configured provider (Groq prioritized for speed)
  const order: AiVisionProvider[] = [preferred];
  for (const p of ['groq', 'gemini', 'openrouter'] as AiVisionProvider[]) {
    if (!order.includes(p)) order.push(p);
  }
  return order.filter((p) => Boolean(map[p])).map((p) => ({ provider: p, apiKey: map[p] }));
}

async function callGeminiExplain(
  apiKey: string,
  prompt: string
): Promise<{ text?: string; error?: string; rateLimited?: boolean; timedOut?: boolean }> {
  const models = (await getCandidateGeminiTextModels(apiKey)).slice(0, 3);
  let lastErr = 'Gemini 回應失敗';
  let sawRateLimit = false;
  let sawTimeout = false;

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const supportsThinking = /(2\.5|gemini-3|flash-latest)/i.test(model);
    const primaryConfig: Record<string, unknown> = supportsThinking
      ? { temperature: 0.35, maxOutputTokens: 1800, thinkingConfig: { thinkingBudget: 0 } }
      : { temperature: 0.35, maxOutputTokens: 1800 };

    const attempts: Record<string, unknown>[] = supportsThinking
      ? [primaryConfig, { temperature: 0.35, maxOutputTokens: 2800 }]
      : [primaryConfig];

    for (let i = 0; i < attempts.length; i++) {
      let res: Response;
      try {
        res = await fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: attempts[i]
            })
          },
          18000
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          sawTimeout = true;
          lastErr = 'Gemini 連線逾時（超過 18 秒未回應）';
        } else {
          lastErr = 'Gemini 網路連線異常';
        }
        break; // move to next model immediately
      }

      if (res.status === 404) {
        lastErr = `模型 ${model} 不可用`;
        break;
      }
      if (res.status === 429) {
        sawRateLimit = true;
        lastErr = 'Gemini 免費額度暫時達上限，請稍候 1 分鐘或改用 Groq（免費 1,000 次/天・1～2 秒完成）';
        break;
      }
      if (res.status === 400 && i === 0 && attempts.length > 1) {
        // Model rejected thinkingConfig — retry once without it
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        return { error: 'Gemini API Key 無效或權限不足，請至設定確認' };
      }
      if (!res.ok) {
        lastErr = `Gemini API 暫時忙碌 (${res.status})`;
        break;
      }

      const data = await res.json();
      const candidate = data?.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      const text: string = parts
        .filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === 'string')
        .map((p: { text?: string }) => p.text || '')
        .join('')
        .trim();

      if (text.length >= 80) {
        // Cache this fast working model first for all subsequent cards
        const currentList = discoveredTextModelsCache.get(apiKey) || models;
        discoveredTextModelsCache.set(apiKey, [
          model,
          ...currentList.filter((m) => m !== model)
        ]);
        return { text };
      }
      lastErr = 'AI 回應過短，已自動嘗試備用模型';
    }
  }

  if (sawRateLimit) {
    return {
      error: 'Gemini 免費額度暫時達上限，請稍候 1 分鐘或改用 Groq（免費 1,000 次/天・1～2 秒完成）',
      rateLimited: true
    };
  }
  if (sawTimeout) {
    return {
      error: 'Gemini 伺服器回應逾時（網路或尖峰壅塞），請再試一次或改用 Groq 極速引擎',
      timedOut: true
    };
  }
  return { error: lastErr };
}

async function callOpenAiCompatibleExplain(
  provider: 'groq' | 'openrouter',
  apiKey: string,
  prompt: string
): Promise<{ text?: string; error?: string; rateLimited?: boolean; timedOut?: boolean }> {
  const isGroq = provider === 'groq';
  const endpoint = isGroq
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';
  const models = isGroq
    ? ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']
    : [
        'qwen/qwen2.5-72b-instruct:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemini-2.0-flash-exp:free'
      ];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`
  };
  if (!isGroq) {
    headers['HTTP-Referer'] =
      typeof window !== 'undefined' ? window.location.origin : 'https://civil-pass.vercel.app';
    headers['X-Title'] = 'CivilPass';
  }

  let lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 回應失敗`;
  let sawRateLimit = false;
  let sawTimeout = false;

  for (const model of models) {
    let res: Response;
    try {
      res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            temperature: 0.35,
            max_tokens: 1800,
            messages: [{ role: 'user', content: prompt }]
          })
        },
        isGroq ? 12000 : 18000
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        sawTimeout = true;
        lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 連線逾時`;
      } else {
        lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 網路連線異常`;
      }
      continue;
    }

    if (res.status === 429) {
      sawRateLimit = true;
      lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 暫時達免費速率上限，請稍候再試`;
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      return { error: `${isGroq ? 'Groq' : 'OpenRouter'} API Key 無效，請至設定檢查` };
    }
    if (!res.ok) {
      lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 錯誤 (${res.status})`;
      continue;
    }

    const data = await res.json();
    const text = (data?.choices?.[0]?.message?.content || '').trim();
    if (text.length >= 80) return { text };
  }

  if (sawRateLimit) return { error: lastErr, rateLimited: true };
  if (sawTimeout) return { error: lastErr, timedOut: true };
  return { error: lastErr };
}

/**
 * Generates a complete, item-by-item visual analogy, disaster cause-effect chain,
 * exam-room essay writing skeleton + scoring keywords, and memory mnemonic.
 */
export async function explainCardVisually(
  settings: UserSettings,
  card: StudyCard
): Promise<string> {
  const providers = getConfiguredProviders(settings);
  if (providers.length === 0) {
    throw new Error('NO_API_KEY');
  }

  const subName = getSubjectById(card.subjectId).name;
  const prompt = `你是台灣專教「沒跑過工地的上班族考生」考取土木技師的王牌申論老師。
考生對以下《${subName}》閃卡感到像在死背純文字，不知道現場長怎樣，也不知道考場上要怎麼用文字寫出高分。

【卡片題目】
${card.front}

【卡片標準答案】
${card.back}

請嚴格遵守以下要求（使用繁體中文、精簡有力，務必**完整回答題目中的每一個項目**，例如題目提到 4 種工法就必須 4 種逐一對應講完，絕對不可漏項或中途截斷）：

**👀 現場畫面白話比喻（逐項對應）**
針對題目與答案中的每一個工法／名詞，逐項用 1～2 句生活白話形容「它在工地長什麼樣子、在做什麼動作」。

**💥 不照做會出什麼災難？（因果反推）**
用「若沒做到 X → 現場就會發生 Y 災難」的常識因果，幫考生用邏輯推出步驟與適用條件。

**✍️ 考場申論怎麼寫？（必寫得分關鍵字 ＋ 答題骨架）**
1. 列出閱卷老師最愛看的 **3～6 個必寫得分關鍵字**（用粗體標出）。
2. 示範考場上看到這題時，如何用 **3 句內精簡條列** 把畫面轉成專業申論文字（讓考生忘記原句也能照骨架拿高分）。

**🧠 考場秒記口訣**
把本題所有重點串成一句好唸、不混亂的記憶口訣。`;

  let primaryError = 'AI 產生失敗，請稍後再試';
  for (let idx = 0; idx < providers.length; idx++) {
    const p = providers[idx];
    const result =
      p.provider === 'gemini'
        ? await callGeminiExplain(p.apiKey, prompt)
        : await callOpenAiCompatibleExplain(p.provider, p.apiKey, prompt);

    if (result.text) return result.text;
    if (idx === 0 && result.error) {
      primaryError = result.error;
    }
  }

  throw new Error(primaryError);
}
