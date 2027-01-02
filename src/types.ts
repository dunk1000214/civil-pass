export type SubjectId =
  | 'struct_analysis'
  | 'struct_design'
  | 'geotech'
  | 'surveying'
  | 'construction'
  | 'management';

export type CardType = 'formula' | 'sop' | 'trap' | 'quick_win' | 'mistake';

export type PracticeMode = 'skeleton' | 'fullcalc';

export type ExampleStatus = 'untested' | 'stuck' | 'hinted' | 'mastered';

export type MasteryLevel = 0 | 1 | 2; // 0=生疏, 1=略懂, 2=熟練

export type FontScale = 'normal' | 'large' | 'xlarge';

export interface SubjectDef {
  id: SubjectId;
  name: string;
  short: string;
  desc: string;
  accentHex: string;
  chapters: string[];
}

export interface SavedAiGrade {
  feedbackMarkdown: string;
  memoSuggestion?: string;
  scoreOutOf25?: number;
  userAnswerText?: string;
  userAnswerImage?: string;
  providerLabel: string;
  gradedAt: string;
}

export interface StudyCard {
  id: string;
  subjectId: SubjectId;
  type: CardType;
  front: string;
  back: string;
  sourceRef?: string;
  goodnotesRef?: string;
  obsidianRef?: string;
  errorTags?: string[];
  imageData?: string;
  visualExplain?: string; // AI plain-language visual analogy + failure cause-effect chain
  lastAiGrade?: SavedAiGrade; // Latest AI grading feedback & score estimate
  aiGradeHistory?: SavedAiGrade[]; // Recent AI grading history (newest first, up to 5)
  dueDate: string; // YYYY-MM-DD
  interval: number;
  ease: number;
  reps: number;
  updatedAt?: string;
}

export interface BlindExample {
  id: string;
  subjectId: SubjectId;
  /** Optional explicit sub-subject override (e.g. 'RC' | '鋼構' | '結構學' | '材料力學' | '土壤力學' | '基礎工程') */
  subSubject?: string;
  chapter: string;
  typeTitle: string;
  typeIndex: number;
  totalTypes: number;
  exampleLabel: string;
  pageRef: string;
  summaryAndAnswer: string;
  hint1Direction: string;
  hint2Formulas: string;
  hint3Sop: string;
  hint4Trap: string;
  status: ExampleStatus;
  lastMode: PracticeMode | null;
  lastPracticed: string | null;
  dueDate?: string; // YYYY-MM-DD, next scheduled blind review date
  interval?: number; // days until next review
  reps?: number; // consecutive successful recalls
  lastHintLevel?: number; // 0..4 max hint layer opened on last attempt
  struggleCount?: number; // cumulative times struggled (hint >= 3 or failed)
  attempts?: number; // cumulative practice attempts
  personalNote?: string; // user's personal mistake memo / exam reminder
  lastAiGrade?: SavedAiGrade; // Latest AI grading feedback & score estimate
  aiGradeHistory?: SavedAiGrade[]; // Recent AI grading history (newest first, up to 5)
  questionText?: string; // Plan A: full question stem & given parameters (no solution)
  questionImage?: string;
  updatedAt?: string;
}

export type AiVisionProvider = 'gemini' | 'groq' | 'openrouter';

export interface ExamScoreRecord {
  id: string;
  label: string; // e.g., '114年土木技師'
  scores: Partial<Record<SubjectId, number | null>>;
}

export interface ConceptStopLossItem {
  id: string;
  subjectId: SubjectId;
  source: string;
  note: string;
  createdAt: string;
  resolved: boolean;
}

export type CompanionStyle = 'wolf' | 'knight' | 'monster' | 'building';

export interface UserSettings {
  examDate: string;
  dailyGoal: number;
  weekdayStudyHours?: number; // realistic weekday study hours (default 1.0)
  weekendStudyHours?: number; // realistic weekend study hours (default 1.0)
  studyBufferPct?: number; // real-life loss % for fatigue/kids/overtime (default 20)
  companionStyle?: CompanionStyle; // 'wolf' (Cyber-Wolf) | 'knight' (Royal Knight)
  pushReminderTimes?: string[]; // e.g. ['12:30', '21:30']
  pushSmartMute?: boolean; // skip push if already studied today
  obsidianVault: string;
  obsidianFolder: string;
  obsidianAutoSubjectFolder?: boolean;
  aiVisionProvider?: AiVisionProvider;
  geminiApiKey?: string;
  groqApiKey?: string;
  openrouterApiKey?: string;
  theme: 'light' | 'dark';
  fontScale: FontScale;
}

export interface GamificationState {
  xp: number;
  wolfXp?: number; // 🐺 蒼狼戰系：專吃「計算盲測」經驗值
  knightXp?: number; // 🛡️ 皇家聖騎：專吃「閃卡／施工／測量」經驗值
  freezes: number; // 0..2 streak freeze shields (earned every 5-day streak)
  frozenDates: string[]; // YYYY-MM-DD dates protected by a freeze shield
  lastFreezeGrantStreak: number;
  bossesDefeated: number;
  bountyBonusDate?: string; // YYYY-MM-DD when 3/3 daily bounty bonus XP was claimed
}

export interface WorkbenchState {
  version: number;
  updatedAt: string;
  settings: UserSettings;
  exemptSubjects: Partial<Record<SubjectId, boolean>>;
  scores: Record<SubjectId, number>;
  scoreHistory?: ExamScoreRecord[];
  chapterMastery: Record<string, MasteryLevel>;
  cards: StudyCard[];
  examples: BlindExample[];
  deletedCardIds?: string[];
  deletedExampleIds?: string[];
  conceptParkingLot: ConceptStopLossItem[];
  weeklyPracticeRatio: {
    skeletonCount: number;
    fullCalcCount: number;
  };
  activityLog: Record<string, number>;
  todayTasksDone: {
    date: string;
    quickWinCount: number;
    calcCardCount: number;
    blindExCount: number;
  };
  gamification?: GamificationState;
}
