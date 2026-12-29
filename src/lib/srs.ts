import { SAMPLE_CH8_RAW_NOTE } from '../data/masterPrompt';
import {
  buildStarterQuickWinCards,
  buildStarterRearExamples,
  DEPRECATED_STARTER_CARD_IDS,
  DEPRECATED_STARTER_EXAMPLE_IDS
} from '../data/starterPack';
import { SUBJECTS } from '../data/subjects';
import { BlindExample, MasteryLevel, StudyCard, SubjectId, WorkbenchState } from '../types';
import { addDaysISO, todayISO } from './date';
import { createDefaultGamification } from './gamification';
import { materializeCards, parseNotebookLMDocument } from './parser';

export const LOCAL_STORAGE_KEY = 'civil_pass_state_v1';

export function createInitialState(): WorkbenchState {
  const today = todayISO();
  const activityLog: Record<string, number> = {};
  for (let i = 1; i <= 27; i++) {
    activityLog[addDaysISO(today, -i)] = 0;
  }
  activityLog[today] = 0;

  const chapterMastery: Record<string, MasteryLevel> = {};
  SUBJECTS.forEach((s) => {
    s.chapters.forEach((ch) => {
      chapterMastery[`${s.id}::${ch}`] = 0;
    });
  });

  const parsedCh8 = parseNotebookLMDocument(SAMPLE_CH8_RAW_NOTE, 'struct_analysis');
  const ch8Cards = materializeCards(parsedCh8, 'ch8').map((c, idx) => ({
    ...c,
    id: `ch8_card_${idx}`
  }));
  const ch8Examples = parsedCh8.examples.map((ex, idx) => ({
    ...ex,
    id: `ch8_ex_${idx}`
  }));
  const quickWinCards = buildStarterQuickWinCards(today);
  const rearExamples = buildStarterRearExamples();

  return {
    version: 1,
    updatedAt: new Date(0).toISOString(), // Epoch timestamp so fresh unlogged devices never overwrite cloud settings
    settings: {
      examDate: '2027-11-20',
      dailyGoal: 3,
      weekdayStudyHours: 1,
      weekendStudyHours: 1,
      studyBufferPct: 20,
      companionStyle: 'wolf',
      pushReminderTimes: ['12:30', '21:30'],
      pushSmartMute: true,
      obsidianVault: '',
      obsidianFolder: '土木技師',
      obsidianAutoSubjectFolder: true,
      theme: 'light',
      fontScale: 'normal'
    },
    exemptSubjects: {
      management: true
    },
    scores: {
      struct_analysis: 50,
      struct_design: 45,
      geotech: 55,
      surveying: 45,
      construction: 40,
      management: 0
    },
    scoreHistory: [
      {
        id: 'year_latest',
        label: '最近一次考績',
        scores: {
          struct_analysis: 50,
          struct_design: 45,
          geotech: 55,
          surveying: 45,
          construction: 40,
          management: null
        }
      }
    ],
    chapterMastery,
    cards: [...quickWinCards, ...ch8Cards],
    examples: [...ch8Examples, ...rearExamples],
    deletedCardIds: [],
    deletedExampleIds: [],
    conceptParkingLot: [],
    weeklyPracticeRatio: {
      skeletonCount: 0,
      fullCalcCount: 0
    },
    activityLog,
    todayTasksDone: {
      date: today,
      quickWinCount: 0,
      calcCardCount: 0,
      blindExCount: 0
    },
    gamification: createDefaultGamification()
  };
}

export function normalizeState(raw: WorkbenchState): WorkbenchState {
  const today = todayISO();
  const base = createInitialState();
  const mergedScores = { ...base.scores, ...(raw.scores || {}) };
  const mergedHistory =
    Array.isArray(raw.scoreHistory) && raw.scoreHistory.length > 0
      ? raw.scoreHistory
      : [
          {
            id: 'year_latest',
            label: '最近一次考績',
            scores: { ...mergedScores }
          }
        ];

  const actLog = raw.activityLog || base.activityLog;
  const totalPastPoints = Object.values(actLog).reduce((s, n) => s + (Number(n) || 0), 0);
  const rawG = raw.gamification;
  const resolvedXp = rawG && typeof rawG.xp === 'number' ? rawG.xp : totalPastPoints * 10;
  const hasSplitXp =
    typeof rawG?.wolfXp === 'number' || typeof rawG?.knightXp === 'number';
  const mergedGamification = {
    ...createDefaultGamification(),
    ...(rawG || {}),
    xp: resolvedXp,
    wolfXp: hasSplitXp ? Math.max(0, rawG?.wolfXp || 0) : Math.floor(resolvedXp / 2),
    knightXp: hasSplitXp
      ? Math.max(0, rawG?.knightXp || 0)
      : resolvedXp - Math.floor(resolvedXp / 2),
    frozenDates: Array.isArray(rawG?.frozenDates) ? rawG.frozenDates : []
  };

  const merged: WorkbenchState = {
    ...base,
    ...raw,
    settings: { ...base.settings, ...(raw.settings || {}) },
    exemptSubjects: { ...base.exemptSubjects, ...(raw.exemptSubjects || {}) },
    scores: mergedScores,
    scoreHistory: mergedHistory,
    chapterMastery: { ...base.chapterMastery, ...(raw.chapterMastery || {}) },
    weeklyPracticeRatio: raw.weeklyPracticeRatio || base.weeklyPracticeRatio,
    activityLog: actLog,
    conceptParkingLot: Array.isArray(raw.conceptParkingLot) ? raw.conceptParkingLot : [],
    cards: Array.isArray(raw.cards) ? raw.cards : base.cards,
    examples: Array.isArray(raw.examples) ? raw.examples : base.examples,
    deletedCardIds: Array.isArray(raw.deletedCardIds) ? raw.deletedCardIds : [],
    deletedExampleIds: Array.isArray(raw.deletedExampleIds) ? raw.deletedExampleIds : [],
    todayTasksDone:
      raw.todayTasksDone && raw.todayTasksDone.date === today
        ? raw.todayTasksDone
        : { date: today, quickWinCount: 0, calcCardCount: 0, blindExCount: 0 },
    gamification: mergedGamification
  };
  if (typeof merged.activityLog[today] !== 'number') {
    merged.activityLog[today] = 0;
  }
  return merged;
}

/**
 * Lossless two-way state merge between local and cloud states:
 * - Unions cards & examples by ID so unlogged work on one device NEVER wipes cloud chapters!
 * - Respects tombstones (deletedCardIds / deletedExampleIds) so intentional deletions still sync.
 * - Takes Math.max on activityLog & practice counts so study streaks never regress.
 */
export function mergeWorkbenchStates(
  localRaw: WorkbenchState,
  cloudRaw: WorkbenchState
): WorkbenchState {
  const local = normalizeState(localRaw);
  const cloud = normalizeState(cloudRaw);
  const localTime = new Date(local.updatedAt || 0).getTime();
  const cloudTime = new Date(cloud.updatedAt || 0).getTime();
  const preferLocalMeta = localTime > cloudTime;

  // Union tombstones
  const deletedCardSet = new Set<string>([
    ...(cloud.deletedCardIds || []),
    ...(local.deletedCardIds || [])
  ]);
  const deletedExampleSet = new Set<string>([
    ...(cloud.deletedExampleIds || []),
    ...(local.deletedExampleIds || [])
  ]);

  // Union cards (ignoring tombstoned IDs and deduplicating identical content)
  const cardMap = new Map<string, StudyCard>();
  const cardSigToId = new Map<string, string>();
  const addCard = (c: StudyCard, isPreferredSide: boolean) => {
    if (deletedCardSet.has(c.id)) return;
    const sig = `${c.front.trim()}`;
    const existingId = cardMap.has(c.id) ? c.id : cardSigToId.get(sig);
    if (!existingId) {
      cardMap.set(c.id, c);
      cardSigToId.set(sig, c.id);
      return;
    }
    const existing = cardMap.get(existingId)!;
    const incTime = c.updatedAt ? new Date(c.updatedAt).getTime() : 0;
    const extTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
    if (incTime !== extTime) {
      const newer = incTime > extTime ? c : existing;
      const older = incTime > extTime ? existing : c;
      cardMap.set(existingId, {
        ...newer,
        id: existingId,
        reps: Math.max(newer.reps || 0, older.reps || 0),
        imageData: newer.imageData !== undefined ? newer.imageData : older.imageData,
        visualExplain:
          newer.visualExplain !== undefined ? newer.visualExplain : older.visualExplain
      });
      return;
    }
    if ((c.reps || 0) > (existing.reps || 0)) {
      cardMap.set(existingId, { ...c, id: existingId });
    } else if ((c.reps || 0) === (existing.reps || 0) && isPreferredSide) {
      cardMap.set(existingId, { ...c, id: existingId });
    }
  };

  cloud.cards.forEach((c) => addCard(c, !preferLocalMeta));
  local.cards.forEach((c) => addCard(c, preferLocalMeta));

  // Union blind examples (respecting per-item updatedAt so subject changes always sync)
  const exampleMap = new Map<string, BlindExample>();
  const exSigToId = new Map<string, string>();
  const statusRank = { untested: 0, stuck: 1, hinted: 2, mastered: 3 };
  const addExample = (ex: BlindExample, isPreferredSide: boolean) => {
    if (deletedExampleSet.has(ex.id)) return;
    const sig = `${ex.chapter.trim()}::${ex.exampleLabel.trim()}::${ex.pageRef.trim()}`;
    const existingId = exampleMap.has(ex.id) ? ex.id : exSigToId.get(sig);
    if (!existingId) {
      exampleMap.set(ex.id, ex);
      exSigToId.set(sig, ex.id);
      return;
    }
    const existing = exampleMap.get(existingId)!;
    const incTime = ex.updatedAt ? new Date(ex.updatedAt).getTime() : 0;
    const extTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
    if (incTime !== extTime) {
      const newer = incTime > extTime ? ex : existing;
      const older = incTime > extTime ? existing : ex;
      exampleMap.set(existingId, {
        ...newer,
        id: existingId,
        subSubject: newer.subSubject !== undefined ? newer.subSubject : older.subSubject,
        struggleCount: Math.max(newer.struggleCount || 0, older.struggleCount || 0),
        attempts: Math.max(newer.attempts || 0, older.attempts || 0),
        questionImage: newer.questionImage ?? older.questionImage,
        personalNote: newer.personalNote !== undefined ? newer.personalNote : older.personalNote
      });
      return;
    }
    const existingDate = existing.lastPracticed || '';
    const incomingDate = ex.lastPracticed || '';
    if (incomingDate > existingDate) {
      exampleMap.set(existingId, { ...ex, id: existingId });
    } else if (
      incomingDate === existingDate &&
      (statusRank[ex.status] > statusRank[existing.status] || isPreferredSide)
    ) {
      exampleMap.set(existingId, { ...ex, id: existingId });
    }
  };

  cloud.examples.forEach((ex) => addExample(ex, !preferLocalMeta));
  local.examples.forEach((ex) => addExample(ex, preferLocalMeta));

  // Union concept parking lot (if resolved on either side, stay resolved)
  const parkMap = new Map(cloud.conceptParkingLot.map((p) => [p.id, p]));
  local.conceptParkingLot.forEach((p) => {
    const ex = parkMap.get(p.id);
    if (!ex) parkMap.set(p.id, p);
    else parkMap.set(p.id, { ...ex, resolved: ex.resolved || p.resolved });
  });

  // Merge activity log by taking max per date
  const activityLog: Record<string, number> = { ...cloud.activityLog };
  for (const [day, val] of Object.entries(local.activityLog)) {
    activityLog[day] = Math.max(activityLog[day] || 0, val || 0);
  }

  // Merge chapter mastery by taking max level
  const chapterMastery: Record<string, MasteryLevel> = { ...cloud.chapterMastery };
  for (const [k, v] of Object.entries(local.chapterMastery)) {
    chapterMastery[k] = Math.max(chapterMastery[k] || 0, v || 0) as MasteryLevel;
  }

  const today = todayISO();
  const todayTasksDone = {
    date: today,
    quickWinCount: Math.max(
      cloud.todayTasksDone.date === today ? cloud.todayTasksDone.quickWinCount : 0,
      local.todayTasksDone.date === today ? local.todayTasksDone.quickWinCount : 0
    ),
    calcCardCount: Math.max(
      cloud.todayTasksDone.date === today ? cloud.todayTasksDone.calcCardCount : 0,
      local.todayTasksDone.date === today ? local.todayTasksDone.calcCardCount : 0
    ),
    blindExCount: Math.max(
      cloud.todayTasksDone.date === today ? cloud.todayTasksDone.blindExCount : 0,
      local.todayTasksDone.date === today ? local.todayTasksDone.blindExCount : 0
    )
  };

  const localG = local.gamification || createDefaultGamification();
  const cloudG = cloud.gamification || createDefaultGamification();
  const mergedGamification = {
    xp: Math.max(localG.xp || 0, cloudG.xp || 0),
    wolfXp: Math.max(localG.wolfXp || 0, cloudG.wolfXp || 0),
    knightXp: Math.max(localG.knightXp || 0, cloudG.knightXp || 0),
    freezes: preferLocalMeta ? localG.freezes : cloudG.freezes,
    frozenDates: Array.from(new Set([...(cloudG.frozenDates || []), ...(localG.frozenDates || [])])),
    lastFreezeGrantStreak: Math.max(
      localG.lastFreezeGrantStreak || 0,
      cloudG.lastFreezeGrantStreak || 0
    ),
    bossesDefeated: Math.max(localG.bossesDefeated || 0, cloudG.bossesDefeated || 0),
    bountyBonusDate:
      [localG.bountyBonusDate || '', cloudG.bountyBonusDate || ''].sort().pop() || undefined
  };

  return {
    version: 1,
    updatedAt: new Date(Math.max(localTime, cloudTime, Date.now())).toISOString(),
    settings: preferLocalMeta ? local.settings : cloud.settings,
    exemptSubjects: preferLocalMeta ? local.exemptSubjects : cloud.exemptSubjects,
    scores: preferLocalMeta ? local.scores : cloud.scores,
    scoreHistory: preferLocalMeta ? local.scoreHistory : cloud.scoreHistory,
    chapterMastery,
    cards: Array.from(cardMap.values()),
    examples: Array.from(exampleMap.values()),
    deletedCardIds: Array.from(deletedCardSet),
    deletedExampleIds: Array.from(deletedExampleSet),
    conceptParkingLot: Array.from(parkMap.values()),
    weeklyPracticeRatio: {
      skeletonCount: Math.max(
        cloud.weeklyPracticeRatio.skeletonCount,
        local.weeklyPracticeRatio.skeletonCount
      ),
      fullCalcCount: Math.max(
        cloud.weeklyPracticeRatio.fullCalcCount,
        local.weeklyPracticeRatio.fullCalcCount
      )
    },
    activityLog,
    todayTasksDone,
    gamification: mergedGamification
  };
}

/**
 * Non-destructively restores or adds any missing built-in Construction & Surveying starter cards
 * and Surveying calculation blind examples without overwriting existing user data.
 */
export function mergeStarterPackIntoState(prev: WorkbenchState): {
  next: WorkbenchState;
  addedCards: number;
  addedExamples: number;
  removedLegacy: number;
} {
  const today = todayISO();
  const starterCards = buildStarterQuickWinCards(today);
  const starterExamples = buildStarterRearExamples();

  const depCardSet = new Set(DEPRECATED_STARTER_CARD_IDS);
  const depExSet = new Set(DEPRECATED_STARTER_EXAMPLE_IDS);

  const keptCards = prev.cards.filter((c) => !depCardSet.has(c.id));
  const keptExamples = prev.examples.filter((e) => !depExSet.has(e.id));
  const removedLegacy =
    prev.cards.length - keptCards.length + (prev.examples.length - keptExamples.length);

  const existingCardIds = new Set(keptCards.map((c) => c.id));
  const existingExIds = new Set(keptExamples.map((e) => e.id));

  const newCards = starterCards.filter((c) => !existingCardIds.has(c.id));
  const newExamples = starterExamples.filter((e) => !existingExIds.has(e.id));

  const addedCardIds = new Set(newCards.map((c) => c.id));
  const addedExIds = new Set(newExamples.map((e) => e.id));

  return {
    next: {
      ...prev,
      cards: [...newCards, ...keptCards],
      examples: [...newExamples, ...keptExamples],
      deletedCardIds: Array.from(
        new Set([
          ...(prev.deletedCardIds || []).filter((id) => !addedCardIds.has(id)),
          ...DEPRECATED_STARTER_CARD_IDS
        ])
      ),
      deletedExampleIds: Array.from(
        new Set([
          ...(prev.deletedExampleIds || []).filter((id) => !addedExIds.has(id)),
          ...DEPRECATED_STARTER_EXAMPLE_IDS
        ])
      )
    },
    addedCards: newCards.length,
    addedExamples: newExamples.length,
    removedLegacy
  };
}

export function loadLocalState(): WorkbenchState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createInitialState();
    return normalizeState(JSON.parse(raw) as WorkbenchState);
  } catch {
    return createInitialState();
  }
}

export function saveLocalState(state: WorkbenchState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function previewNextInterval(
  card: StudyCard,
  quality: 1 | 2 | 3 | 4
): { days: number; label: string } {
  if (quality === 1) return { days: 0, label: '今天重練' };
  if (quality === 2) return { days: 1, label: '1 天後' };
  const reps = card.reps || 0;
  const ease = card.ease || 2.5;
  if (quality === 3) {
    const days = reps === 0 ? 3 : reps === 1 ? 6 : Math.round((card.interval || 3) * ease);
    return { days, label: `${days} 天後` };
  }
  const days = reps === 0 ? 7 : Math.round((card.interval || 4) * (ease + 0.35));
  return { days, label: `${days} 天後` };
}

export function computeStreak(activityLog: Record<string, number>): number {
  const today = todayISO();
  let streak = 0;
  const startOffset = (activityLog[today] || 0) > 0 ? 0 : 1;
  for (let i = startOffset; i < 365; i++) {
    if ((activityLog[addDaysISO(today, -i)] || 0) > 0) streak++;
    else break;
  }
  return streak;
}

export interface ExampleSchedulePreview {
  status: BlindExample['status'];
  days: number;
  nextReps: number;
  label: string;
  familiarityLabel: string;
}

/**
 * Computes next blind-practice review interval based on how many hint layers (0..4)
 * were opened before solving, or resets to priority re-draw if failed.
 * Even 0-hint mastered questions stay on a spaced schedule (7d -> 14d -> 25d -> ... max 60d)
 * so they automatically return later instead of disappearing forever.
 */
export function previewExampleSchedule(
  ex: BlindExample,
  maxHintLevel: number,
  failed = false
): ExampleSchedulePreview {
  if (failed) {
    return {
      status: 'stuck',
      days: 0,
      nextReps: 0,
      label: '今天優先重抽',
      familiarityLabel: '卡住待突破'
    };
  }
  const lv = Math.max(0, Math.min(4, maxHintLevel));
  const reps = ex.reps || 0;
  if (lv === 0) {
    const days =
      reps === 0 ? 7 : reps === 1 ? 14 : Math.min(60, Math.round((ex.interval || 14) * 1.8));
    return {
      status: 'mastered',
      days,
      nextReps: reps + 1,
      label: `${days} 天後複習`,
      familiarityLabel: '0 層提示・最熟'
    };
  }
  if (lv === 1) {
    const days = reps === 0 ? 4 : Math.min(30, Math.round((ex.interval || 4) * 1.5));
    return {
      status: 'hinted',
      days,
      nextReps: reps + 1,
      label: `${days} 天後複習`,
      familiarityLabel: '展開至第 1 層'
    };
  }
  if (lv === 2) {
    return {
      status: 'hinted',
      days: 2,
      nextReps: 1,
      label: '2 天後複習',
      familiarityLabel: '展開至第 2 層'
    };
  }
  if (lv === 3) {
    return {
      status: 'stuck',
      days: 1,
      nextReps: 0,
      label: '明天重測',
      familiarityLabel: '展開至第 3 層'
    };
  }
  return {
    status: 'stuck',
    days: 0,
    nextReps: 0,
    label: '今天優先重抽',
    familiarityLabel: '全部展開・完全不熟'
  };
}

export function isExampleDue(ex: BlindExample, today: string = todayISO()): boolean {
  if (ex.dueDate) return ex.dueDate <= today;
  // Backward compatibility for older mastered examples that didn't have dueDate yet
  if (ex.status === 'mastered' && ex.lastPracticed) {
    return addDaysISO(ex.lastPracticed, 7) <= today;
  }
  return true;
}

export function computeExampleWeaknessScore(ex: BlindExample): number {
  let score = 0;
  score += (ex.struggleCount || 0) * 4;
  if (ex.status === 'stuck') score += 5;
  else if (ex.status === 'hinted' && (ex.lastHintLevel || 0) >= 2) score += 2;
  if ((ex.lastHintLevel || 0) >= 3) score += (ex.lastHintLevel || 0) * 2;
  return score;
}

export function getBossExamples(
  examples: BlindExample[],
  exemptSubjects: Partial<Record<SubjectId, boolean>>,
  subjectFilter: SubjectId | 'all' = 'all',
  limit = 20
): BlindExample[] {
  return examples
    .filter(
      (ex) =>
        !exemptSubjects[ex.subjectId] &&
        (subjectFilter === 'all' || ex.subjectId === subjectFilter) &&
        computeExampleWeaknessScore(ex) > 0
    )
    .sort((a, b) => {
      const diff = computeExampleWeaknessScore(b) - computeExampleWeaknessScore(a);
      if (diff !== 0) return diff;
      return (b.lastHintLevel || 0) - (a.lastHintLevel || 0);
    })
    .slice(0, limit);
}

export interface ChapterWeaknessStat {
  key: string;
  subjectId: SubjectId;
  chapter: string;
  totalCount: number;
  practicedCount: number;
  stuckCount: number;
  masteredCount: number;
  avgHintLevel: number;
  weaknessRate: number; // 0..100
}

export function computeChapterWeaknessStats(
  examples: BlindExample[],
  exemptSubjects: Partial<Record<SubjectId, boolean>>
): ChapterWeaknessStat[] {
  const groups = new Map<string, BlindExample[]>();
  examples.forEach((ex) => {
    if (exemptSubjects[ex.subjectId]) return;
    const ch = (ex.chapter || '未分類章節').trim();
    const key = `${ex.subjectId}::${ch}`;
    const arr = groups.get(key) || [];
    arr.push(ex);
    groups.set(key, arr);
  });

  const stats: ChapterWeaknessStat[] = [];
  groups.forEach((list, key) => {
    const practiced = list.filter((e) => e.status !== 'untested');
    const stuck = list.filter((e) => e.status === 'stuck' || (e.lastHintLevel || 0) >= 3);
    const mastered = list.filter((e) => e.status === 'mastered');
    const avgHint =
      practiced.length > 0
        ? practiced.reduce((s, e) => s + (e.lastHintLevel ?? (e.status === 'stuck' ? 3 : 1)), 0) /
          practiced.length
        : 0;
    const weaknessRate =
      practiced.length > 0
        ? Math.min(100, Math.round((stuck.length / practiced.length) * 60 + (avgHint / 4) * 40))
        : 0;
    stats.push({
      key,
      subjectId: list[0].subjectId,
      chapter: list[0].chapter || '未分類章節',
      totalCount: list.length,
      practicedCount: practiced.length,
      stuckCount: stuck.length,
      masteredCount: mastered.length,
      avgHintLevel: avgHint,
      weaknessRate
    });
  });

  return stats.sort((a, b) => {
    if (b.weaknessRate !== a.weaknessRate) return b.weaknessRate - a.weaknessRate;
    return b.stuckCount - a.stuckCount;
  });
}

export function pickSmartExample(
  examples: BlindExample[],
  exemptSubjects: Partial<Record<SubjectId, boolean>>,
  subjectFilter: SubjectId | 'all',
  currentId: string | null,
  preferRear = true,
  onlyReady = false,
  bossOnly = false
): BlindExample | null {
  let allPool = bossOnly
    ? getBossExamples(examples, exemptSubjects, subjectFilter, 20)
    : examples.filter(
        (ex) =>
          !exemptSubjects[ex.subjectId] &&
          (subjectFilter === 'all' || ex.subjectId === subjectFilter)
      );

  if (onlyReady) {
    allPool = allPool.filter((ex) => Boolean(ex.questionImage || ex.questionText));
  }
  if (allPool.length === 0) return null;

  let pool = allPool;
  if (!bossOnly) {
    const today = todayISO();
    const duePool = allPool.filter((ex) => isExampleDue(ex, today));
    // If due examples exist, draw from them; otherwise fall back to earliest-due examples
    if (duePool.length > 0) {
      pool = duePool;
    } else {
      const sorted = [...allPool].sort((a, b) =>
        (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31')
      );
      pool = sorted.slice(0, Math.min(5, sorted.length));
    }
  }

  const weighted: BlindExample[] = [];
  pool.forEach((ex) => {
    let w = 1;
    if (ex.status === 'stuck') w += 4;
    else if (ex.status === 'hinted') w += 2;
    if ((ex.lastHintLevel || 0) >= 3) w += 2;
    if ((ex.struggleCount || 0) > 0) w += Math.min(5, ex.struggleCount || 0);
    if (preferRear && ex.typeIndex > ex.totalTypes / 2) w += 3;
    if (ex.id === currentId && pool.length > 1) w = 0;
    for (let i = 0; i < w; i++) weighted.push(ex);
  });

  const source = weighted.length > 0 ? weighted : pool;
  return source[Math.floor(Math.random() * source.length)];
}
