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

  // Prefer a bold heading line (e.g. **考點一：連續壁施工與穩定液**) or first substantive line
  const boldLine = lines.find((l) => /\*\*[^*]+\*\*/.test(l));
  let raw = '';
  if (boldLine) {
    const m = boldLine.match(/\*\*([^*]+)\*\*/);
    if (m) raw = m[1];
  }
  if (!raw) {
    raw =
      lines.find(
        (l) => !/^【[^】]+】$/.test(l) && !/^[📐⚠️⚡💡]/.test(l)
      ) ||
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

  // Keep concise search term (max ~24 chars)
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
 * Generates a vivid plain-language visual explanation + disaster cause-effect chain
 * for unfamiliar civil engineering terms, construction methods, geology, or surveying concepts.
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
  const prompt = `你是台灣最會教「沒跑過工地的上班族考生」考上土木技師的現場工程師老師。
考生對下面這張《${subName}》閃卡的工法或專有名詞「完全沒看過實物，覺得像在死背無意義文字」。

【卡片題目】
${card.front}

【卡片標準答案】
${card.back}

請用繁體中文、極度白話有畫面感的方式，嚴格照以下 4 段簡短輸出（總字數 280 字以內，考場好記）：

**👀 它長什麼樣子？（生活白話比喻）**
用 2 句話形容它在工地現場或大自然實際長怎樣、像生活裡的什麼東西。

**💥 不照做會出什麼工地災難？（因果反推）**
條列 2～3 個「沒做到某步驟 → 現場馬上出什麼事（崩塌／斷樁／爆管／測歪）」，讓考生用常識就能推出步驟，不用死背。

**📐 簡易流程／剖面示意圖**
用簡短文字箭頭（如 \`步驟A → 步驟B → 步驟C\`）或 3～5 行超簡潔文字圖示畫出空間結構或順序。

**🧠 一句話考場秒記**
提煉一句最順口的白話記憶鉤子。`;

  if (picked.provider === 'gemini') {
    const models = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.0-flash'];
    let lastErr = 'Gemini 回應失敗';
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(picked.apiKey)}`;
      const genConfig: Record<string, unknown> = { temperature: 0.4, maxOutputTokens: 700 };
      if (/2\.5/.test(model)) genConfig.thinkingConfig = { thinkingBudget: 0 };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: genConfig
        })
      });
      if (res.status === 404 || res.status === 429) {
        lastErr = res.status === 429 ? 'Gemini 免費額度達上限，可改用 Groq Key' : `模型 ${model} 不可用`;
        continue;
      }
      if (!res.ok) {
        lastErr = `Gemini API 錯誤 (${res.status})`;
        continue;
      }
      const data = await res.json();
      const text: string =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || '')
          .join('')
          .trim() || '';
      if (text) return text;
    }
    throw new Error(lastErr);
  }

  const isGroq = picked.provider === 'groq';
  const endpoint = isGroq
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';
  const models = isGroq
    ? ['llama-3.3-70b-versatile', 'meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.1-8b-instant']
    : ['qwen/qwen2.5-72b-instruct:free', 'meta-llama/llama-3.3-70b-instruct:free', 'google/gemini-2.0-flash-exp:free'];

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
        temperature: 0.4,
        max_tokens: 700,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) {
      lastErr = `${isGroq ? 'Groq' : 'OpenRouter'} 錯誤 (${res.status})`;
      continue;
    }
    const data = await res.json();
    const text = (data?.choices?.[0]?.message?.content || '').trim();
    if (text) return text;
  }
  throw new Error(lastErr);
}
