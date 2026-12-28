import { CompanionStyle } from '../types';
import { getSupabaseClient } from './supabase';

export interface PushEnvironment {
  supported: boolean;
  isIOS: boolean;
  isStandalone: boolean;
  permission: NotificationPermission | 'unsupported';
}

export function getPushEnvironment(): PushEnvironment {
  if (typeof window === 'undefined') {
    return { supported: false, isIOS: false, isStandalone: false, permission: 'unsupported' };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as { standalone?: boolean }).standalone);
  const supported =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const permission: NotificationPermission | 'unsupported' =
    'Notification' in window ? Notification.permission : 'unsupported';

  return { supported, isIOS, isStandalone, permission };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function fetchPushServerConfig(): Promise<{
  configured: boolean;
  publicKey: string | null;
}> {
  const envPublic = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();
  try {
    const res = await fetch('/api/push-config', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { configured?: boolean; publicKey?: string | null };
      return {
        configured: Boolean(data.configured && data.publicKey),
        publicKey: data.publicKey || envPublic || null
      };
    }
  } catch {
    // Dev server or offline
  }
  return {
    configured: Boolean(envPublic),
    publicKey: envPublic || null
  };
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeDeviceToPush(
  userId: string,
  reminderTimes: string[],
  smartMute: boolean
): Promise<{ ok: boolean; error?: string; subscription?: PushSubscription }> {
  const env = getPushEnvironment();
  if (!env.supported) {
    return {
      ok: false,
      error: env.isIOS
        ? '請先將「技師破關」加入 iPhone 主畫面，並從桌面圖示打開後再點啟用推播（需 iOS 16.4 以上）'
        : '此瀏覽器不支援手機推播通知'
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: '請先登入右上角「雲端同步」，雲端才能定時送推播給你' };
  }

  const cfg = await fetchPushServerConfig();
  if (!cfg.configured || !cfg.publicKey) {
    return {
      ok: false,
      error: '伺服器尚未填入 VAPID 金鑰（請先完成下方一次性 Vercel 環境變數設定）'
    };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return {
      ok: false,
      error: '未允許通知權限，請到手機「設定 → 通知 → 技師破關」打開通知後再試'
    };
  }

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const appServerKey = urlBase64ToUint8Array(cfg.publicKey);
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey.buffer as ArrayBuffer
    });
  }

  const subJson = sub.toJSON();
  const { error } = await client.from('civil_pass_push_subs').upsert(
    {
      user_id: userId,
      endpoint: sub.endpoint,
      subscription: subJson,
      reminder_times: reminderTimes.length ? reminderTimes : ['12:30', '21:30'],
      smart_mute: smartMute,
      enabled: true,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'endpoint' }
  );

  if (error) {
    if (error.message.includes('civil_pass_push_subs')) {
      return {
        ok: false,
        error: 'Supabase 尚未建立 civil_pass_push_subs 資料表，請先貼上 SQL 執行一次'
      };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true, subscription: sub };
}

export async function updatePushPreferences(
  userId: string,
  reminderTimes: string[],
  smartMute: boolean
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  const sub = await getExistingPushSubscription();
  if (!client || !sub) return { ok: true };

  const { error } = await client
    .from('civil_pass_push_subs')
    .update({
      reminder_times: reminderTimes.length ? reminderTimes : ['12:30', '21:30'],
      smart_mute: smartMute,
      enabled: true,
      updated_at: new Date().toISOString()
    })
    .eq('user_id', userId)
    .eq('endpoint', sub.endpoint);

  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function unsubscribeDeviceFromPush(
  userId: string | null
): Promise<{ ok: boolean; error?: string }> {
  const sub = await getExistingPushSubscription();
  const client = getSupabaseClient();

  if (sub && client && userId) {
    await client
      .from('civil_pass_push_subs')
      .delete()
      .eq('user_id', userId)
      .eq('endpoint', sub.endpoint);
  }
  if (sub) {
    try {
      await sub.unsubscribe();
    } catch {
      // ignore
    }
  }
  return { ok: true };
}

export async function sendTestPushNotification(
  style: CompanionStyle
): Promise<{ ok: boolean; error?: string }> {
  const sub = await getExistingPushSubscription();
  if (!sub) {
    return { ok: false, error: '尚未開啟此裝置的推播通知' };
  }
  try {
    const res = await fetch('/api/send-test-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        title:
          style === 'knight'
            ? '🛡️ 技師破關・皇家聖騎推播連線成功！'
            : '🐺 技師破關・蒼狼戰系推播連線成功！',
        message: '以後完全不弄亂行事曆！每天時間到若你還沒打卡，小夥伴才會輕輕提醒你刷 1 題！'
      })
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || `發送失敗 (${res.status})` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: '無法連線到推播伺服器，請確認已部署到 Vercel' };
  }
}
