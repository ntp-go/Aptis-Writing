export type TaskKind = "p1" | "p2" | "p3" | "p4-friend" | "p4-manager";

export type SupportLevel = "shadow" | "fill" | "exam";

export type GradingMode = "hybrid" | "strict";

export type GradeStatus = "exact" | "accepted" | "warning" | "wrong";

export type GradeSource = "tier1-exact" | "tier2-ai" | "fallback-local" | "strict-local";

export interface WordLimit {
  min: number;
  max: number;
  safeMin: number;
  safeMax: number;
}

export interface Part1TemplateItem {
  stt: number;
  question: string;
  answer: string;
  wordCount: number;
  vi: string;
}

export interface SamplePromptInfo {
  setRef: string;
  noticeEn?: string;
  noticeVi?: string;
  promptEn: string;
  promptVi: string;
  clues: string;
}

export interface CoreTemplate {
  id: string;
  part: 1 | 2 | 3 | "4-friend" | "4-manager";
  code: string;
  title: string;
  subtitle: string;
  wordLimit: WordLimit;
  p1Items?: Part1TemplateItem[];
  samplePrompt?: SamplePromptInfo;
  skeleton: string;
  practiceMarkup?: string;
  practiceTarget: string;
  vi: string;
  keywordTable: string[][];
  appliedSets: number[];
}

export interface SetPart1Item {
  question: string;
  answer: string;
  wordCount: number;
  vi: string;
}

export interface SetPart2 {
  prompt: string;
  templateTag: string;
  answerMarkup: string;
  answer: string;
  wordCount: number;
  vi: string;
}

export interface SetPart3Item {
  question: string;
  templateTag: string;
  answerMarkup: string;
  answer: string;
  wordCount: number;
  vi: string;
}

export interface SetPart4Email {
  answerMarkup: string;
  answer: string;
  wordCount: number;
  vi: string;
}

export interface SetPart4 {
  scenarioTag: string;
  notice: string;
  friendPrompt: string;
  managerPrompt: string;
  friend: SetPart4Email;
  manager: SetPart4Email;
}

export interface AptisSet {
  id: number;
  code: string;
  title: string;
  sourceFile: string;
  appliedTags: string;
  part1: SetPart1Item[];
  part2: SetPart2;
  part3: SetPart3Item[];
  part4: SetPart4;
}

export interface AptisDataset {
  generatedAt: string;
  stats: {
    totalTemplates: number;
    totalPart1Questions: number;
    totalSets: number;
  };
  templates: CoreTemplate[];
  sets: AptisSet[];
}

export interface DiffToken {
  type: "correct" | "wrong" | "extra" | "missing";
  typed?: string;
  expected?: string;
}

export interface FormatRuleResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity: "error" | "warning";
}

export interface SpellingMistake {
  expected: string;
  typed: string;
}

export interface GradeResult {
  status: GradeStatus;
  passed: boolean;
  source: GradeSource;
  feedback: string;
  suggestion: string;
  accuracy: number;
  wordCount: number;
  targetWordCount: number;
  correctCount: number;
  wrongCount: number;
  missingCount: number;
  extraCount: number;
  diff: DiffToken[];
  rules: FormatRuleResult[];
  formatErrorCount: number;
  formatWarningCount: number;
  passedMastery: boolean;
  mistakes: SpellingMistake[];
}

export type LearnStatus = "not_started" | "practicing" | "mastered";

export interface TemplateProgress {
  bestAccuracy: number;
  zeroFormatErrors: boolean;
  attempts: number;
  mastered: boolean;
  lastDraft?: string;
  lastP1Drafts?: string[];
  updatedAt: string;
}

export interface SetDrafts {
  p1: string[];
  p2: string;
  p3: string[];
  p4Friend: string;
  p4Manager: string;
}

export interface SetProgress {
  bestAccuracy: number;
  zeroFormatErrors: boolean;
  attempts: number;
  mastered: boolean;
  partScores: {
    p1?: number;
    p2?: number;
    p3?: number;
    p4Friend?: number;
    p4Manager?: number;
  };
  drafts?: SetDrafts;
  updatedAt: string;
}

export interface MistakeRecord {
  expected: string;
  totalMistakes: number;
  wrongTyped: Record<string, number>;
  lastSeen: string;
}

export interface ActivityLogItem {
  id: string;
  mode: "template" | "mock_set";
  targetId: string;
  targetLabel: string;
  accuracy: number;
  formatErrors: number;
  passed: boolean;
  createdAt: string;
}

export type CloudSyncState =
  | "unconfigured"
  | "disconnected"
  | "syncing"
  | "synced"
  | "error";

export interface UserProgressStore {
  version: number;
  theme: "light" | "dark";
  gradingMode?: GradingMode;
  templates: Record<string, TemplateProgress>;
  sets: Record<number, SetProgress>;
  mistakes: Record<string, MistakeRecord>;
  activities: ActivityLogItem[];
}
