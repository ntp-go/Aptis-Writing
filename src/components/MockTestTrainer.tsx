import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Play,
  Pause,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  Send,
  Loader2,
  AlertTriangle,
  Languages,
} from "lucide-react";
import type {
  AptisSet,
  GradeResult,
  GradingMode,
  SetDrafts,
  UserProgressStore,
  WordLimit,
} from "../types";
import {
  countWords,
  gradeHybridBatch,
  type HybridGradeItemInput,
} from "../utils/grader";
import { lookupPromptVi } from "../utils/hints";
import { getStatus } from "../utils/storage";
import { WordCounterBadge } from "./WordCounterBadge";
import { GradeReport } from "./GradeReport";
import { GradeStatusBadge, GradingModeToggle } from "./GradingModeToggle";

interface Props {
  sets: AptisSet[];
  progress: UserProgressStore;
  selectedSetId: number;
  gradingMode: GradingMode;
  onChangeGradingMode: (mode: GradingMode) => void;
  onSelectSet: (id: number) => void;
  onSaveDrafts: (setId: number, drafts: SetDrafts) => void;
  onSubmitFullSet: (
    setId: number,
    overallAccuracy: number,
    formatErrorCount: number,
    partScores: {
      p1: number;
      p2: number;
      p3: number;
      p4Friend: number;
      p4Manager: number;
    },
    mistakes: GradeResult["mistakes"],
    drafts: SetDrafts
  ) => void;
}

type ActivePart = 1 | 2 | 3 | 4;

const LIMITS: Record<"p1" | "p2" | "p3" | "p4f" | "p4m", WordLimit> = {
  p1: { min: 1, max: 5, safeMin: 1, safeMax: 5 },
  p2: { min: 20, max: 30, safeMin: 24, safeMax: 30 },
  p3: { min: 30, max: 40, safeMin: 34, safeMax: 40 },
  p4f: { min: 40, max: 50, safeMin: 42, safeMax: 50 },
  p4m: { min: 120, max: 150, safeMin: 135, safeMax: 150 },
};

const EMPTY_DRAFTS: SetDrafts = {
  p1: ["", "", "", "", ""],
  p2: "",
  p3: ["", "", ""],
  p4Friend: "",
  p4Manager: "",
};

interface FullGradeBundle {
  p1: GradeResult[];
  p2: GradeResult;
  p3: GradeResult[];
  p4Friend: GradeResult;
  p4Manager: GradeResult;
  partScores: {
    p1: number;
    p2: number;
    p3: number;
    p4Friend: number;
    p4Manager: number;
  };
  overallAccuracy: number;
  totalFormatErrors: number;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function MockTestTrainer({
  sets,
  progress,
  selectedSetId,
  gradingMode,
  onChangeGradingMode,
  onSelectSet,
  onSaveDrafts,
  onSubmitFullSet,
}: Props) {
  const [search, setSearch] = useState("");
  const [activePart, setActivePart] = useState<ActivePart>(1);

  // 50-minute APTIS Writing countdown timer
  const [timerVisible, setTimerVisible] = useState(true);
  const [timerRunning, setTimerRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(50 * 60);

  const currentSet = useMemo(
    () => sets.find((s) => s.id === selectedSetId) || sets[0],
    [sets, selectedSetId]
  );

  const [drafts, setDrafts] = useState<SetDrafts>(EMPTY_DRAFTS);
  const [partGrade, setPartGrade] = useState<Partial<FullGradeBundle>>({});
  const [fullGrade, setFullGrade] = useState<FullGradeBundle | null>(null);
  const [isGrading, setIsGrading] = useState(false);
  const [gradeNotice, setGradeNotice] = useState<string | null>(null);
  const [showPromptVi, setShowPromptVi] = useState(false);

  // Load saved drafts when switching set
  useEffect(() => {
    const saved = progress.sets[currentSet.id]?.drafts;
    setDrafts(
      saved
        ? {
            p1: saved.p1?.length === 5 ? saved.p1 : ["", "", "", "", ""],
            p2: saved.p2 || "",
            p3: saved.p3?.length === 3 ? saved.p3 : ["", "", ""],
            p4Friend: saved.p4Friend || "",
            p4Manager: saved.p4Manager || "",
          }
        : {
            p1: ["", "", "", "", ""],
            p2: "",
            p3: ["", "", ""],
            p4Friend: "",
            p4Manager: "",
          }
    );
    setPartGrade({});
    setFullGrade(null);
    setGradeNotice(null);
    setShowPromptVi(false);
    setActivePart(1);
    setSecondsLeft(50 * 60);
    setTimerRunning(false);
  }, [currentSet.id]);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const updateDrafts = (next: SetDrafts) => {
    setDrafts(next);
    onSaveDrafts(currentSet.id, next);
  };

  const filteredSets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sets;
    return sets.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        String(s.id).includes(q)
    );
  }, [sets, search]);

  const computeFullGrade = async (): Promise<{
    bundle: FullGradeBundle;
    notice?: string;
  }> => {
    const items: HybridGradeItemInput[] = [
      ...currentSet.part1.map((item, i) => ({
        id: `p1_${i}`,
        taskType: "p1" as const,
        question: item.question,
        expected: item.answer,
        userAnswer: drafts.p1[i] || "",
      })),
      {
        id: "p2",
        taskType: "p2",
        question: currentSet.part2.prompt,
        expected: currentSet.part2.answer,
        userAnswer: drafts.p2 || "",
      },
      ...currentSet.part3.map((item, i) => ({
        id: `p3_${i}`,
        taskType: "p3" as const,
        question: item.question,
        expected: item.answer,
        userAnswer: drafts.p3[i] || "",
      })),
      {
        id: "p4_friend",
        taskType: "p4-friend",
        question: currentSet.part4.friendPrompt,
        expected: currentSet.part4.friend.answer,
        userAnswer: drafts.p4Friend || "",
      },
      {
        id: "p4_manager",
        taskType: "p4-manager",
        question: currentSet.part4.managerPrompt,
        expected: currentSet.part4.manager.answer,
        userAnswer: drafts.p4Manager || "",
      },
    ];

    const { results, notice } = await gradeHybridBatch(items, gradingMode);
    const p1 = currentSet.part1.map((_, i) => results[`p1_${i}`]);
    const p2 = results.p2;
    const p3 = currentSet.part3.map((_, i) => results[`p3_${i}`]);
    const p4Friend = results.p4_friend;
    const p4Manager = results.p4_manager;

    const avg = (arr: number[]) =>
      Math.round((arr.reduce((a, b) => a + b, 0) / Math.max(arr.length, 1)) * 10) / 10;

    const partScores = {
      p1: avg(p1.map((r) => r.accuracy)),
      p2: p2.accuracy,
      p3: avg(p3.map((r) => r.accuracy)),
      p4Friend: p4Friend.accuracy,
      p4Manager: p4Manager.accuracy,
    };

    const overallAccuracy = avg([
      partScores.p1,
      partScores.p2,
      partScores.p3,
      partScores.p4Friend,
      partScores.p4Manager,
    ]);

    const allResults = [...p1, p2, ...p3, p4Friend, p4Manager];
    const totalFormatErrors = allResults.reduce(
      (sum, r) => sum + r.formatErrorCount,
      0
    );

    return {
      bundle: {
        p1,
        p2,
        p3,
        p4Friend,
        p4Manager,
        partScores,
        overallAccuracy,
        totalFormatErrors,
      },
      notice,
    };
  };

  const handleGradeCurrentPart = async () => {
    if (isGrading) return;
    setIsGrading(true);
    setGradeNotice(null);
    try {
      if (activePart === 1) {
        const { results, notice } = await gradeHybridBatch(
          currentSet.part1.map((item, i) => ({
            id: `p1_${i}`,
            taskType: "p1",
            question: item.question,
            expected: item.answer,
            userAnswer: drafts.p1[i] || "",
          })),
          gradingMode
        );
        const p1 = currentSet.part1.map((_, i) => results[`p1_${i}`]);
        setPartGrade((prev) => ({ ...prev, p1 }));
        setGradeNotice(notice ?? null);
      } else if (activePart === 2) {
        const { results, notice } = await gradeHybridBatch(
          [
            {
              id: "p2",
              taskType: "p2",
              question: currentSet.part2.prompt,
              expected: currentSet.part2.answer,
              userAnswer: drafts.p2 || "",
            },
          ],
          gradingMode
        );
        setPartGrade((prev) => ({ ...prev, p2: results.p2 }));
        setGradeNotice(notice ?? null);
      } else if (activePart === 3) {
        const { results, notice } = await gradeHybridBatch(
          currentSet.part3.map((item, i) => ({
            id: `p3_${i}`,
            taskType: "p3",
            question: item.question,
            expected: item.answer,
            userAnswer: drafts.p3[i] || "",
          })),
          gradingMode
        );
        const p3 = currentSet.part3.map((_, i) => results[`p3_${i}`]);
        setPartGrade((prev) => ({ ...prev, p3 }));
        setGradeNotice(notice ?? null);
      } else {
        const { results, notice } = await gradeHybridBatch(
          [
            {
              id: "p4_friend",
              taskType: "p4-friend",
              question: currentSet.part4.friendPrompt,
              expected: currentSet.part4.friend.answer,
              userAnswer: drafts.p4Friend || "",
            },
            {
              id: "p4_manager",
              taskType: "p4-manager",
              question: currentSet.part4.managerPrompt,
              expected: currentSet.part4.manager.answer,
              userAnswer: drafts.p4Manager || "",
            },
          ],
          gradingMode
        );
        setPartGrade((prev) => ({
          ...prev,
          p4Friend: results.p4_friend,
          p4Manager: results.p4_manager,
        }));
        setGradeNotice(notice ?? null);
      }
    } finally {
      setIsGrading(false);
    }
  };

  const handleSubmitFull = async () => {
    if (isGrading) return;
    setTimerRunning(false);
    setIsGrading(true);
    setGradeNotice(null);
    try {
      const { bundle, notice } = await computeFullGrade();
      setFullGrade(bundle);
      setPartGrade(bundle);
      setGradeNotice(notice ?? null);
      const allMistakes = [
        ...bundle.p1.flatMap((r) => r.mistakes),
        ...bundle.p2.mistakes,
        ...bundle.p3.flatMap((r) => r.mistakes),
        ...bundle.p4Friend.mistakes,
        ...bundle.p4Manager.mistakes,
      ];
      onSubmitFullSet(
        currentSet.id,
        bundle.overallAccuracy,
        bundle.totalFormatErrors,
        bundle.partScores,
        allMistakes,
        drafts
      );
    } finally {
      setIsGrading(false);
    }
  };

  const handleClearSet = () => {
    const empty: SetDrafts = {
      p1: ["", "", "", "", ""],
      p2: "",
      p3: ["", "", ""],
      p4Friend: "",
      p4Manager: "",
    };
    updateDrafts(empty);
    setPartGrade({});
    setFullGrade(null);
    setGradeNotice(null);
  };

  const setProg = progress.sets[currentSet.id];
  const setStatus = getStatus(setProg);

  return (
    <div className="split-layout">
      {/* LEFT SIDEBAR: 47 SETS */}
      <aside className="card sidebar-card">
        <div className="sidebar-head">
          <div className="row-between">
            <strong style={{ fontSize: 15 }}>47 Bộ đề APTIS</strong>
            <span className="small soft">
              {
                sets.filter((s) => getStatus(progress.sets[s.id]) === "mastered")
                  .length
              }
              /{sets.length} đạt
            </span>
          </div>
          <input
            type="text"
            className="search-input"
            placeholder="Tìm số đề (#01) hoặc tên CLB..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="sidebar-list">
          {filteredSets.map((s) => {
            const sp = progress.sets[s.id];
            const st = getStatus(sp);
            return (
              <button
                key={s.id}
                type="button"
                className={`list-item ${s.id === currentSet.id ? "active" : ""}`}
                onClick={() => onSelectSet(s.id)}
              >
                <div className="list-item-top">
                  <span className="list-item-code">
                    {s.code} · {s.title.split("(")[0].trim()}
                  </span>
                  <span className={`status-pill status-${st}`}>
                    {st === "mastered"
                      ? `✓ ${sp.bestAccuracy}%`
                      : st === "practicing"
                      ? `${sp.bestAccuracy}%`
                      : "Chưa làm"}
                  </span>
                </div>
                <span className="list-item-title">Đề thi thử 4 phần · 50 phút</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* RIGHT EXAM SIMULATOR */}
      <section className="stack-md">
        {/* Top Exam Controls Bar */}
        <div className="exam-bar">
          <div>
            <div className="row-gap">
              <span className="brand-badge">ĐỀ {currentSet.code}</span>
              <strong style={{ fontSize: 17 }}>{currentSet.title}</strong>
              <span className={`status-pill status-${setStatus}`}>
                {setStatus === "mastered"
                  ? `Đã thuộc · ${setProg.bestAccuracy}%`
                  : setStatus === "practicing"
                  ? `Đang luyện · Cao nhất ${setProg.bestAccuracy}%`
                  : "Chưa làm"}
              </span>
            </div>
          </div>

          {/* 50-minute Timer */}
          <div className="row-gap">
            {timerVisible && (
              <div className={`timer-pill ${secondsLeft < 300 ? "timer-low" : ""}`}>
                <Clock size={16} />
                <span>{formatTimer(secondsLeft)}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: "3px 7px" }}
                  onClick={() => setTimerRunning((r) => !r)}
                  title={timerRunning ? "Tạm dừng đồng hồ" : "Bắt đầu đếm ngược 50 phút"}
                >
                  {timerRunning ? <Pause size={13} /> : <Play size={13} />}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: "3px 7px" }}
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(50 * 60);
                  }}
                  title="Đặt lại 50:00"
                >
                  <RotateCcw size={13} />
                </button>
              </div>
            )}

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setTimerVisible((v) => !v)}
            >
              {timerVisible ? <EyeOff size={14} /> : <Eye size={14} />}
              {timerVisible ? "Ẩn giờ" : "Hiện giờ"}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${showPromptVi ? "btn-primary" : ""}`}
              onClick={() => setShowPromptVi((v) => !v)}
              title="Chỉ dịch đề bài/thông báo sang tiếng Việt nếu đọc chưa hiểu (không lộ đáp án mẫu)"
            >
              <Languages size={14} />
              {showPromptVi ? "Ẩn dịch đề (Thi thật)" : "Dịch đề TV"}
            </button>
          </div>
        </div>

        {/* Full Test Summary Banner (when submitted) */}
        {fullGrade && (
          <div
            className="card card-pad stack-sm"
            style={{
              borderColor:
                fullGrade.overallAccuracy >= 95 && fullGrade.totalFormatErrors === 0
                  ? "var(--green-border)"
                  : "var(--primary-border)",
              background:
                fullGrade.overallAccuracy >= 95 && fullGrade.totalFormatErrors === 0
                  ? "var(--green-bg)"
                  : "var(--primary-soft)",
            }}
          >
            <div className="row-between">
              <strong style={{ fontSize: 17 }}>
                Kết quả nộp cả Đề {currentSet.code}: {fullGrade.overallAccuracy}% chính xác ·{" "}
                {fullGrade.totalFormatErrors === 0
                  ? "0 lỗi trình bày ✓"
                  : `${fullGrade.totalFormatErrors} lỗi trình bày cần sửa`}
              </strong>
              <span className="small muted">
                Bấm từng tab Part 1–4 bên dưới để xem chi tiết soi chính tả từng câu!
              </span>
            </div>
            <div className="row-gap small">
              <span className="chip">Part 1: {fullGrade.partScores.p1}%</span>
              <span className="chip">Part 2: {fullGrade.partScores.p2}%</span>
              <span className="chip">Part 3: {fullGrade.partScores.p3}%</span>
              <span className="chip">Part 4 (Bạn): {fullGrade.partScores.p4Friend}%</span>
              <span className="chip">Part 4 (Quản lý): {fullGrade.partScores.p4Manager}%</span>
            </div>
          </div>
        )}

        {/* Part Switcher Bar & Grading Mode */}
        <div className="stack-sm">
          <div className="row-between">
            <div className="part-tabs">
              <button
                type="button"
                className={`part-tab ${activePart === 1 ? "active" : ""}`}
                onClick={() => setActivePart(1)}
              >
                Part 1 (1–5 từ)
              </button>
              <button
                type="button"
                className={`part-tab ${activePart === 2 ? "active" : ""}`}
                onClick={() => setActivePart(2)}
              >
                Part 2 (20–30 từ)
              </button>
              <button
                type="button"
                className={`part-tab ${activePart === 3 ? "active" : ""}`}
                onClick={() => setActivePart(3)}
              >
                Part 3 (30–40 từ)
              </button>
              <button
                type="button"
                className={`part-tab ${activePart === 4 ? "active" : ""}`}
                onClick={() => setActivePart(4)}
              >
                Part 4 (2 Email)
              </button>
            </div>

            <GradingModeToggle
              mode={gradingMode}
              onChange={(m) => {
                setGradeNotice(null);
                onChangeGradingMode(m);
              }}
              disabled={isGrading}
            />
          </div>

          <div className="row-between">
            <span className="small muted">
              {gradingMode === "hybrid"
                ? "Chế độ AI chấm linh hoạt: khớp văn mẫu chấm tức thì (Tier 1), câu diễn đạt khác được gom chấm 1 lượt bằng Gemini."
                : "Chế độ Chấm gắt: chỉ công nhận 100% đúng từng từ với đáp án mẫu."}
            </span>
            <div className="row-gap">
              <button
                type="button"
                className="btn btn-sm"
                disabled={isGrading}
                onClick={handleClearSet}
              >
                <RotateCcw size={14} /> Xóa nháp đề này
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={isGrading}
                onClick={handleGradeCurrentPart}
              >
                {isGrading ? (
                  <>
                    <Loader2 size={14} className="spin" /> Đang chấm...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} /> Chấm riêng Part {activePart}
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={isGrading}
                onClick={handleSubmitFull}
              >
                {isGrading ? (
                  <>
                    <Loader2 size={14} className="spin" /> Đang chấm cả đề...
                  </>
                ) : (
                  <>
                    <Send size={14} /> Nộp & Chấm cả bộ đề
                  </>
                )}
              </button>
            </div>
          </div>

          {gradeNotice && (
            <div className="fallback-toast">
              <div className="row-gap">
                <AlertTriangle size={15} />
                <span>{gradeNotice}</span>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setGradeNotice(null)}
              >
                Đóng
              </button>
            </div>
          )}
        </div>

        {/* PART 1 TAB */}
        {activePart === 1 && (
          <div className="card card-pad stack-md">
            <div>
              <h3 className="sub-title">
                Part 1: Trả lời 5 tin nhắn ngắn (1–5 từ/câu · chỉ cần từ hoặc cụm từ ngắn gọn)
              </h3>
            </div>

            {currentSet.part1.map((item, idx) => {
              const val = drafts.p1[idx] || "";
              const res = partGrade.p1?.[idx];
              const qVi = showPromptVi ? lookupPromptVi(item.question) : null;
              return (
                <div key={idx} className="stack-sm">
                  <div className="row-between">
                    <strong>
                      {idx + 1}. {item.question}
                    </strong>
                    <div className="row-gap">
                      {res && <GradeStatusBadge status={res.status} />}
                      <WordCounterBadge
                        count={countWords(val)}
                        limit={LIMITS.p1}
                        compact
                      />
                    </div>
                  </div>
                  {qVi && (
                    <div className="prompt-vi" style={{ marginTop: 0 }}>
                      <strong>Dịch câu hỏi:</strong> {qVi}
                    </div>
                  )}
                  <input
                    type="text"
                    className="writing-input"
                    spellCheck={false}
                    placeholder="Type your answer here..."
                    value={val}
                    onChange={(e) => {
                      const nextP1 = [...drafts.p1];
                      nextP1[idx] = e.target.value;
                      updateDrafts({ ...drafts, p1: nextP1 });
                    }}
                  />
                  {res && (
                    <GradeReport
                      result={res}
                      targetPlain={item.answer}
                      vi={item.vi}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* PART 2 TAB */}
        {activePart === 2 && (
          <div className="card card-pad stack-md">
            <div className="row-between">
              <h3 className="sub-title">
                Part 2: Điền thông tin vào biểu mẫu (20–30 từ · câu hoàn chỉnh, rõ ý)
              </h3>
              <WordCounterBadge
                count={countWords(drafts.p2)}
                limit={LIMITS.p2}
              />
            </div>

            <div className="notice-box">
              <strong>Đề bài Part 2:</strong> {currentSet.part2.prompt}
              {showPromptVi && lookupPromptVi(currentSet.part2.prompt) && (
                <div className="prompt-vi">
                  <strong>Dịch đề:</strong> {lookupPromptVi(currentSet.part2.prompt)}
                </div>
              )}
            </div>

            <textarea
              className="writing-textarea"
              spellCheck={false}
              rows={5}
              placeholder="Type your answer here..."
              value={drafts.p2}
              onChange={(e) => updateDrafts({ ...drafts, p2: e.target.value })}
            />

            {partGrade.p2 && (
              <GradeReport
                result={partGrade.p2}
                targetMarkup={currentSet.part2.answerMarkup}
                targetPlain={currentSet.part2.answer}
                vi={currentSet.part2.vi}
                title="Kết quả Part 2"
              />
            )}
          </div>
        )}

        {/* PART 3 TAB */}
        {activePart === 3 && (
          <div className="stack-md">
            {currentSet.part3.map((item, idx) => {
              const val = drafts.p3[idx] || "";
              const res = partGrade.p3?.[idx];
              return (
                <div key={idx} className="card card-pad stack-md">
                  <div className="row-between">
                    <h3 className="sub-title">
                      Part 3 · Câu {idx + 1}: Trả lời trên mạng xã hội (30–40 từ)
                    </h3>
                    <WordCounterBadge
                      count={countWords(val)}
                      limit={LIMITS.p3}
                    />
                  </div>

                  <div className="notice-box">
                    {item.question}
                    {showPromptVi && lookupPromptVi(item.question) && (
                      <div className="prompt-vi">
                        <strong>Dịch câu hỏi:</strong> {lookupPromptVi(item.question)}
                      </div>
                    )}
                  </div>

                  <textarea
                    className="writing-textarea"
                    spellCheck={false}
                    rows={5}
                    placeholder="Type your answer here..."
                    value={val}
                    onChange={(e) => {
                      const nextP3 = [...drafts.p3];
                      nextP3[idx] = e.target.value;
                      updateDrafts({ ...drafts, p3: nextP3 });
                    }}
                  />

                  {res && (
                    <GradeReport
                      result={res}
                      targetMarkup={item.answerMarkup}
                      targetPlain={item.answer}
                      vi={item.vi}
                      title={`Kết quả Part 3 · Câu ${idx + 1}`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* PART 4 TAB */}
        {activePart === 4 && (
          <div className="stack-md">
            {currentSet.part4.notice && (
              <div className="card card-pad stack-sm">
                <div className="row-between">
                  <h3 className="sub-title">Thông báo của CLB (Club Notice)</h3>
                </div>
                <div className="notice-box">
                  {currentSet.part4.notice}
                  {showPromptVi && lookupPromptVi(currentSet.part4.notice) && (
                    <div className="prompt-vi">
                      <strong>Dịch thông báo:</strong>{" "}
                      {lookupPromptVi(currentSet.part4.notice)}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 4A: Friend Email */}
            <div className="card card-pad stack-md">
              <div className="row-between">
                <div>
                  <h3 className="sub-title">
                    Part 4A: Email thân mật gửi bạn bè (40–50 từ)
                  </h3>
                  <div className="small muted">{currentSet.part4.friendPrompt}</div>
                  {showPromptVi && lookupPromptVi(currentSet.part4.friendPrompt) && (
                    <div className="prompt-vi">
                      <strong>Dịch yêu cầu:</strong>{" "}
                      {lookupPromptVi(currentSet.part4.friendPrompt)}
                    </div>
                  )}
                </div>
                <WordCounterBadge
                  count={countWords(drafts.p4Friend)}
                  limit={LIMITS.p4f}
                />
              </div>

              <textarea
                className="writing-textarea"
                spellCheck={false}
                rows={7}
                placeholder="Type your answer here..."
                value={drafts.p4Friend}
                onChange={(e) =>
                  updateDrafts({ ...drafts, p4Friend: e.target.value })
                }
              />

              {partGrade.p4Friend && (
                <GradeReport
                  result={partGrade.p4Friend}
                  targetMarkup={currentSet.part4.friend.answerMarkup}
                  targetPlain={currentSet.part4.friend.answer}
                  vi={currentSet.part4.friend.vi}
                  title="Kết quả Part 4A (Email Bạn)"
                />
              )}
            </div>

            {/* 4B: Manager Email */}
            <div className="card card-pad stack-md">
              <div className="row-between">
                <div>
                  <h3 className="sub-title">
                    Part 4B: Email trang trọng gửi người lạ / ban quản lý (120–150 từ)
                  </h3>
                  <div className="small muted">{currentSet.part4.managerPrompt}</div>
                  {showPromptVi && lookupPromptVi(currentSet.part4.managerPrompt) && (
                    <div className="prompt-vi">
                      <strong>Dịch yêu cầu:</strong>{" "}
                      {lookupPromptVi(currentSet.part4.managerPrompt)}
                    </div>
                  )}
                </div>
                <WordCounterBadge
                  count={countWords(drafts.p4Manager)}
                  limit={LIMITS.p4m}
                />
              </div>

              <textarea
                className="writing-textarea"
                spellCheck={false}
                rows={12}
                placeholder="Type your answer here..."
                value={drafts.p4Manager}
                onChange={(e) =>
                  updateDrafts({ ...drafts, p4Manager: e.target.value })
                }
              />

              {partGrade.p4Manager && (
                <GradeReport
                  result={partGrade.p4Manager}
                  targetMarkup={currentSet.part4.manager.answerMarkup}
                  targetPlain={currentSet.part4.manager.answer}
                  vi={currentSet.part4.manager.vi}
                  title="Kết quả Part 4B (Email Quản lý)"
                />
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
