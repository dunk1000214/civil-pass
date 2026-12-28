import { WorkbenchState } from '../types';
import { getSupabaseClient } from './supabase';

export const IMAGE_BUCKET = 'civil-pass-images';

// Cache whether bucket is available this session so we don't spam failed uploads before user runs SQL
let bucketDisabledThisSession = false;

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string; mime: string } | null {
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  const mime = m[1];
  const bstr = atob(m[2]);
  const bytes = new Uint8Array(bstr.length);
  for (let i = 0; i < bstr.length; i++) {
    bytes[i] = bstr.charCodeAt(i);
  }
  const ext = mime.includes('webp') ? 'webp' : mime.includes('png') ? 'png' : 'jpg';
  return { blob: new Blob([bytes], { type: mime }), ext, mime };
}

/**
 * Uploads a single base64 data URL image to Supabase Storage (`civil-pass-images`).
 * Returns its public CDN URL on success, or null if bucket isn't configured yet (safe fallback to inline data URL).
 */
export async function uploadDataUrlToStorage(
  userId: string,
  itemKey: string,
  dataUrl: string
): Promise<string | null> {
  if (bucketDisabledThisSession) return null;
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;

  const client = getSupabaseClient();
  if (!client) return null;

  const parsed = dataUrlToBlob(dataUrl);
  if (!parsed) return null;

  const safeKey = itemKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const path = `${userId}/${safeKey}_${Date.now()}.${parsed.ext}`;

  const { error } = await client.storage.from(IMAGE_BUCKET).upload(path, parsed.blob, {
    contentType: parsed.mime,
    upsert: true,
    cacheControl: '31536000'
  });

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('bucket not found') || msg.includes('not found') || msg.includes('row-level security')) {
      bucketDisabledThisSession = true;
    }
    return null;
  }

  const { data } = client.storage.from(IMAGE_BUCKET).getPublicUrl(path);
  return data?.publicUrl || null;
}

/**
 * Offloads any inline base64 question/card images in state into Supabase Storage
 * so the JSONB state row stays tiny (< 300 KB) even with 500–2,000+ question images!
 * Gracefully no-ops if the Storage bucket has not been created yet.
 */
export async function offloadInlineImagesToStorage(
  userId: string,
  state: WorkbenchState
): Promise<{ nextState: WorkbenchState; uploadedCount: number }> {
  if (bucketDisabledThisSession) return { nextState: state, uploadedCount: 0 };

  const hasInlineEx = state.examples.some((e) => e.questionImage?.startsWith('data:image/'));
  const hasInlineCard = state.cards.some((c) => c.imageData?.startsWith('data:image/'));
  if (!hasInlineEx && !hasInlineCard) {
    return { nextState: state, uploadedCount: 0 };
  }

  let uploadedCount = 0;
  const nextExamples = [...state.examples];
  for (let i = 0; i < nextExamples.length; i++) {
    const ex = nextExamples[i];
    if (!ex.questionImage || !ex.questionImage.startsWith('data:image/')) continue;
    const url = await uploadDataUrlToStorage(userId, `ex_${ex.id}`, ex.questionImage);
    if (bucketDisabledThisSession) break;
    if (url) {
      nextExamples[i] = { ...ex, questionImage: url };
      uploadedCount++;
    }
  }

  const nextCards = [...state.cards];
  if (!bucketDisabledThisSession) {
    for (let i = 0; i < nextCards.length; i++) {
      const c = nextCards[i];
      if (!c.imageData || !c.imageData.startsWith('data:image/')) continue;
      const url = await uploadDataUrlToStorage(userId, `card_${c.id}`, c.imageData);
      if (bucketDisabledThisSession) break;
      if (url) {
        nextCards[i] = { ...c, imageData: url };
        uploadedCount++;
      }
    }
  }

  if (uploadedCount === 0) {
    return { nextState: state, uploadedCount: 0 };
  }

  return {
    nextState: {
      ...state,
      examples: nextExamples,
      cards: nextCards
    },
    uploadedCount
  };
}
