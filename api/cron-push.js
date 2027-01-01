import { createClient } from '@supabase/supabase-js';
import * as webpushModule from 'web-push';

const webpush = webpushModule.default || webpushModule;

function getTaiwanNow() {
  const now = new Date();
  const twMs = now.getTime() + 8 * 60 * 60 * 1000;
  const tw = new Date(twMs);
  const yyyy = tw.getUTCFullYear();
  const mm = String(tw.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(tw.getUTCDate()).padStart(2, '0');
  const hh = tw.getUTCHours();
  const min = tw.getUTCMinutes();
  return {
    todayISO: `${yyyy}-${mm}-${dd}`,
    totalMinutes: hh * 60 + min,
    hhmm: `${String(hh).padStart(2, '0')}:${String(min).padStart(2, '0')}`
  };
}

function parseMinutes(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function addDaysISO(baseISO, delta) {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function computeStreak(activityLog, frozenDates, todayISO) {
  const frozenSet = new Set(Array.isArray(frozenDates) ? frozenDates : []);
  let streak = 0;
  const startOffset = (activityLog?.[todayISO] || 0) > 0 || frozenSet.has(todayISO) ? 0 : 1;
  for (let i = startOffset; i < 365; i++) {
    const day = addDaysISO(todayISO, -i);
    if ((activityLog?.[day] || 0) > 0 || frozenSet.has(day)) streak++;
    else break;
  }
  return streak;
}

function computeHoursPerSubject(state, todayISO) {
  const examDate = state?.settings?.examDate || '2027-11-20';
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const [ey, em, ed] = examDate.split('-').map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const eUtc = Date.UTC(ey, em - 1, ed);
  const daysLeft = Math.max(0, Math.round((eUtc - tUtc) / 86400000));

  const weekdayH = Number(state?.settings?.weekdayStudyHours ?? 1.0);
  const weekendH = Number(state?.settings?.weekendStudyHours ?? 1.0);
  const bufferPct = Number(state?.settings?.studyBufferPct ?? 20);

  let weekdays = 0;
  let weekends = 0;
  for (let i = 0; i < daysLeft; i++) {
    const dow = new Date(tUtc + i * 86400000).getUTCDay();
    if (dow === 0 || dow === 6) weekends++;
    else weekdays++;
  }

  const rawHours = weekdays * weekdayH + weekends * weekendH;
  const netHours = rawHours * (1 - Math.min(60, Math.max(0, bufferPct)) / 100);
  const exempt = state?.exemptSubjects || {};
  const allSubs = [
    'struct_analysis',
    'struct_design',
    'geotech',
    'surveying',
    'construction',
    'management'
  ];
  const activeCount = Math.max(1, allSubs.filter((id) => !exempt[id]).length);
  return {
    daysLeft,
    netHours: Math.round(netHours),
    perSubject: Number((netHours / activeCount).toFixed(1)),
    activeCount
  };
}

export default async function handler(req, res) {
  try {
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    const authHeader = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const querySecret = String(req.query?.secret || '').trim();

    if (cronSecret && authHeader !== cronSecret && querySecret !== cronSecret) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
    const subject = (process.env.VAPID_SUBJECT || 'mailto:civilpass@example.com').trim();

    if (!supabaseUrl || !serviceKey || !publicKey || !privateKey) {
      return res.status(503).json({
        error:
          '缺少環境變數（SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY）'
      });
    }
    if (serviceKey.startsWith('sb_publishable_')) {
      return res.status(500).json({
        error:
          'Vercel 環境變數 SUPABASE_SERVICE_ROLE_KEY 貼成 Publishable key 了！請改貼 Supabase Secret key（sb_secret_ 開頭）'
      });
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);

    // Support both legacy JWT service_role keys and new Supabase sb_secret_ keys
    const isNewSecretKey = serviceKey.startsWith('sb_secret_');
    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(isNewSecretKey
        ? {
            global: {
              fetch: (url, options = {}) => {
                const headers = new Headers(options.headers || {});
                headers.set('apikey', serviceKey);
                headers.delete('Authorization');
                headers.delete('authorization');
                return fetch(url, { ...options, headers });
              }
            }
          }
        : {})
    });

    const force = req.query?.force === '1';
    const tw = getTaiwanNow();

    const { data: subs, error: subErr } = await supabase
      .from('civil_pass_push_subs')
      .select('*')
      .eq('enabled', true);

    if (subErr) {
      return res.status(500).json({ error: `Supabase query failed: ${subErr.message}` });
    }

  let sent = 0;
  let skippedDone = 0;
  let skippedWindow = 0;
  let removed = 0;

  // Cache user states so multiple devices for one user only query once
  const stateCache = new Map();

  for (const row of subs || []) {
    const times = Array.isArray(row.reminder_times) ? row.reminder_times : ['12:30', '21:30'];

    let matchedSlot = null;
    if (force) {
      matchedSlot = `${tw.todayISO}_force_${tw.hhmm}`;
    } else {
      for (const t of times) {
        const targetMin = parseMinutes(t);
        if (targetMin === null) continue;
        // Match within [-3, +45] mins of scheduled time so delayed crons still deliver once per slot
        const diff = tw.totalMinutes - targetMin;
        if (diff >= -3 && diff <= 45) {
          matchedSlot = `${tw.todayISO}_${t}`;
          break;
        }
      }
    }

    if (!matchedSlot || (!force && row.last_sent_slot === matchedSlot)) {
      skippedWindow++;
      continue;
    }

    let userState = stateCache.get(row.user_id);
    if (userState === undefined) {
      const { data: stateRow } = await supabase
        .from('civil_pass_state')
        .select('payload')
        .eq('user_id', row.user_id)
        .maybeSingle();
      userState = stateRow?.payload || null;
      stateCache.set(row.user_id, userState);
    }

    const todayDone = Number(userState?.activityLog?.[tw.todayISO] || 0);
    if (!force && row.smart_mute && todayDone > 0) {
      skippedDone++;
      await supabase
        .from('civil_pass_push_subs')
        .update({ last_sent_slot: matchedSlot, updated_at: new Date().toISOString() })
        .eq('id', row.id);
      continue;
    }

    const streak = computeStreak(
      userState?.activityLog,
      userState?.gamification?.frozenDates,
      tw.todayISO
    );
    const reality = computeHoursPerSubject(userState, tw.todayISO);
    const style = userState?.settings?.companionStyle || 'wolf';

    const title =
      style === 'knight'
        ? streak > 0
          ? `🛡️ 皇家聖騎能量告急！連續 ${streak} 天火苗快滅了`
          : '🛡️ 黃金數碼蛋訊號微弱！快刷 1 題注入能量'
        : streak > 0
          ? `🐺 蒼狼戰系能量告急！連續 ${streak} 天火苗快滅了`
          : '🐺 蒼藍數碼蛋訊號微弱！快刷 1 題注入能量';

    const body = `實戰每科只剩 ${reality.perSubject} 小時（共約 ${reality.netHours}h）！點開刷 30 秒熱身題，餵完就能安心放鬆。`;

    try {
      await webpush.sendNotification(
        row.subscription,
        JSON.stringify({
          title,
          body,
          url: '/',
          tag: `civilpass-${tw.todayISO}`
        })
      );
      sent++;
      await supabase
        .from('civil_pass_push_subs')
        .update({ last_sent_slot: matchedSlot, updated_at: new Date().toISOString() })
        .eq('id', row.id);
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await supabase.from('civil_pass_push_subs').delete().eq('id', row.id);
        removed++;
      }
    }
  }

    return res.status(200).json({
      ok: true,
      twTime: `${tw.todayISO} ${tw.hhmm}`,
      sent,
      skippedDone,
      skippedWindow,
      removed
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : String(err)
    });
  }
}
