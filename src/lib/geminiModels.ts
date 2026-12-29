/**
 * Future-proof dynamic Gemini model discovery & smart ranking.
 *
 * Instead of hardcoding model names that go stale every few months, this module
 * queries Google's official `/v1beta/models` endpoint with the user's API key,
 * discovers ALL currently live `generateContent` Gemini models (including
 * Gemini Helium, Gemini 4 Hydrogen, Gemini 3.8 Flash, Gemini 3.5 Flash-Lite,
 * and any future Gemini 4/5/element-named models), and ranks fast/high-value
 * models to the top automatically.
 */

const STATIC_FALLBACK_MODELS = [
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite'
];

// Session cache per API key so discovery only runs once per session
const discoveredModelsCache = new Map<string, string[]>();

/**
 * Scores any Gemini model ID dynamically so newer generations (Helium, Hydrogen,
 * Gemini 4.x/5.x, 3.8 Flash, 3.5 Flash-Lite, etc.) automatically float to the top
 * without needing code updates.
 */
function scoreGeminiModel(modelId: string): number {
  const m = modelId.toLowerCase();
  let score = 0;

  // Exclude heavy paid-only flagship tiers from the top of the auto-queue
  // (keep them as lower-priority fallbacks so free-tier keys don't waste calls)
  const isHeavyFlagship = /(carbon|neon|argon|ultra|\bpro\b|titanium)/.test(m);

  // Newest generation element-named workhorse models (Dec 2026+)
  if (m === 'gemini-helium' || m.startsWith('gemini-helium-')) score += 160;
  else if (m.includes('helium')) score += 150;
  else if (m === 'gemini-4-hydrogen' || m.includes('hydrogen')) score += 145;
  else if (m.includes('lithium') || m.includes('beryllium') || m.includes('boron')) score += 140;

  // Numeric generation extraction (works automatically for 3.5, 3.8, 4.0, 4.5, 5.0, ...)
  const verMatch = m.match(/gemini-(\d+(?:\.\d+)?)/);
  if (verMatch) {
    const ver = parseFloat(verMatch[1]);
    if (!Number.isNaN(ver)) {
      score += Math.round(ver * 30); // e.g., 5.0 -> 150, 4.0 -> 120, 3.8 -> 114, 3.5 -> 105, 2.5 -> 75
    }
  }

  // Fast / cost-efficient tiers preferred for interactive grading, PDF scanning & card explanations
  if (m.includes('flash-lite')) score += 26;
  else if (m.includes('flash')) score += 22;

  // Prefer stable releases slightly over dated previews/exp unless newer generation
  if (m.includes('preview') || m.includes('exp')) score -= 6;
  if (m.includes('latest')) score += 8;

  // Push paid-only / slower flagship models behind fast workhorse models
  if (isHeavyFlagship) score -= 55;

  // Deprioritize retired 2.0 / 1.5 legacy models
  if (m.includes('1.5') || m.includes('2.0')) score -= 90;

  return score;
}

export async function getDynamicGeminiModels(apiKey: string): Promise<string[]> {
  const key = apiKey.trim();
  if (!key) return STATIC_FALLBACK_MODELS;

  const cached = discoveredModelsCache.get(key);
  if (cached && cached.length > 0) return cached;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=100`,
      { method: 'GET', signal: controller.signal }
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
          // Exclude non-general / specialized models (audio, TTS, image-gen, video-gen, embeddings, live)
          if (
            /(tts|audio|image-gen|imagen|veo|embedding|aqa|robotics|computer-use|live|nano-banana|bisect)/.test(
              name
            )
          ) {
            return false;
          }
          return true;
        })
        .map((m) => (m.name || '').replace(/^models\//, ''));

      if (discovered.length > 0) {
        const unique = Array.from(new Set(discovered));
        unique.sort((a, b) => scoreGeminiModel(b) - scoreGeminiModel(a));
        // Keep top 8 fastest/newest discovered models so fallback stays snappy
        const top = unique.slice(0, 8);
        discoveredModelsCache.set(key, top);
        return top;
      }
    }
  } catch {
    // Network/timeout error -> fall back to up-to-date static list
  } finally {
    window.clearTimeout(timer);
  }

  return STATIC_FALLBACK_MODELS;
}

/** Pins a verified fast-responding model to the front of the session cache for this API key. */
export function promoteWorkingGeminiModel(apiKey: string, model: string): void {
  const key = apiKey.trim();
  if (!key || !model) return;
  const current = discoveredModelsCache.get(key) || STATIC_FALLBACK_MODELS;
  discoveredModelsCache.set(key, [model, ...current.filter((m) => m !== model)]);
}

