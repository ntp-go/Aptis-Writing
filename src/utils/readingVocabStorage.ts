import {
  READING_PART4_VOCAB,
  READING_VOCAB_GROUPS,
  type ReadingVocabItem,
} from "../data/readingPart4Vocab";

export const READING_VOCAB_STORAGE_KEY = "aptis_reading_p4_vocab_v1";

export type VocabPracticeMode = "quiz" | "type" | "flashcard";

export interface ReadingVocabProgressState {
  version: 1;
  selectedGroup: string; // "all" or groupId ("g1".."g6")
  mode: VocabPracticeMode;
  autoSpeak: boolean;
  speechRate: number; // 1 | 0.8
  masteredIds: string[];
  wrongCounts: Record<string, number>;
  requeuedTotal: number;
  queuesByGroup: Record<string, string[]>;
}

const VALID_ITEM_IDS = new Set(READING_PART4_VOCAB.map((x) => x.id));
const VALID_GROUPS = new Set(["all", ...READING_VOCAB_GROUPS.map((g) => g.id)]);

export function getItemsForScope(scope: string): ReadingVocabItem[] {
  if (scope === "all") return READING_PART4_VOCAB;
  return READING_PART4_VOCAB.filter((item) => item.groupId === scope);
}

export function reconcileScopeQueue(
  existingQueue: string[] | undefined,
  scope: string,
  masteredSet: Set<string>
): string[] {
  const scopeItems = getItemsForScope(scope);
  const scopeIdSet = new Set(scopeItems.map((item) => item.id));
  const kept: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(existingQueue)) {
    for (const id of existingQueue) {
      if (scopeIdSet.has(id) && !masteredSet.has(id) && !seen.has(id)) {
        kept.push(id);
        seen.add(id);
      }
    }
  }

  for (const item of scopeItems) {
    if (!masteredSet.has(item.id) && !seen.has(item.id)) {
      kept.push(item.id);
      seen.add(item.id);
    }
  }

  return kept;
}

export function reconcileAllQueues(
  queuesByGroup: Record<string, string[]> | undefined,
  masteredIds: string[]
): Record<string, string[]> {
  const masteredSet = new Set(masteredIds.filter((id) => VALID_ITEM_IDS.has(id)));
  const next: Record<string, string[]> = {};
  for (const scope of VALID_GROUPS) {
    next[scope] = reconcileScopeQueue(queuesByGroup?.[scope], scope, masteredSet);
  }
  return next;
}

export function createInitialReadingVocabState(): ReadingVocabProgressState {
  return {
    version: 1,
    selectedGroup: "all",
    mode: "quiz",
    autoSpeak: false,
    speechRate: 1,
    masteredIds: [],
    wrongCounts: {},
    requeuedTotal: 0,
    queuesByGroup: reconcileAllQueues(undefined, []),
  };
}

export function loadReadingVocabProgress(): ReadingVocabProgressState {
  try {
    const raw = localStorage.getItem(READING_VOCAB_STORAGE_KEY);
    if (!raw) return createInitialReadingVocabState();
    const parsed = JSON.parse(raw) as Partial<ReadingVocabProgressState>;

    const selectedGroup =
      typeof parsed.selectedGroup === "string" && VALID_GROUPS.has(parsed.selectedGroup)
        ? parsed.selectedGroup
        : "all";

    const mode: VocabPracticeMode =
      parsed.mode === "type" || parsed.mode === "flashcard" || parsed.mode === "quiz"
        ? parsed.mode
        : "quiz";

    const masteredIds = Array.isArray(parsed.masteredIds)
      ? Array.from(new Set(parsed.masteredIds.filter((id) => VALID_ITEM_IDS.has(id))))
      : [];

    const wrongCounts: Record<string, number> = {};
    if (parsed.wrongCounts && typeof parsed.wrongCounts === "object") {
      for (const [id, count] of Object.entries(parsed.wrongCounts)) {
        if (VALID_ITEM_IDS.has(id) && typeof count === "number" && count > 0) {
          wrongCounts[id] = count;
        }
      }
    }

    return {
      version: 1,
      selectedGroup,
      mode,
      autoSpeak: Boolean(parsed.autoSpeak),
      speechRate: parsed.speechRate === 0.8 ? 0.8 : 1,
      masteredIds,
      wrongCounts,
      requeuedTotal:
        typeof parsed.requeuedTotal === "number" && parsed.requeuedTotal >= 0
          ? parsed.requeuedTotal
          : 0,
      queuesByGroup: reconcileAllQueues(parsed.queuesByGroup, masteredIds),
    };
  } catch {
    return createInitialReadingVocabState();
  }
}

export function saveReadingVocabProgress(state: ReadingVocabProgressState): void {
  try {
    localStorage.setItem(READING_VOCAB_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function markWordMasteredInState(
  prev: ReadingVocabProgressState,
  wordId: string
): ReadingVocabProgressState {
  const masteredIds = prev.masteredIds.includes(wordId)
    ? prev.masteredIds
    : [...prev.masteredIds, wordId];
  const queuesByGroup: Record<string, string[]> = {};
  for (const scope of VALID_GROUPS) {
    const q = prev.queuesByGroup[scope] || [];
    queuesByGroup[scope] = q.filter((id) => id !== wordId);
  }
  return {
    ...prev,
    masteredIds,
    queuesByGroup,
  };
}

export function pushWordToEndOfQueueInState(
  prev: ReadingVocabProgressState,
  wordId: string,
  activeScope: string
): ReadingVocabProgressState {
  const item = READING_PART4_VOCAB.find((x) => x.id === wordId);
  const scopesToRotate = new Set<string>([activeScope, "all"]);
  if (item) scopesToRotate.add(item.groupId);

  const queuesByGroup: Record<string, string[]> = { ...prev.queuesByGroup };
  for (const scope of VALID_GROUPS) {
    const currentQ = queuesByGroup[scope] || [];
    if (!scopesToRotate.has(scope)) continue;
    if (currentQ.includes(wordId)) {
      queuesByGroup[scope] = [...currentQ.filter((id) => id !== wordId), wordId];
    }
  }

  return {
    ...prev,
    wrongCounts: {
      ...prev.wrongCounts,
      [wordId]: (prev.wrongCounts[wordId] || 0) + 1,
    },
    requeuedTotal: prev.requeuedTotal + 1,
    queuesByGroup,
  };
}

export function shuffleRemainingQueueInState(
  prev: ReadingVocabProgressState,
  scope: string
): ReadingVocabProgressState {
  const current = [...(prev.queuesByGroup[scope] || [])];
  for (let i = current.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [current[i], current[j]] = [current[j], current[i]];
  }
  return {
    ...prev,
    queuesByGroup: {
      ...prev.queuesByGroup,
      [scope]: current,
    },
  };
}

export function resetReadingScopeInState(
  prev: ReadingVocabProgressState,
  scope: string
): ReadingVocabProgressState {
  if (scope === "all") {
    return {
      ...createInitialReadingVocabState(),
      selectedGroup: prev.selectedGroup,
      mode: prev.mode,
      autoSpeak: prev.autoSpeak,
      speechRate: prev.speechRate,
    };
  }

  const scopeIds = new Set(getItemsForScope(scope).map((x) => x.id));
  const masteredIds = prev.masteredIds.filter((id) => !scopeIds.has(id));
  const nextWrongCounts: Record<string, number> = {};
  for (const [id, count] of Object.entries(prev.wrongCounts)) {
    if (!scopeIds.has(id)) nextWrongCounts[id] = count;
  }

  const nextQueues: Record<string, string[]> = {
    ...prev.queuesByGroup,
    [scope]: undefined as unknown as string[],
  };

  return {
    ...prev,
    masteredIds,
    wrongCounts: nextWrongCounts,
    queuesByGroup: reconcileAllQueues(nextQueues, masteredIds),
  };
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function speakEnglishWord(text: string, rate = 1): boolean {
  if (!isSpeechSupported()) return false;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    // Replace " / " with ", " so Web Speech reads "loosen, tighten screws" cleanly instead of "slash"
    const spokenText = text.replace(/\s*\/\s*/g, ", ");
    const utter = new SpeechSynthesisUtterance(spokenText);
    utter.lang = "en-US";
    utter.rate = rate;

    const voices = synth.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang === "en-US" && /natural|google|zira|david|aria/i.test(v.name)) ||
      voices.find((v) => v.lang.startsWith("en-US")) ||
      voices.find((v) => v.lang.startsWith("en-GB")) ||
      voices.find((v) => v.lang.startsWith("en"));
    if (preferredVoice) {
      utter.voice = preferredVoice;
    }

    synth.speak(utter);
    return true;
  } catch {
    return false;
  }
}
