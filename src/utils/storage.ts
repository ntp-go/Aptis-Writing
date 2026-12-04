import type {
  ActivityLogItem,
  LearnStatus,
  SpellingMistake,
  SetDrafts,
  UserProgressStore,
} from "../types";

const STORAGE_KEY = "aptis_b1_trainer_progress_v1";

export function createEmptyStore(): UserProgressStore {
  return {
    version: 1,
    theme: "light",
    gradingMode: "hybrid",
    templates: {},
    sets: {},
    mistakes: {},
    activities: [],
  };
}

export function loadProgress(): UserProgressStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw) as Partial<UserProgressStore>;
    return {
      version: 1,
      theme: parsed.theme === "dark" ? "dark" : "light",
      gradingMode: parsed.gradingMode === "strict" ? "strict" : "hybrid",
      templates: parsed.templates || {},
      sets: parsed.sets || {},
      mistakes: parsed.mistakes || {},
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    };
  } catch {
    return createEmptyStore();
  }
}

export function saveProgress(store: UserProgressStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getStatus(entry?: {
  attempts: number;
  mastered: boolean;
}): LearnStatus {
  if (!entry || entry.attempts === 0) return "not_started";
  return entry.mastered ? "mastered" : "practicing";
}

export function mergeMistakes(
  current: UserProgressStore["mistakes"],
  newMistakes: SpellingMistake[]
): UserProgressStore["mistakes"] {
  if (!newMistakes.length) return current;
  const next = { ...current };
  const now = new Date().toISOString();

  for (const m of newMistakes) {
    const key = m.expected.toLowerCase();
    const existing = next[key];
    if (existing) {
      next[key] = {
        ...existing,
        totalMistakes: existing.totalMistakes + 1,
        wrongTyped: {
          ...existing.wrongTyped,
          [m.typed]: (existing.wrongTyped[m.typed] || 0) + 1,
        },
        lastSeen: now,
      };
    } else {
      next[key] = {
        expected: m.expected,
        totalMistakes: 1,
        wrongTyped: { [m.typed]: 1 },
        lastSeen: now,
      };
    }
  }
  return next;
}

export function recordTemplateAttempt(
  store: UserProgressStore,
  templateId: string,
  accuracy: number,
  zeroFormatErrors: boolean,
  mistakes: SpellingMistake[],
  lastDraft?: string,
  lastP1Drafts?: string[]
): UserProgressStore {
  const prev = store.templates[templateId];
  const masteredNow = accuracy >= 95 && zeroFormatErrors;
  const nextEntry = {
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracy),
    zeroFormatErrors: (prev?.zeroFormatErrors ?? false) || zeroFormatErrors,
    attempts: (prev?.attempts ?? 0) + 1,
    mastered: (prev?.mastered ?? false) || masteredNow,
    lastDraft: lastDraft ?? prev?.lastDraft,
    lastP1Drafts: lastP1Drafts ?? prev?.lastP1Drafts,
    updatedAt: new Date().toISOString(),
  };
  return {
    ...store,
    templates: {
      ...store.templates,
      [templateId]: nextEntry,
    },
    mistakes: mergeMistakes(store.mistakes, mistakes),
  };
}

export function recordSetAttempt(
  store: UserProgressStore,
  setId: number,
  overallAccuracy: number,
  zeroFormatErrors: boolean,
  partScores: {
    p1?: number;
    p2?: number;
    p3?: number;
    p4Friend?: number;
    p4Manager?: number;
  },
  mistakes: SpellingMistake[],
  drafts: SetDrafts
): UserProgressStore {
  const prev = store.sets[setId];
  const masteredNow = overallAccuracy >= 95 && zeroFormatErrors;
  const nextEntry = {
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, overallAccuracy),
    zeroFormatErrors: (prev?.zeroFormatErrors ?? false) || zeroFormatErrors,
    attempts: (prev?.attempts ?? 0) + 1,
    mastered: (prev?.mastered ?? false) || masteredNow,
    partScores: {
      p1: Math.max(prev?.partScores?.p1 ?? 0, partScores.p1 ?? 0),
      p2: Math.max(prev?.partScores?.p2 ?? 0, partScores.p2 ?? 0),
      p3: Math.max(prev?.partScores?.p3 ?? 0, partScores.p3 ?? 0),
      p4Friend: Math.max(prev?.partScores?.p4Friend ?? 0, partScores.p4Friend ?? 0),
      p4Manager: Math.max(prev?.partScores?.p4Manager ?? 0, partScores.p4Manager ?? 0),
    },
    drafts,
    updatedAt: new Date().toISOString(),
  };
  return {
    ...store,
    sets: {
      ...store.sets,
      [setId]: nextEntry,
    },
    mistakes: mergeMistakes(store.mistakes, mistakes),
  };
}

export function saveSetDraftsOnly(
  store: UserProgressStore,
  setId: number,
  drafts: SetDrafts
): UserProgressStore {
  const prev = store.sets[setId];
  return {
    ...store,
    sets: {
      ...store.sets,
      [setId]: {
        bestAccuracy: prev?.bestAccuracy ?? 0,
        zeroFormatErrors: prev?.zeroFormatErrors ?? false,
        attempts: prev?.attempts ?? 0,
        mastered: prev?.mastered ?? false,
        partScores: prev?.partScores ?? {},
        drafts,
        updatedAt: prev?.updatedAt ?? new Date().toISOString(),
      },
    },
  };
}

export function exportProgressJson(store: UserProgressStore): void {
  const blob = new Blob([JSON.stringify(store, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `aptis-writing-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImportedProgress(raw: string): UserProgressStore | null {
  try {
    const parsed = JSON.parse(raw) as Partial<UserProgressStore>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      version: 1,
      theme: parsed.theme === "dark" ? "dark" : "light",
      gradingMode: parsed.gradingMode === "strict" ? "strict" : "hybrid",
      templates: parsed.templates || {},
      sets: parsed.sets || {},
      mistakes: parsed.mistakes || {},
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    };
  } catch {
    return null;
  }
}

export function appendActivityLog(
  store: UserProgressStore,
  item: ActivityLogItem
): UserProgressStore {
  return {
    ...store,
    activities: [item, ...(store.activities || [])].slice(0, 100),
  };
}

export function mergeProgressStores(
  local: UserProgressStore,
  remote: UserProgressStore | null,
  remoteLogs?: ActivityLogItem[]
): UserProgressStore {
  if (!remote && (!remoteLogs || remoteLogs.length === 0)) return local;

  const r = remote || createEmptyStore();

  // Merge templates (keep highest accuracy, latest draft)
  const templates = { ...local.templates };
  for (const [id, rt] of Object.entries(r.templates || {})) {
    const lt = templates[id];
    if (!lt) {
      templates[id] = rt;
    } else {
      const remoteNewer = (rt.updatedAt || "") >= (lt.updatedAt || "");
      templates[id] = {
        bestAccuracy: Math.max(lt.bestAccuracy, rt.bestAccuracy),
        zeroFormatErrors: lt.zeroFormatErrors || rt.zeroFormatErrors,
        attempts: Math.max(lt.attempts, rt.attempts),
        mastered: lt.mastered || rt.mastered,
        lastDraft: remoteNewer ? rt.lastDraft ?? lt.lastDraft : lt.lastDraft ?? rt.lastDraft,
        lastP1Drafts: remoteNewer
          ? rt.lastP1Drafts ?? lt.lastP1Drafts
          : lt.lastP1Drafts ?? rt.lastP1Drafts,
        updatedAt: remoteNewer ? rt.updatedAt : lt.updatedAt,
      };
    }
  }

  // Merge sets
  const sets = { ...local.sets };
  for (const [idStr, rs] of Object.entries(r.sets || {})) {
    const id = Number(idStr);
    const ls = sets[id];
    if (!ls) {
      sets[id] = rs;
    } else {
      const remoteNewer = (rs.updatedAt || "") >= (ls.updatedAt || "");
      sets[id] = {
        bestAccuracy: Math.max(ls.bestAccuracy, rs.bestAccuracy),
        zeroFormatErrors: ls.zeroFormatErrors || rs.zeroFormatErrors,
        attempts: Math.max(ls.attempts, rs.attempts),
        mastered: ls.mastered || rs.mastered,
        partScores: {
          p1: Math.max(ls.partScores?.p1 ?? 0, rs.partScores?.p1 ?? 0),
          p2: Math.max(ls.partScores?.p2 ?? 0, rs.partScores?.p2 ?? 0),
          p3: Math.max(ls.partScores?.p3 ?? 0, rs.partScores?.p3 ?? 0),
          p4Friend: Math.max(ls.partScores?.p4Friend ?? 0, rs.partScores?.p4Friend ?? 0),
          p4Manager: Math.max(ls.partScores?.p4Manager ?? 0, rs.partScores?.p4Manager ?? 0),
        },
        drafts: remoteNewer ? rs.drafts ?? ls.drafts : ls.drafts ?? rs.drafts,
        updatedAt: remoteNewer ? rs.updatedAt : ls.updatedAt,
      };
    }
  }

  // Merge mistakes
  const mistakes = { ...local.mistakes };
  for (const [key, rm] of Object.entries(r.mistakes || {})) {
    const lm = mistakes[key];
    if (!lm) {
      mistakes[key] = rm;
    } else {
      const wrongTyped: Record<string, number> = { ...lm.wrongTyped };
      for (const [w, cnt] of Object.entries(rm.wrongTyped || {})) {
        wrongTyped[w] = Math.max(wrongTyped[w] || 0, cnt);
      }
      mistakes[key] = {
        expected: lm.expected || rm.expected,
        totalMistakes: Math.max(lm.totalMistakes, rm.totalMistakes),
        wrongTyped,
        lastSeen: (rm.lastSeen || "") >= (lm.lastSeen || "") ? rm.lastSeen : lm.lastSeen,
      };
    }
  }

  // Merge activities & deduplicate
  const allLogs = [
    ...(remoteLogs || []),
    ...(r.activities || []),
    ...(local.activities || []),
  ];
  const seen = new Set<string>();
  const activities: ActivityLogItem[] = [];
  for (const log of allLogs) {
    const dedupKey = `${log.targetId}|${log.createdAt.slice(0, 19)}|${log.accuracy}`;
    if (!seen.has(dedupKey)) {
      seen.add(dedupKey);
      activities.push(log);
    }
  }
  activities.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

  return {
    version: 1,
    theme: local.theme,
    gradingMode: local.gradingMode ?? r.gradingMode ?? "hybrid",
    templates,
    sets,
    mistakes,
    activities: activities.slice(0, 100),
  };
}
