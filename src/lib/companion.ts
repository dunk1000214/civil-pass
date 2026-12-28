import { CompanionStyle, UserSettings } from '../types';
import { todayISO } from './date';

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
  sufficiencyPct: number; // hoursPerSubject / targetHoursPerSubject * 100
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
  const targetHoursPerSubject = 90; // Typical focused hours needed per civil PE subject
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
  stage: number; // 0..6
  minXp: number;
  monsterName: string;
  monsterTag: string;
  buildingName: string;
  buildingTag: string;
}

export const COMPANION_STAGES: CompanionStageDef[] = [
  {
    stage: 0,
    minXp: 0,
    monsterName: '混凝土神祕蛋',
    monsterTag: '刷 2～3 題就破殼！',
    buildingName: '工地整地放樣',
    buildingTag: '打下第一支基準木樁'
  },
  {
    stage: 1,
    minXp: 30,
    monsterName: '破殼小土龍',
    monsterTag: '剛出生的土木萌獸',
    buildingName: '連續壁開挖中',
    buildingTag: '穩定擋土、穩扎基本功'
  },
  {
    stage: 2,
    minXp: 100,
    monsterName: '安全帽幼龍',
    monsterTag: '戴起黃帽正式巡工地',
    buildingName: '深基樁與基礎灌漿',
    buildingTag: '地基打深、計算不搖晃'
  },
  {
    stage: 3,
    minXp: 240,
    monsterName: '鋼筋暴龍',
    monsterTag: '配筋與力學火力全開',
    buildingName: '鋼筋柱梁起樓',
    buildingTag: '主體骨架一節一節長高'
  },
  {
    stage: 4,
    minXp: 450,
    monsterName: '預力飛龍',
    monsterTag: '展翅飛越後段魔王章',
    buildingName: '摩天高樓結構封頂',
    buildingTag: '城市天際線正式成形'
  },
  {
    stage: 5,
    minXp: 800,
    monsterName: '大地泰坦龍',
    monsterTag: '五科穩健制霸考場',
    buildingName: '跨海斜張大橋',
    buildingTag: '雙塔拉索橫跨全科實力'
  },
  {
    stage: 6,
    minXp: 1300,
    monsterName: '黃金技師神龍',
    monsterTag: '土木技師金榜守護神',
    buildingName: '國家級土木奇蹟',
    buildingTag: '101 高塔 × 跨海大橋滿級地標'
  }
];

export type CompanionMood = 'starving' | 'hungry' | 'happy' | 'thriving';

export interface CompanionStatus {
  style: CompanionStyle;
  stage: number;
  totalStages: number;
  name: string;
  tag: string;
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
  style: CompanionStyle
): CompanionStatus {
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
  const name = style === 'building' ? cur.buildingName : cur.monsterName;
  const tag = style === 'building' ? cur.buildingTag : cur.monsterTag;
  const nextName = next ? (style === 'building' ? next.buildingName : next.monsterName) : null;

  let moodBadge = '';
  let speech = '';

  if (style === 'monster') {
    if (mood === 'starving') {
      moodBadge = '🥺 肚子超餓';
      speech =
        idx === 0
          ? '蛋殼在微微發抖…快刷下面 1 題 30 秒熱身題幫我保溫孵化吧！'
          : '主人…肚子咕嚕叫了！只要先餵我 1 題就能重新點亮火苗喔 🥺';
    } else if (mood === 'hungry') {
      moodBadge = '😰 連勝告急';
      speech =
        freezes > 0
          ? `連勝 ${streak} 天囉！今天還沒吃飼料，哄睡完先刷 1 題再滑手機好嗎？（還有 ${freezes} 護盾守護中）`
          : `連勝 ${streak} 天快斷啦！今天只要餵我 1 題就能保住火苗，拜託別讓我餓肚子 💦`;
    } else if (mood === 'happy') {
      moodBadge = '😋 進食充電中';
      speech = `好好吃！元氣恢復中，再餵 ${remain} 點今天就達成滿格、離「${nextName || '滿級'}」更近一步！`;
    } else {
      moodBadge = '✨ 元氣滿格';
      speech = `今天吃超飽！已經完成 ${todayCount} 點、穩穩保住 ${streak} 天連勝，今晚可以安心放鬆囉 🎉`;
    }
  } else {
    if (mood === 'starving') {
      moodBadge = '🌿 停工長草中';
      speech = '工地大門深鎖快長草啦！刷下面 1 題 30 秒熱身題，吊車立刻發動開工！';
    } else if (mood === 'hungry') {
      moodBadge = '⚠️ 工程待開工';
      speech = `已連續施工 ${streak} 天！今天還沒進場灌漿，晚上先刷 1 題讓工地亮燈再休息吧！`;
    } else if (mood === 'happy') {
      moodBadge = '🏗️ 熱烈施工中';
      speech = `吊車轟隆運轉中！再推進 ${remain} 點今日工程就達標，準備邁向「${nextName || '滿級地標'}」！`;
    } else {
      moodBadge = '🎉 今日超前完工';
      speech = `今日工程圓滿封板（${todayCount} 點）！連續施工 ${streak} 天，晚上安心滑手機休息吧 ✨`;
    }
  }

  return {
    style,
    stage: cur.stage,
    totalStages: COMPANION_STAGES.length,
    name,
    tag,
    nextName,
    xp: safeXp,
    xpToNext,
    stageProgressPct,
    mood,
    moodBadge,
    speech
  };
}
