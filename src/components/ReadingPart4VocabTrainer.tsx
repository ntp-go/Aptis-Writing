import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  HelpCircle,
  Keyboard,
  Lightbulb,
  ListChecks,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import {
  READING_PART4_QUICK_RULES,
  READING_PART4_VOCAB,
  READING_VOCAB_GROUPS,
  type ReadingVocabItem,
} from "../data/readingPart4Vocab";
import {
  getItemsForScope,
  isSpeechSupported,
  loadReadingVocabProgress,
  markWordMasteredInState,
  pushWordToEndOfQueueInState,
  resetReadingScopeInState,
  saveReadingVocabProgress,
  shuffleRemainingQueueInState,
  speakEnglishWord,
  type ReadingVocabProgressState,
  type VocabPracticeMode,
} from "../utils/readingVocabStorage";

interface FeedbackState {
  item: ReadingVocabItem;
  outcome: "mastered" | "requeued";
  userAnswer?: string;
}

const ITEM_BY_ID = new Map(READING_PART4_VOCAB.map((x) => [x.id, x]));
const GROUP_BY_ID = new Map(READING_VOCAB_GROUPS.map((g) => [g.id, g]));

function normalizeTypedAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, " ");
}

function isTypedAnswerCorrect(typed: string, item: ReadingVocabItem): boolean {
  const normTyped = normalizeTypedAnswer(typed);
  if (!normTyped) return false;
  const relaxedTyped = normTyped.replace(/-/g, " ");

  const candidates = [item.word, ...(item.acceptedAnswers || [])];
  for (const cand of candidates) {
    const normCand = normalizeTypedAnswer(cand);
    const relaxedCand = normCand.replace(/-/g, " ");
    if (normTyped === normCand || relaxedTyped === relaxedCand) {
      return true;
    }
  }
  return false;
}

function maskWordInNote(note: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    return note.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "_____");
  } catch {
    return note;
  }
}

function buildQuizOptions(target: ReadingVocabItem, seed: number): ReadingVocabItem[] {
  const targetMeaning = target.meaning.trim().toLowerCase();
  const usedMeanings = new Set<string>([targetMeaning]);

  const sameGroupPool = READING_PART4_VOCAB.filter(
    (x) => x.id !== target.id && x.groupId === target.groupId
  );
  const otherPool = READING_PART4_VOCAB.filter(
    (x) => x.id !== target.id && x.groupId !== target.groupId
  );

  // Deterministic pseudo-random sort using seed so options stay stable during one turn
  // and reshuffle when word comes back later in the queue
  const hashRank = (id: string, salt: number) => {
    let h = salt + 2166136261;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % 100000;
  };

  const orderedCandidates = [
    ...[...sameGroupPool].sort((a, b) => hashRank(a.id, seed) - hashRank(b.id, seed)),
    ...[...otherPool].sort((a, b) => hashRank(a.id, seed + 17) - hashRank(b.id, seed + 17)),
  ];

  const distractors: ReadingVocabItem[] = [];
  for (const cand of orderedCandidates) {
    const m = cand.meaning.trim().toLowerCase();
    if (!usedMeanings.has(m)) {
      usedMeanings.add(m);
      distractors.push(cand);
      if (distractors.length === 3) break;
    }
  }

  const options = [target, ...distractors];
  options.sort((a, b) => hashRank(a.id, seed + 99) - hashRank(b.id, seed + 99));
  return options;
}

export function ReadingPart4VocabTrainer() {
  const [state, setState] = useState<ReadingVocabProgressState>(() =>
    loadReadingVocabProgress()
  );
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Per-card interaction state
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [typedInput, setTypedInput] = useState("");
  const [showTypeHint, setShowTypeHint] = useState(false);
  const [autoAdvanceOnRight, setAutoAdvanceOnRight] = useState(false);
  const [selectedQuizOptionId, setSelectedQuizOptionId] = useState<string | null>(null);
  const [quizSeed, setQuizSeed] = useState(1);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [lastQuickToast, setLastQuickToast] = useState<string | null>(null);

  // Collapsible vocabulary directory
  const [showWordList, setShowWordList] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [listFilter, setListFilter] = useState<"all" | "pending" | "mastered" | "hard">("all");

  const speechAvailable = useMemo(() => isSpeechSupported(), []);

  // Persist to localStorage on every state update
  useEffect(() => {
    saveReadingVocabProgress(state);
  }, [state]);

  const activeScope = state.selectedGroup;
  const scopeItems = useMemo(() => getItemsForScope(activeScope), [activeScope]);
  const masteredSet = useMemo(() => new Set(state.masteredIds), [state.masteredIds]);
  const currentQueue = state.queuesByGroup[activeScope] || [];

  const masteredInScope = useMemo(
    () => scopeItems.filter((item) => masteredSet.has(item.id)).length,
    [scopeItems, masteredSet]
  );
  const totalInScope = scopeItems.length;
  const progressPct = totalInScope > 0 ? Math.round((masteredInScope / totalInScope) * 100) : 0;

  const headItem: ReadingVocabItem | null =
    currentQueue.length > 0 ? ITEM_BY_ID.get(currentQueue[0]) || null : null;

  const displayItem: ReadingVocabItem | null = feedback ? feedback.item : headItem;

  const quizOptions = useMemo(() => {
    if (!displayItem || state.mode !== "quiz") return [];
    return buildQuizOptions(displayItem, quizSeed);
  }, [displayItem, state.mode, quizSeed]);

  const triggerSpeak = useCallback(
    (word: string) => {
      const ok = speakEnglishWord(word, state.speechRate);
      if (!ok) {
        setSpeechNotice("Trình duyệt hiện tại không hỗ trợ đọc giọng nói Web Speech API.");
      } else {
        setSpeechNotice(null);
      }
    },
    [state.speechRate]
  );

  // Optional auto-speak when moving to a new card (not in feedback state & not in type mode before answering)
  useEffect(() => {
    if (!state.autoSpeak || !headItem || feedback || state.mode === "type") return;
    triggerSpeak(headItem.word);
  }, [headItem?.id, state.autoSpeak, state.mode, feedback, triggerSpeak]);

  const clearCardUI = useCallback(() => {
    setFeedback(null);
    setIsFlipped(false);
    setTypedInput("");
    setShowTypeHint(false);
    setSelectedQuizOptionId(null);
    setQuizSeed((s) => s + 1);
  }, []);

  const handleSelectScope = (nextScope: string) => {
    setState((prev) => ({ ...prev, selectedGroup: nextScope }));
    setConfirmReset(false);
    setLastQuickToast(null);
    clearCardUI();
  };

  const handleSelectMode = (nextMode: VocabPracticeMode) => {
    setState((prev) => ({ ...prev, mode: nextMode }));
    clearCardUI();
  };

  const handleMasterWord = useCallback(
    (item: ReadingVocabItem, userAnswer?: string, immediateAdvance?: boolean) => {
      setState((prev) => markWordMasteredInState(prev, item.id));
      if (immediateAdvance) {
        setLastQuickToast(`Đã thuộc "${item.word}" (+1 tiến độ)`);
        clearCardUI();
      } else {
        setLastQuickToast(null);
        setFeedback({ item, outcome: "mastered", userAnswer });
      }
    },
    [clearCardUI]
  );

  const handleRequeueWord = useCallback(
    (item: ReadingVocabItem, userAnswer?: string) => {
      setState((prev) => pushWordToEndOfQueueInState(prev, item.id, activeScope));
      setLastQuickToast(null);
      setIsFlipped(true);
      setFeedback({ item, outcome: "requeued", userAnswer });
    },
    [activeScope]
  );

  const handleQuizPick = (picked: ReadingVocabItem) => {
    if (!headItem || feedback) return;
    setSelectedQuizOptionId(picked.id);
    if (picked.id === headItem.id) {
      handleMasterWord(headItem, picked.meaning, false);
    } else {
      handleRequeueWord(headItem, picked.meaning);
    }
  };

  const handleTypeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!headItem || feedback) return;
    if (!typedInput.trim()) return;

    if (state.autoSpeak) {
      triggerSpeak(headItem.word);
    }

    if (isTypedAnswerCorrect(typedInput, headItem)) {
      handleMasterWord(headItem, typedInput.trim(), false);
    } else {
      handleRequeueWord(headItem, typedInput.trim());
    }
  };

  // Optional auto-advance timer after answering RIGHT in quiz/type
  useEffect(() => {
    if (!autoAdvanceOnRight || !feedback || feedback.outcome !== "mastered") return;
    const timer = window.setTimeout(() => {
      clearCardUI();
    }, 950);
    return () => window.clearTimeout(timer);
  }, [autoAdvanceOnRight, feedback, clearCardUI]);

  // Global keyboard shortcuts (disabled while typing inside inputs or modal open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && showRulesModal) {
        setShowRulesModal(false);
        return;
      }
      if (showRulesModal) return;

      const activeEl = document.activeElement;
      const isInputFocused =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT");

      if (feedback) {
        if (e.key === "Enter" || (!isInputFocused && e.key === " ")) {
          e.preventDefault();
          clearCardUI();
        }
        return;
      }

      if (!headItem || isInputFocused) return;

      if (state.mode === "quiz" && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (quizOptions[idx]) {
          e.preventDefault();
          handleQuizPick(quizOptions[idx]);
        }
      } else if (state.mode === "flashcard") {
        if (e.key === " ") {
          e.preventDefault();
          setIsFlipped((f) => !f);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showRulesModal, feedback, headItem, state.mode, quizOptions, clearCardUI]);

  const handleResetScope = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setState((prev) => resetReadingScopeInState(prev, activeScope));
    setConfirmReset(false);
    setLastQuickToast("Đã đặt lại danh sách học để ôn lại từ đầu.");
    clearCardUI();
  };

  const handleResetAll140 = () => {
    setState((prev) => resetReadingScopeInState(prev, "all"));
    setConfirmReset(false);
    setLastQuickToast("Đã reset toàn bộ 140 từ vựng Reading Part 4.");
    clearCardUI();
  };

  const handleShuffleQueue = () => {
    setState((prev) => shuffleRemainingQueueInState(prev, activeScope));
    clearCardUI();
    setLastQuickToast("Đã trộn ngẫu nhiên các từ còn lại trong hàng đợi.");
  };

  const handleRestoreWordToQueue = (wordId: string) => {
    setState((prev) => {
      const nextMastered = prev.masteredIds.filter((id) => id !== wordId);
      const item = ITEM_BY_ID.get(wordId);
      const nextQueues = { ...prev.queuesByGroup };
      for (const scope of ["all", item?.groupId].filter(Boolean) as string[]) {
        const current = nextQueues[scope] || [];
        if (!current.includes(wordId)) {
          nextQueues[scope] = [...current, wordId];
        }
      }
      return {
        ...prev,
        masteredIds: nextMastered,
        queuesByGroup: nextQueues,
      };
    });
    setLastQuickToast("Đã đưa từ này trở lại cuối hàng đợi để ôn lại.");
  };

  // Filtered directory list for bottom reference table
  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopeItems.filter((item) => {
      const isMastered = masteredSet.has(item.id);
      const wrongs = state.wrongCounts[item.id] || 0;
      if (listFilter === "pending" && isMastered) return false;
      if (listFilter === "mastered" && !isMastered) return false;
      if (listFilter === "hard" && wrongs === 0) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q)
      );
    });
  }, [scopeItems, masteredSet, state.wrongCounts, listFilter, searchQuery]);

  const activeGroupObj = activeScope === "all" ? null : GROUP_BY_ID.get(activeScope) || null;
  const maskedHintNote = displayItem ? maskWordInNote(displayItem.note, displayItem.word) : "";
  const firstLetterHint = displayItem
    ? `${displayItem.word.slice(0, 1)}${"_".repeat(Math.max(2, Math.min(8, displayItem.word.length - 1)))} (${displayItem.word.length} ký tự)`
    : "";

  return (
    <div className="stack-lg">
      {/* HEADER & PROGRESS */}
      <section className="card card-pad stack-md">
        <div className="row-between">
          <div>
            <div className="row-gap">
              <BookMarked size={22} color="var(--primary)" />
              <h2 className="section-title">Từ vựng Reading Part 4 (Opinion Matching)</h2>
              <span className="status-pill status-not_started">
                {READING_PART4_VOCAB.length} từ · 6 nhóm
              </span>
            </div>
            <p className="muted small" style={{ margin: "6px 0 0" }}>
              Cơ chế hàng đợi (Queue): trả lời <strong>Đúng / Đã thuộc</strong> sẽ loại khỏi hàng đợi;{" "}
              <strong>Sai / Quên</strong> sẽ hiện nghĩa + Paraphrase và đẩy xuống cuối hàng đợi để gặp lại.
            </p>
          </div>

          <div className="row-gap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowRulesModal(true)}
            >
              <Lightbulb size={15} />
              5 Quy tắc dò bài nhanh
            </button>

            <button
              type="button"
              className={`btn btn-sm ${confirmReset ? "btn-danger-ghost" : ""}`}
              onClick={handleResetScope}
              onBlur={() => setConfirmReset(false)}
              title="Đưa danh sách phạm vi đang chọn về 0% để học lại"
            >
              <RotateCcw size={14} />
              {confirmReset
                ? `Xác nhận Reset ${activeScope === "all" ? "tất cả" : activeGroupObj?.code}?`
                : "Reset học lại"}
            </button>

            {activeScope !== "all" && state.masteredIds.length > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-danger-ghost"
                onClick={handleResetAll140}
                title="Xóa toàn bộ tiến độ của cả 140 từ"
              >
                Reset cả 140 từ
              </button>
            )}
          </div>
        </div>

        {/* GROUP SELECTOR */}
        <div className="chip-row" aria-label="Chọn nhóm từ vựng">
          <button
            type="button"
            className={`chip ${activeScope === "all" ? "active" : ""}`}
            onClick={() => handleSelectScope("all")}
          >
            Tất cả ({state.masteredIds.length}/{READING_PART4_VOCAB.length})
          </button>

          {READING_VOCAB_GROUPS.map((grp) => {
            const grpItems = getItemsForScope(grp.id);
            const grpDone = grpItems.filter((x) => masteredSet.has(x.id)).length;
            const grpFull = grpDone === grpItems.length && grpItems.length > 0;
            return (
              <button
                key={grp.id}
                type="button"
                className={`chip ${activeScope === grp.id ? "active" : ""}`}
                onClick={() => handleSelectScope(grp.id)}
                title={`${grp.code}: ${grp.name}`}
              >
                {grpFull ? "✓ " : ""}
                {grp.code}: {grp.shortName} ({grpDone}/{grpItems.length})
              </button>
            );
          })}
        </div>

        {/* SCOPE TITLE & PROGRESS BAR */}
        <div
          style={{
            padding: "12px 14px",
            borderRadius: 10,
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
          }}
        >
          <div className="row-between">
            <div className="small">
              <strong>
                {activeGroupObj
                  ? `${activeGroupObj.code}: ${activeGroupObj.name}`
                  : "Phạm vi: Toàn bộ 6 nhóm Reading Part 4"}
              </strong>
            </div>
            <div className="row-gap small">
              <span>
                Đã thuộc: <strong style={{ color: "var(--green)" }}>{masteredInScope}/{totalInScope}</strong>{" "}
                ({progressPct}%)
              </span>
              <span>·</span>
              <span>
                Còn trong hàng đợi: <strong>{currentQueue.length}</strong>
              </span>
              <span>·</span>
              <span>
                Đã đẩy lại cuối: <strong style={{ color: "var(--amber)" }}>{state.requeuedTotal}</strong> lượt
              </span>
            </div>
          </div>

          <div className="progress-track" style={{ height: 10, marginTop: 8 }}>
            <div
              className="progress-fill"
              style={{
                width: `${progressPct}%`,
                background: progressPct === 100 ? "#16a34a" : "var(--primary)",
              }}
            />
          </div>
        </div>
      </section>

      {/* TRAINING AREA */}
      <section className="card card-pad stack-md">
        {/* MODE SWITCHER & AUDIO CONTROLS */}
        <div className="row-between">
          <div className="mode-switch" role="tablist" aria-label="Chế độ luyện tập từ vựng">
            <button
              type="button"
              role="tab"
              aria-selected={state.mode === "quiz"}
              className={`mode-btn ${state.mode === "quiz" ? "active" : ""}`}
              onClick={() => handleSelectMode("quiz")}
            >
              <ListChecks size={15} />
              Trắc nghiệm nhanh
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={state.mode === "type"}
              className={`mode-btn ${state.mode === "type" ? "active" : ""}`}
              onClick={() => handleSelectMode("type")}
            >
              <Keyboard size={15} />
              Gõ từ tiếng Anh
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={state.mode === "flashcard"}
              className={`mode-btn ${state.mode === "flashcard" ? "active" : ""}`}
              onClick={() => handleSelectMode("flashcard")}
            >
              <Sparkles size={15} />
              Tự đánh giá (Flashcard)
            </button>
          </div>

          <div className="row-gap">
            {state.mode !== "flashcard" && (
              <label
                className="row-gap small muted"
                style={{ cursor: "pointer", userSelect: "none" }}
                title="Khi trả lời đúng sẽ tự chuyển sang từ tiếp theo sau ~1 giây"
              >
                <input
                  type="checkbox"
                  checked={autoAdvanceOnRight}
                  onChange={(e) => setAutoAdvanceOnRight(e.target.checked)}
                />
                Tự qua câu khi đúng
              </label>
            )}

            <button
              type="button"
              className={`btn btn-sm ${state.autoSpeak ? "btn-primary" : ""}`}
              onClick={() =>
                setState((prev) => ({ ...prev, autoSpeak: !prev.autoSpeak }))
              }
              title="Tự phát âm tiếng Anh mỗi khi sang thẻ mới"
            >
              <Volume2 size={14} />
              {state.autoSpeak ? "Tự phát âm: BẬT" : "Tự phát âm: TẮT"}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  speechRate: prev.speechRate === 1 ? 0.8 : 1,
                }))
              }
              title="Đổi tốc độ đọc tiếng Anh"
            >
              Tốc độ: {state.speechRate}x
            </button>

            {currentQueue.length > 1 && !feedback && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleShuffleQueue}
                title="Trộn ngẫu nhiên thứ tự các từ còn lại trong hàng đợi"
              >
                <Shuffle size={14} />
                Trộn hàng đợi
              </button>
            )}
          </div>
        </div>

        {lastQuickToast && (
          <div className="grade-feedback grade-feedback-accepted small row-between">
            <span>{lastQuickToast}</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setLastQuickToast(null)}
              style={{ padding: "2px 8px", fontSize: 12 }}
            >
              Ẩn
            </button>
          </div>
        )}

        {speechNotice && (
          <div className="fallback-toast small">
            <span>{speechNotice}</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSpeechNotice(null)}
              style={{ padding: "2px 8px" }}
            >
              Đóng
            </button>
          </div>
        )}

        {/* EMPTY QUEUE = COMPLETED 100% */}
        {!displayItem ? (
          <div className="vocab-complete-box stack-md">
            <CheckCircle2 size={44} color="var(--green)" style={{ margin: "0 auto" }} />
            <div>
              <h3 className="section-title" style={{ color: "var(--green)" }}>
                Hoàn thành 100% hàng đợi! ({totalInScope}/{totalInScope} từ)
              </h3>
              <p className="muted" style={{ marginTop: 6 }}>
                Bạn đã thuộc sạch toàn bộ danh sách{" "}
                <strong>
                  {activeGroupObj ? `${activeGroupObj.code}: ${activeGroupObj.name}` : "140 từ Reading Part 4"}
                </strong>
                . Tiến độ đã được lưu tự động trong trình duyệt.
              </p>
            </div>
            <div className="row-gap" style={{ justifyContent: "center" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setState((prev) => resetReadingScopeInState(prev, activeScope));
                  clearCardUI();
                }}
              >
                <RotateCcw size={16} />
                Ôn lại phạm vi này từ đầu
              </button>
              {activeScope !== "all" && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => handleSelectScope("all")}
                >
                  Chuyển sang Tất cả ({state.masteredIds.length}/{READING_PART4_VOCAB.length})
                </button>
              )}
            </div>
          </div>
        ) : (
          /* ACTIVE QUEUE CARD */
          <div className="vocab-stage-card stack-md">
            {/* TOP META ROW OF CARD */}
            <div className="row-between">
              <div className="row-gap">
                <span className="status-pill status-not_started">
                  {GROUP_BY_ID.get(displayItem.groupId)?.code} ·{" "}
                  {GROUP_BY_ID.get(displayItem.groupId)?.shortName}
                </span>
                {(state.wrongCounts[displayItem.id] || 0) > 0 && (
                  <span className="status-pill status-practicing">
                    Đã đẩy lại {state.wrongCounts[displayItem.id]} lần
                  </span>
                )}
              </div>
              <div className="small muted">
                Hàng đợi còn: <strong>{currentQueue.length}</strong> từ
              </div>
            </div>

            {/* PROMPT DISPLAY AREA */}
            {state.mode === "type" ? (
              <div className="vocab-prompt-center stack-sm">
                <div className="small soft" style={{ fontWeight: 600 }}>
                  Gõ lại từ / cụm từ tiếng Anh tương ứng với nghĩa:
                </div>
                <div className="vocab-main-word">{displayItem.meaning}</div>

                <div className="row-gap" style={{ justifyContent: "center" }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => triggerSpeak(displayItem.word)}
                    disabled={!speechAvailable}
                    title="Nghe phát âm tiếng Anh làm gợi ý"
                  >
                    <Volume2 size={15} />
                    Nghe phát âm gợi ý
                  </button>
                  {!feedback && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setShowTypeHint((v) => !v)}
                    >
                      <Eye size={14} />
                      {showTypeHint ? "Ẩn gợi ý" : "Gợi ý chữ đầu & Paraphrase"}
                    </button>
                  )}
                </div>

                {showTypeHint && !feedback && (
                  <div className="vi-box small" style={{ textAlign: "left", maxWidth: 620, margin: "4px auto 0" }}>
                    <div>
                      <strong>Số chữ & chữ cái đầu:</strong> <code>{firstLetterHint}</code>
                    </div>
                    <div style={{ marginTop: 4 }}>
                      <strong>Paraphrase / Ghi chú:</strong> {maskedHintNote}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="vocab-prompt-center stack-sm">
                <div className="vocab-main-word">{displayItem.word}</div>
                <div className="row-gap" style={{ justifyContent: "center" }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => triggerSpeak(displayItem.word)}
                    disabled={!speechAvailable}
                    title="Nghe phát âm tiếng Anh (Web Speech API)"
                  >
                    <Volume2 size={15} />
                    Nghe phát âm
                  </button>

                  {state.mode === "flashcard" && !feedback && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setIsFlipped((f) => !f)}
                    >
                      <Eye size={14} />
                      {isFlipped ? "Ẩn nghĩa (Space)" : "Hiện nghĩa & Paraphrase (Space)"}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* INTERACTION BODY BY MODE (WHEN NO FEEDBACK BANNER YET) */}
            {!feedback && state.mode === "quiz" && (
              <div className="stack-md">
                <div className="vocab-options-grid">
                  {quizOptions.map((opt, idx) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`vocab-option-btn ${
                        selectedQuizOptionId === opt.id ? "selected" : ""
                      }`}
                      onClick={() => handleQuizPick(opt)}
                    >
                      <span className="vocab-option-key">{idx + 1}</span>
                      <span>{opt.meaning}</span>
                    </button>
                  ))}
                </div>

                <div className="row-between">
                  <span className="small soft">
                    Mẹo: Bấm phím <code>1</code>–<code>4</code> để chọn nhanh.
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-ghost"
                    onClick={() => handleRequeueWord(displayItem)}
                  >
                    <HelpCircle size={14} />
                    Chưa thuộc / Quên (Xem nghĩa & đẩy xuống cuối)
                  </button>
                </div>
              </div>
            )}

            {!feedback && state.mode === "type" && (
              <form onSubmit={handleTypeSubmit} className="stack-sm">
                <input
                  type="text"
                  className="writing-input"
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  placeholder="Nhập từ hoặc cụm từ tiếng Anh rồi nhấn Enter..."
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                />
                <div className="row-between">
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-ghost"
                    onClick={() => handleRequeueWord(displayItem)}
                  >
                    <HelpCircle size={14} />
                    Chưa thuộc / Quên — Xem đáp án & đẩy xuống cuối
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!typedInput.trim()}
                  >
                    <Check size={16} />
                    Kiểm tra (Enter)
                  </button>
                </div>
              </form>
            )}

            {!feedback && state.mode === "flashcard" && (
              <div className="stack-md">
                {isFlipped ? (
                  <div className="vocab-reveal-box stack-sm">
                    <div>
                      <span className="small muted">Nghĩa tiếng Việt:</span>
                      <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>
                        {displayItem.meaning}
                      </div>
                    </div>
                    <div className="small">
                      <strong>Ghi chú / Paraphrase:</strong>{" "}
                      <span className="keyword-hl" style={{ padding: "1px 6px" }}>
                        {displayItem.note}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    className="hint-box small muted"
                    style={{ textAlign: "center", cursor: "pointer" }}
                    onClick={() => setIsFlipped(true)}
                  >
                    Nhấn vào đây hoặc bấm phím <code>Space</code> để lật xem nghĩa tiếng Việt & cặp Paraphrase
                  </div>
                )}

                <div className="vocab-flashcard-actions">
                  <button
                    type="button"
                    className="btn btn-danger-ghost"
                    onClick={() => handleRequeueWord(displayItem)}
                  >
                    <XCircle size={17} />
                    Chưa thuộc / Quên (Đẩy xuống cuối)
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={() => handleMasterWord(displayItem, undefined, true)}
                  >
                    <CheckCircle2 size={17} />
                    Đã thuộc (Loại khỏi hàng đợi)
                  </button>
                </div>
              </div>
            )}

            {/* FEEDBACK BANNER AFTER ANSWERING OR CLICKING "CHƯA THUỘC" */}
            {feedback && (
              <div
                className={`grade-feedback ${
                  feedback.outcome === "mastered"
                    ? "grade-feedback-exact"
                    : "grade-feedback-warning"
                } stack-sm`}
              >
                <div className="row-between">
                  <div className="row-gap">
                    {feedback.outcome === "mastered" ? (
                      <>
                        <CheckCircle2 size={19} color="var(--green)" />
                        <strong style={{ color: "var(--green)", fontSize: 15 }}>
                          Chính xác! Đã thuộc & loại khỏi hàng đợi ({masteredInScope}/{totalInScope})
                        </strong>
                      </>
                    ) : (
                      <>
                        <XCircle size={19} color="var(--amber)" />
                        <strong style={{ color: "var(--amber)", fontSize: 15 }}>
                          Đã đẩy &ldquo;{feedback.item.word}&rdquo; xuống cuối hàng đợi để lát sau gặp lại!
                        </strong>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => triggerSpeak(feedback.item.word)}
                    disabled={!speechAvailable}
                  >
                    <Volume2 size={14} />
                    Nghe lại
                  </button>
                </div>

                {feedback.userAnswer && feedback.outcome === "requeued" && (
                  <div className="small muted">
                    Bạn đã chọn/gõ: <strong style={{ color: "var(--red)" }}>{feedback.userAnswer}</strong>
                  </div>
                )}

                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 8,
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                  }}
                  className="stack-sm"
                >
                  <div className="row-gap" style={{ alignItems: "baseline" }}>
                    <strong style={{ fontSize: 17, color: "var(--primary)" }}>
                      {feedback.item.word}
                    </strong>
                    <span>—</span>
                    <strong style={{ fontSize: 15 }}>{feedback.item.meaning}</strong>
                  </div>
                  <div className="small">
                    <strong>Ghi chú / Paraphrase:</strong>{" "}
                    <span className="keyword-hl" style={{ padding: "1px 6px" }}>
                      {feedback.item.note}
                    </span>
                  </div>
                </div>

                <div className="row-between">
                  <span className="small muted">
                    {feedback.outcome === "mastered" && autoAdvanceOnRight
                      ? "Đang tự động chuyển sang từ tiếp theo..."
                      : "Nhấn Enter hoặc nút bên phải để học tiếp."}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={clearCardUI}
                  >
                    Từ tiếp theo (Enter) →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* COLLAPSIBLE WORD DIRECTORY & PARAPHRASE GLOSSARY */}
      <section className="card card-pad stack-md">
        <div className="row-between">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowWordList((v) => !v)}
          >
            {showWordList ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            {showWordList ? "Thu gọn bảng từ vựng" : "Xem danh sách từ & Paraphrase"} (
            {totalInScope} từ)
          </button>

          {showWordList && (
            <div className="chip-row">
              <button
                type="button"
                className={`chip ${listFilter === "all" ? "active" : ""}`}
                onClick={() => setListFilter("all")}
              >
                Tất cả ({totalInScope})
              </button>
              <button
                type="button"
                className={`chip ${listFilter === "pending" ? "active" : ""}`}
                onClick={() => setListFilter("pending")}
              >
                Còn lại ({totalInScope - masteredInScope})
              </button>
              <button
                type="button"
                className={`chip ${listFilter === "mastered" ? "active" : ""}`}
                onClick={() => setListFilter("mastered")}
              >
                Đã thuộc ({masteredInScope})
              </button>
              <button
                type="button"
                className={`chip ${listFilter === "hard" ? "active" : ""}`}
                onClick={() => setListFilter("hard")}
              >
                Hay quên
              </button>
            </div>
          )}
        </div>

        {showWordList && (
          <div className="stack-sm">
            <div style={{ position: "relative", maxWidth: 420 }}>
              <Search
                size={15}
                style={{
                  position: "absolute",
                  left: 11,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-soft)",
                }}
              />
              <input
                type="text"
                className="search-input"
                style={{ paddingLeft: 34 }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm từ tiếng Anh, nghĩa Việt hoặc paraphrase..."
              />
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Từ tiếng Anh</th>
                    <th>Nghĩa tiếng Việt</th>
                    <th>Ghi chú / Paraphrase</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDirectory.map((item) => {
                    const done = masteredSet.has(item.id);
                    const wrongs = state.wrongCounts[item.id] || 0;
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="row-gap">
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: "3px 7px" }}
                              onClick={() => triggerSpeak(item.word)}
                              disabled={!speechAvailable}
                              title={`Nghe "${item.word}"`}
                            >
                              <Volume2 size={13} />
                            </button>
                            <strong>{item.word}</strong>
                          </div>
                        </td>
                        <td>{item.meaning}</td>
                        <td>
                          <span className="small muted">{item.note}</span>
                        </td>
                        <td>
                          <div className="row-gap">
                            {done ? (
                              <>
                                <span className="status-pill status-mastered">Đã thuộc</span>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  style={{ padding: "2px 8px", fontSize: 12 }}
                                  onClick={() => handleRestoreWordToQueue(item.id)}
                                >
                                  Ôn lại
                                </button>
                              </>
                            ) : (
                              <span className="status-pill status-not_started">
                                Trong hàng đợi
                              </span>
                            )}
                            {wrongs > 0 && (
                              <span className="status-pill status-practicing">
                                Quên {wrongs}x
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredDirectory.length === 0 && (
                    <tr>
                      <td colSpan={4} className="muted" style={{ textAlign: "center", padding: 18 }}>
                        Không có từ nào phù hợp bộ lọc hiện tại.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* MODAL: 5 QUY TẮC DÒ BÀI NHANH */}
      {showRulesModal && (
        <div className="modal-backdrop" onClick={() => setShowRulesModal(false)}>
          <div
            className="card card-pad modal-card stack-md"
            style={{ maxWidth: 680, maxHeight: "90vh", overflowY: "auto" }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-rules-title"
          >
            <div className="row-between">
              <div className="row-gap">
                <Lightbulb size={21} color="var(--amber)" />
                <h3 id="quick-rules-title" className="section-title" style={{ fontSize: 17 }}>
                  5 Quy tắc dò bài nhanh — Reading Part 4
                </h3>
              </div>
              <button
                type="button"
                className="btn icon-btn"
                onClick={() => setShowRulesModal(false)}
                aria-label="Đóng cửa sổ mẹo"
              >
                <X size={16} />
              </button>
            </div>

            <div className="stack-sm">
              {READING_PART4_QUICK_RULES.map((rule) => (
                <div
                  key={rule.num}
                  style={{
                    padding: "11px 14px",
                    borderRadius: 10,
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    borderLeft: "4px solid var(--primary)",
                  }}
                  className="stack-sm"
                >
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                    {rule.num}. {rule.title}
                  </div>
                  <div className="small muted">{rule.description}</div>
                  {rule.highlights && rule.highlights.length > 0 && (
                    <div className="stack-sm" style={{ gap: 6 }}>
                      {rule.highlights.map((hl, i) => (
                        <div key={i} className="vi-box small" style={{ padding: "6px 10px" }}>
                          <code>{hl}</code>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowRulesModal(false)}
              >
                Đã hiểu, đóng lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
