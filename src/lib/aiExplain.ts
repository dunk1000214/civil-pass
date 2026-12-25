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

function pickAvailableProvider(
  settings: UserSettings
): { provider: AiVisionProvider; apiKey: string } | null {
  const preferred = settings.aiVisionProvider || 'gemini';
  const map: Record<AiVisionProvider, string> = {
    gemini: (settings.geminiApiKey || '').trim(),
    groq: (settings.groqApiKey || '').trim(),
    openrouter: (settings.openrouterApiKey || '').trim()
  };
  if (map[preferred]) return { provider: preferred, apiKey: map[preferred] };
  for (const p of ['groq', 'gemini', 'openrouter'] as AiVisionProvider[]) {
    if (map[p]) return { provider: p, apiKey: map[p] };
  }
  return null;
}

/**
 * Generates a complete, item-by-item visual analogy, disaster cause-effect chain,
 * exam-room essay writing skeleton + scoring keywords, and memory mnemonic.
 */
export async function explainCardVisually(
  settings: UserSettings,
  card: StudyCard
): Promise<string> {
  const picked = pickAvailableProvider(settings);
  if (!picked) {
    throw new Error('NO_API_KEY');
  }

  const subName = getSubjectById(card.subjectId).name;
  const prompt = `你是台灣專教「沒跑過工地的上班族考生」考取土木技師的王牌申論老師。
考生對以下《${subName}》閃卡感到像在死背純文字，不知道現場長怎樣，也不知道考場上要怎麼用文字寫出高分。

【卡片題目】
${card.front}

【卡片標準答案】
${card.back}

請嚴格遵守以下要求（使用繁體中文，務必**完整回答題目中的每一個項目**，例如題目提到 4 種工法就必須 4 種逐一對應講完，絕對不可漏項或中途截斷）：

**👀 現場畫面白話比喻（逐項對應）**
針對題目與答案中的每一個工法／名詞，逐項用 1～2 句生活白話形容「它在工地長什麼樣子、在做什麼動作」（例如像插吸管擠海綿、像高壓水槍沖泥巴配水泥、像巨型打蛋器原地攪拌等）。

**💥 不照做會出什麼災難？（因果反推）**
用「若沒做到 X → 現場就會發生 Y 災難」的常識因果，幫考生用邏輯推出步驟與適用條件。

**✍️ 考場申論怎麼寫？（必寫得分關鍵字 ＋ 答題骨架）**
1. 列出閱卷老師最愛看的 **3～6 個必寫得分關鍵字**（用粗體標出）。
2. 示範考場上看到這題時，如何用 **3 句內精簡條列** 把畫面轉成專業申論文字（讓考生忘記原句也能照骨架拿高分）。

**🧠 考場秒記口訣**
把本題所有重點串成一句好唸、不混亂的記憶口訣。`;

  if (picked.provider === 'gemini') {
    const models = [
      'gemini-2.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-flash-latest',
      'gemini-2.0-flash'
    ];
    let lastErr = 'Gemini 回應失敗';

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(picked.apiKey)}`;

      // Try disabling thinking first so thinking tokens NEVER eat output tokens;
      // if a model rejects thinkingConfig, retry with large maxOutputTokens (4096).
      const attempts: Record<string, unknown>[] = [
        { temperature: 0.35, maxOutputTokens: 2500, thinkingConfig: { thinkingBudget: 0 } },
        { temperature: 0.35, maxOutputTokens: 4096 }
      ];

      for (const genConfig of attempts) {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: genConfig
          })
        });

        if (res.status === 404) {
          lastErr = `模型 ${model} 不可用`;
          break; // try next model
        }
        if (res.status === 429) {
          lastErr = 'Gemini 免費額度達上限，建議改切 Groq Key（1,000 次/天）';
          break; // try next model
        }
        if (res.status === 400) {
          // Probably thinkingConfig unsupported on this model — try the 2nd attempt without it
          continue;
        }
        if (!res.ok) {
          lastErr = `Gemini API 錯誤 (${res.status})`;
          break;
        }

        const data = await res.json();
        const candidate = data?.candidates?.[0];
        const parts = candidate?.content?.parts || [];
        // Ignore thought parts if any, join only visible text parts
        const text: string = parts
          .filter((p: { thought?: boolean; text?: string }) => !p.thought && typeof p.text === 'string')
          .map((p: { text?: string }) => p.text || '')
          .join('')
          .trim();

        // Guard against truncated stub responses (e.g. < 80 chars)
        if (text.length >= 80) {
          return text;
        }
        lastErr = 'AI 回應過短，已自動嘗試備用模型';
      }
    }
    throw new Error(lastErr);
  }

  const isGroq = picked.provider === 'groq';
  const endpoint = isGroq
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';
  const models = isGroq
    ? [
        'llama-3.3-70b-versatile',
        'meta-llama/llama-4-scout-17b-16e-instruct',
        'llama-3.1-8b-instant'
      ]
    : [
        'qwen/qwen2.5-72b-instruct:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemini-2.0-flash-exp:free'
      ];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${picked.apiKey}`
  };
  if (!isGroq) {
    headers['HTTP-Referer'] =
      typeof window !== 'undefined' ? window.location.origin : 'https://civil-pass.vercel.app';
    headers['X-Title'] = 'CivilPass';
  }

  let lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 回應失敗`;
  for (const model of models) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.35,
        max_tokens: 2500,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) {
      lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 錯誤 (${res.status})`;
      continue;
    }
    const data = await res.json();
    const text = (data?.choices?.[0]?.message?.content || '').trim();
    if (text.length >= 80) return text;
  }
  throw new Error(lastErr);
}
