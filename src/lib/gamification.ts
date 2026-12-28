import { GamificationState, WorkbenchState } from '../types';
import { addDaysISO, todayISO } from './date';

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  currentFloor: number;
  nextCeiling: number;
  progressPct: number;
  xpToNext: number;
}

const LEVEL_THRESHOLDS: { minXp: number; title: string }[] = [
  { minXp: 0, title: '工地見習生' },
  { minXp: 60, title: '配筋新手' },
  { minXp: 150, title: '靜定分析員' },
  { minXp: 280, title: '規範熟手' },
  { minXp: 450, title: '結構破關手' },
  { minXp: 680, title: '大地開挖師' },
  { minXp: 960, title: '全科實戰家' },
  { minXp: 1300, title: '高分衝刺者' },
  { minXp: 1700, title: '榜單預約者' },
  { minXp: 2200, title: '準土木技師' }
];

export function createDefaultGamification(): GamificationState {
  return {
    xp: 0,
    wolfXp: 0,
    knightXp: 0,
    freezes: 1, // Start with 1 welcome shield so working parents feel safe from day 1
    frozenDates: [],
    lastFreezeGrantStreak: 0,
    bossesDefeated: 0
  };
}

export function getLevelInfo(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.round(xp || 0));
  let idx = 0;
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (safeXp >= LEVEL_THRESHOLDS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = LEVEL_THRESHOLDS[idx];
  const next = LEVEL_THRESHOLDS[idx + 1];
  if (!next) {
    // Beyond max defined tier, every +500 XP gains a prestige level
    const extraLevels = Math.floor((safeXp - current.minXp) / 500);
    const floor = current.minXp + extraLevels * 500;
    const ceiling = floor + 500;
    return {
      level: LEVEL_THRESHOLDS.length + extraLevels,
      title: current.title,
      xp: safeXp,
      currentFloor: floor,
      nextCeiling: ceiling,
      progressPct: Math.min(100, Math.round(((safeXp - floor) / 500) * 100)),
      xpToNext: ceiling - safeXp
    };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  return {
    level: idx + 1,
    title: current.title,
    xp: safeXp,
    currentFloor: current.minXp,
    nextCeiling: next.minXp,
    progressPct: Math.min(100, Math.round(((safeXp - current.minXp) / span) * 100)),
    xpToNext: next.minXp - safeXp
  };
}

/**
 * Computes consecutive study streak counting frozenDates as valid bridge days.
 */
export function computeStreakWithFreezes(
  activityLog: Record<string, number>,
  frozenDates: string[] = []
): number {
  const today = todayISO();
  const frozenSet = new Set(frozenDates);
  let streak = 0;
  const startOffset = (activityLog[today] || 0) > 0 || frozenSet.has(today) ? 0 : 1;
  for (let i = startOffset; i < 365; i++) {
    const day = addDaysISO(today, -i);
    if ((activityLog[day] || 0) > 0 || frozenSet.has(day)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Checks if yesterday had 0 activity while the day before yesterday was active (or frozen),
 * and if the user holds at least 1 freeze shield, automatically consumes 1 shield to protect the streak!
 */
export function autoApplyStreakFreeze(state: WorkbenchState): {
  nextState: WorkbenchState;
  usedFreezeForDate: string | null;
} {
  const g = state.gamification || createDefaultGamification();
  if (g.freezes <= 0) return { nextState: state, usedFreezeForDate: null };

  const today = todayISO();
  const yesterday = addDaysISO(today, -1);
  const twoDaysAgo = addDaysISO(today, -2);
  const frozenSet = new Set(g.frozenDates || []);

  const yesterdayActive = (state.activityLog[yesterday] || 0) > 0 || frozenSet.has(yesterday);
  const twoDaysAgoActive = (state.activityLog[twoDaysAgo] || 0) > 0 || frozenSet.has(twoDaysAgo);

  if (!yesterdayActive && twoDaysAgoActive) {
    const nextGamification: GamificationState = {
      ...g,
      freezes: Math.max(0, g.freezes - 1),
      frozenDates: Array.from(new Set([...(g.frozenDates || []), yesterday]))
    };
    return {
      nextState: {
        ...state,
        gamification: nextGamification,
        updatedAt: new Date().toISOString()
      },
      usedFreezeForDate: yesterday
    };
  }
  return { nextState: state, usedFreezeForDate: null };
}

export interface DailyBounty {
  id: 'card' | 'blind' | 'goal';
  label: string;
  done: boolean;
  progressText: string;
}

export function getDailyBounties(state: WorkbenchState): DailyBounty[] {
  const today = todayISO();
  const todayCount = state.activityLog[today] || 0;
  const goal = state.settings.dailyGoal || 3;
  const done =
    state.todayTasksDone.date === today
      ? state.todayTasksDone
      : { date: today, quickWinCount: 0, calcCardCount: 0, blindExCount: 0 };

  const cardTotal = done.quickWinCount + done.calcCardCount;
  return [
    {
      id: 'card',
      label: '秒殺 1 張閃卡',
      done: cardTotal >= 1,
      progressText: `${Math.min(1, cardTotal)}/1`
    },
    {
      id: 'blind',
      label: '盲測 1 題骨架',
      done: done.blindExCount >= 1,
      progressText: `${Math.min(1, done.blindExCount)}/1`
    },
    {
      id: 'goal',
      label: `微目標 ${goal} 點達標`,
      done: todayCount >= goal,
      progressText: `${Math.min(goal, todayCount)}/${goal}`
    }
  ];
}

/**
 * Downloads a recurring daily .ics calendar reminder file so iPhone/iPad/Mac users
 * get gentle daily notifications with a direct link to open CivilPass.
 */
export function downloadDailyReminderIcs(times: string[], appUrl: string): void {
  const validTimes = times.filter((t) => /^\d{2}:\d{2}$/.test(t));
  if (validTimes.length === 0) return;

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const stamp = `${yyyy}${mm}${dd}T000000Z`;

  const events = validTimes.map((t, idx) => {
    const [hh, min] = t.split(':');
    const endMinNum = parseInt(min, 10) + 5;
    const endHh = String((parseInt(hh, 10) + Math.floor(endMinNum / 60)) % 24).padStart(2, '0');
    const endMin = String(endMinNum % 60).padStart(2, '0');
    const summary =
      idx === 0
        ? '🔥 技師破關・30 秒暖身保連勝'
        : '⚡ 技師破關・睡前 3 分鐘刷 1 題';
    return [
      'BEGIN:VEVENT',
      `UID:civilpass-daily-${idx}-${hh}${min}@civilpass.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${yyyy}${mm}${dd}T${hh}${min}00`,
      `DTEND:${yyyy}${mm}${dd}T${endHh}${endMin}00`,
      'RRULE:FREQ=DAILY',
      `SUMMARY:${summary}`,
      `DESCRIPTION:打開 App 秒殺 1 題就好，保住連勝火苗！\\n${appUrl}`,
      `URL:${appUrl}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:PT0M',
      `DESCRIPTION:${summary}`,
      'END:VALARM',
      'END:VEVENT'
    ].join('\r\n');
  });

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CivilPass//Daily Study Reminder//ZH-TW',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'civil-pass-daily-reminder.ics';
  a.click();
  URL.revokeObjectURL(url);
}
