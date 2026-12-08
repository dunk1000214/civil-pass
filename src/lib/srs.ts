import { SAMPLE_CH8_RAW_NOTE } from '../data/masterPrompt';
import { buildStarterQuickWinCards, buildStarterRearExamples } from '../data/starterPack';
import { SUBJECTS } from '../data/subjects';
import { BlindExample, MasteryLevel, StudyCard, SubjectId, WorkbenchState } from '../types';
import { addDaysISO, todayISO } from './date';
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
  const ch8Cards = materializeCards(parsedCh8, 'ch8');
  const quickWinCards = buildStarterQuickWinCards(today);
  const rearExamples = buildStarterRearExamples();

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    settings: {
      examDate: '2027-11-20',
      dailyGoal: 3,
      obsidianVault: '',
      obsidianFolder: '土木技師',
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
    chapterMastery,
    cards: [...quickWinCards, ...ch8Cards],
    examples: [...parsedCh8.examples, ...rearExamples],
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
    }
  };
}

export function normalizeState(raw: WorkbenchState): WorkbenchState {
  const today = todayISO();
  const base = createInitialState();
  const merged: WorkbenchState = {
    ...base,
    ...raw,
    settings: { ...base.settings, ...(raw.settings || {}) },
    exemptSubjects: { ...base.exemptSubjects, ...(raw.exemptSubjects || {}) },
    scores: { ...base.scores, ...(raw.scores || {}) },
    chapterMastery: { ...base.chapterMastery, ...(raw.chapterMastery || {}) },
    weeklyPracticeRatio: raw.weeklyPracticeRatio || base.weeklyPracticeRatio,
    activityLog: raw.activityLog || base.activityLog,
    conceptParkingLot: Array.isArray(raw.conceptParkingLot) ? raw.conceptParkingLot : [],
    cards: Array.isArray(raw.cards) ? raw.cards : base.cards,
    examples: Array.isArray(raw.examples) ? raw.examples : base.examples,
    todayTasksDone:
      raw.todayTasksDone && raw.todayTasksDone.date === today
        ? raw.todayTasksDone
        : { date: today, quickWinCount: 0, calcCardCount: 0, blindExCount: 0 }
  };
  if (typeof merged.activityLog[today] !== 'number') {
    merged.activityLog[today] = 0;
  }
  return merged;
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

export function previewNextInterval(card: StudyCard, quality: 1 | 2 | 3 | 4): { days: number; label: string } {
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

export function pickSmartExample(
  examples: BlindExample[],
  exemptSubjects: Partial<Record<SubjectId, boolean>>,
  subjectFilter: SubjectId | 'all',
  currentId: string | null,
  preferRear = true
): BlindExample | null {
  let pool = examples.filter(
    (ex) => !exemptSubjects[ex.subjectId] && (subjectFilter === 'all' || ex.subjectId === subjectFilter)
  );
  if (pool.length === 0) return null;
  const notMastered = pool.filter((ex) => ex.status !== 'mastered');
  if (notMastered.length > 0) pool = notMastered;

  const weighted: BlindExample[] = [];
  pool.forEach((ex) => {
    let w = 1;
    if (ex.status === 'stuck') w += 3;
    if (preferRear && ex.typeIndex > ex.totalTypes / 2) w += 3;
    if (ex.id === currentId && pool.length > 1) w = 0;
    for (let i = 0; i < w; i++) weighted.push(ex);
  });

  const source = weighted.length > 0 ? weighted : pool;
  return source[Math.floor(Math.random() * source.length)];
}
