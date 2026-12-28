import { CompanionStyle, UserSettings } from '../types';
import { todayISO } from './date';

export type DigimonRoute = 'wolf' | 'knight';

export function normalizeCompanionRoute(style?: CompanionStyle): DigimonRoute {
  return style === 'knight' ? 'knight' : 'wolf';
}

export interface RealityCountdown {
  daysLeft: number;
  weeksLeft: number;
  weekdaysLeft: number;
  weekendsLeft: number;
  weekdayHours: number;
  weekendHours: number;
  bufferPct: number;
  rawHours: number;
  netHours: number;
  activeSubjectCount: number;
  hoursPerSubject: number;
  targetHoursPerSubject: number;
  sufficiencyPct: number;
  skipCostMinsPerSubject: number;
  urgency: 'critical' | 'tight' | 'steady' | 'comfortable';
  wakeUpLine: string;
}

export function computeRealityCountdown(
  settings: UserSettings,
  activeSubjectCount: number
): RealityCountdown {
  const today = todayISO();
  const [ty, tm, td] = today.split('-').map(Number);
  const [ey, em, ed] = (settings.examDate || '2027-11-20').split('-').map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const eUtc = Date.UTC(ey, em - 1, ed);
  const daysLeft = Math.max(0, Math.round((eUtc - tUtc) / 86400000));
  const weeksLeft = Math.ceil(daysLeft / 7);

  let weekdaysLeft = 0;
  let weekendsLeft = 0;
  for (let i = 0; i < daysLeft; i++) {
    const dow = new Date(tUtc + i * 86400000).getUTCDay();
    if (dow === 0 || dow === 6) weekendsLeft++;
    else weekdaysLeft++;
  }

  const weekdayHours = Math.max(0.25, Number(settings.weekdayStudyHours ?? 1));
  const weekendHours = Math.max(0.25, Number(settings.weekendStudyHours ?? 1));
  const bufferPct = Math.min(60, Math.max(0, Number(settings.studyBufferPct ?? 20)));

  const rawHours = weekdaysLeft * weekdayHours + weekendsLeft * weekendHours;
  const netHours = Math.round(rawHours * (1 - bufferPct / 100));
  const subCount = Math.max(1, activeSubjectCount);
  const hoursPerSubject = Number((netHours / subCount).toFixed(1));
  const targetHoursPerSubject = 90;
  const sufficiencyPct = Math.min(100, Math.round((hoursPerSubject / targetHoursPerSubject) * 100));
  const skipCostMinsPerSubject = Math.max(1, Math.round((weekdayHours * 60) / subCount));

  let urgency: RealityCountdown['urgency'] = 'steady';
  let wakeUpLine = '';

  if (hoursPerSubject < 45) {
    urgency = 'critical';
    wakeUpLine = `每科已剩不到 45 小時！沒時間從頭細看講義，專攻高頻盲測與必背搶分題！`;
  } else if (hoursPerSubject < 80) {
    urgency = 'tight';
    wakeUpLine = `別被日曆「${daysLeft} 天」騙了！放掉 1 晚滑手機＝${subCount} 科各少 ${skipCostMinsPerSubject} 分鐘；但今晚守住 ${weekdayHours}h 就穩穩領先！`;
  } else if (hoursPerSubject < 115) {
    urgency = 'steady';
    wakeUpLine = `時間剛好夠上榜、但完全沒本錢揮霍！哄睡小孩後先刷 1 題再滑手機，就能避免考前崩潰。`;
  } else {
    urgency = 'comfortable';
    wakeUpLine = `目前戰力充裕，每天穩刷 ${weekdayHours}h 複利累積，考前就能輕鬆刷完 2 輪！`;
  }

  return {
    daysLeft,
    weeksLeft,
    weekdaysLeft,
    weekendsLeft,
    weekdayHours,
    weekendHours,
    bufferPct,
    rawHours: Math.round(rawHours),
    netHours,
    activeSubjectCount: subCount,
    hoursPerSubject,
    targetHoursPerSubject,
    sufficiencyPct,
    skipCostMinsPerSubject,
    urgency,
    wakeUpLine
  };
}

export interface CompanionStageDef {
  stage: number; // 0..5
  rankLabel: string; // 數碼蛋 / 幼年期 / 成長期 / 成熟期 / 完全體 / 究極體
  minXp: number;
  wolfName: string;
  wolfTag: string;
  wolfSprite: string;
  knightName: string;
  knightTag: string;
  knightSprite: string;
  knightArtPending?: boolean;
}

/**
 * Long-term Civil PE Digimon Evolution Curve:
 * Designed to reward consistent months of daily study rather than maxing out in week 1.
 */
export const COMPANION_STAGES: CompanionStageDef[] = [
  {
    stage: 0,
    rankLabel: '數碼蛋',
    minXp: 0,
    wolfName: '蒼藍數碼蛋',
    wolfTag: '穩定充能 150 XP 即可孵化！',
    wolfSprite: '/companions/wolf_0.webp',
    knightName: '黃金數碼蛋',
    knightTag: '穩定充能 150 XP 即可孵化！',
    knightSprite: '/companions/knight_0.webp'
  },
  {
    stage: 1,
    rankLabel: '幼年期',
    minXp: 150,
    wolfName: '波波狼獸',
    wolfTag: '剛孵化的數位蒼狼幼體',
    wolfSprite: '/companions/wolf_1.webp',
    knightName: '小龍蛋獸',
    knightTag: '覺醒皇家紋章的幼龍',
    knightSprite: '/companions/knight_0.webp',
    knightArtPending: true
  },
  {
    stage: 2,
    rankLabel: '成長期',
    minXp: 500,
    wolfName: '小蒼狼獸',
    wolfTag: '戴上光學耳翼，戰意覺醒',
    wolfSprite: '/companions/wolf_2.webp',
    knightName: '見習龍騎獸',
    knightTag: '握緊第一把光能短槍',
    knightSprite: '/companions/knight_5.webp',
    knightArtPending: true
  },
  {
    stage: 3,
    rankLabel: '成熟期',
    minXp: 1200,
    wolfName: '疾風狼獸',
    wolfTag: '雷射護目鏡啟動・專斬計算盲點',
    wolfSprite: '/companions/wolf_3.webp',
    knightName: '鋼鎧龍戰士',
    knightTag: '披上鋼結構輕甲的先鋒',
    knightSprite: '/companions/knight_5.webp',
    knightArtPending: true
  },
  {
    stage: 4,
    rankLabel: '完全體',
    minXp: 2500,
    wolfName: '雷射蒼狼獸',
    wolfTag: '光刃飛翼展開・全科高速掃蕩',
    wolfSprite: '/companions/wolf_4.webp',
    knightName: '蒼穹龍騎士',
    knightTag: '展開鋼翼橫掃後段魔王章',
    knightSprite: '/companions/knight_5.webp',
    knightArtPending: true
  },
  {
    stage: 5,
    rankLabel: '究極體',
    minXp: 4800,
    wolfName: '鋼翼蒼狼王',
    wolfTag: '雙管電漿砲 × 光翼・金榜制霸',
    wolfSprite: '/companions/wolf_5.webp',
    knightName: '皇家聖騎獸',
    knightTag: '六角結構聖盾 × 能量長槍・金榜守護神',
    knightSprite: '/companions/knight_5.webp'
  }
];

export type CompanionMood = 'starving' | 'hungry' | 'happy' | 'thriving';

export interface CompanionStatus {
  route: DigimonRoute;
  stage: number;
  rankLabel: string;
  totalStages: number;
  name: string;
  tag: string;
  spriteUrl: string;
  artPending: boolean;
  nextRankLabel: string | null;
  nextName: string | null;
  xp: number;
  xpToNext: number;
  stageProgressPct: number;
  mood: CompanionMood;
  moodBadge: string;
  speech: string;
}

export function getCompanionStatus(
  xp: number,
  streak: number,
  todayCount: number,
  goal: number,
  freezes: number,
  style?: CompanionStyle
): CompanionStatus {
  const route = normalizeCompanionRoute(style);
  const safeXp = Math.max(0, Math.round(xp || 0));
  let idx = 0;
  for (let i = COMPANION_STAGES.length - 1; i >= 0; i--) {
    if (safeXp >= COMPANION_STAGES[i].minXp) {
      idx = i;
      break;
    }
  }

  const cur = COMPANION_STAGES[idx];
  const next = COMPANION_STAGES[idx + 1] || null;
  const span = next ? Math.max(1, next.minXp - cur.minXp) : 1;
  const stageProgressPct = next
    ? Math.min(100, Math.round(((safeXp - cur.minXp) / span) * 100))
    : 100;
  const xpToNext = next ? Math.max(0, next.minXp - safeXp) : 0;

  let mood: CompanionMood;
  if (todayCount >= goal) mood = 'thriving';
  else if (todayCount > 0) mood = 'happy';
  else if (streak > 0) mood = 'hungry';
  else mood = 'starving';

  const remain = Math.max(1, goal - todayCount);
  const name = route === 'knight' ? cur.knightName : cur.wolfName;
  const tag = route === 'knight' ? cur.knightTag : cur.wolfTag;
  const spriteUrl = route === 'knight' ? cur.knightSprite : cur.wolfSprite;
  const artPending = route === 'knight' && Boolean(cur.knightArtPending);
  const nextName = next ? (route === 'knight' ? next.knightName : next.wolfName) : null;
  const nextRankLabel = next ? next.rankLabel : null;

  let moodBadge = '';
  let speech = '';

  if (mood === 'starving') {
    moodBadge = '⚡ 能量見底';
    speech =
      idx === 0
        ? '數碼蛋訊號微弱…先刷下面 1 題 30 秒熱身題注入數位能量吧！'
        : `${name}的數位能量快歸零了！只要先刷 1 題就能立刻重燃戰意！`;
  } else if (mood === 'hungry') {
    moodBadge = '⚠️ 連勝告急';
    speech =
      freezes > 0
        ? `已連續同步 ${streak} 天！今天還沒充能，哄睡小孩後先刷 1 題再滑手機吧（尚有 ${freezes} 護盾防護）`
        : `連續 ${streak} 天的進化數據快中斷啦！今晚刷 1 題保住火苗，絕不讓它歸零！`;
  } else if (mood === 'happy') {
    moodBadge = '🔋 充能加速中';
    speech = `數位能量注入成功！再推進 ${remain} 點今天就達成滿格覺醒，朝「${nextRankLabel || '究極體'}」邁進！`;
  } else {
    moodBadge = '✨ 滿格覺醒';
    speech = `今日戰力滿載（${todayCount} 點）！連續同步 ${streak} 天，今晚可以安心滑手機放鬆了 🎉`;
  }

  return {
    route,
    stage: cur.stage,
    rankLabel: cur.rankLabel,
    totalStages: COMPANION_STAGES.length,
    name,
    tag,
    spriteUrl,
    artPending,
    nextRankLabel,
    nextName,
    xp: safeXp,
    xpToNext,
    stageProgressPct,
    mood,
    moodBadge,
    speech
  };
}

export function getTapBattleCry(route: DigimonRoute, stage: number, mood: CompanionMood): string {
  if (stage === 0) {
    return '💥 數碼蛋發出強烈共鳴！「喀喀…快刷題幫我孵化！」';
  }
  if (mood === 'starving' || mood === 'hungry') {
    return route === 'knight'
      ? '🛡️「搭檔，給我 1 題熱身卡，我們立刻重啟聖盾！」'
      : '⚡「搭檔，雷射護目鏡電力不足…先餵我 1 題吧！」';
  }
  const wolfLines = [
    '⚡ 絕對零度雷射掃描！後段魔王題全部鎖定！',
    '🐺「今天守住 1 小時，考場就是我們的主場！」',
    '🔥 數位核心同步率 100%！距離下一次進化越來越近！'
  ];
  const knightLines = [
    '⚔️ 聖能長槍蓄力完畢！結構與大地難題一擊貫穿！',
    '🛡️「不靠蠻力硬撐，我們靠每天穩定推進拿下技師證照！」',
    '✨ 皇家紋章共鳴中！繼續累積 XP 解鎖究極體！'
  ];
  const pool = route === 'knight' ? knightLines : wolfLines;
  return pool[Math.floor(Math.random() * pool.length)];
}
