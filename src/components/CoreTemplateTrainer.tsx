import { useEffect, useMemo, useState } from "react";
import {
  Eye,
  Sparkles,
  Target,
  CheckCircle2,
  RotateCcw,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  CopyCheck,
  Loader2,
  AlertTriangle,
  Languages,
} from "lucide-react";
import type {
  AptisSet,
  CoreTemplate,
  GradeResult,
  GradingMode,
  SamplePromptInfo,
  SupportLevel,
  TaskKind,
  UserProgressStore,
} from "../types";
import { countWords, gradeHybridBatch } from "../utils/grader";
import { buildFillInHint, lookupPromptVi, parseBoldMarkup } from "../utils/hints";
import { getStatus } from "../utils/storage";
import { WordCounterBadge } from "./WordCounterBadge";
import { GradeReport } from "./GradeReport";
import { GradeStatusBadge, GradingModeToggle } from "./GradingModeToggle";

interface Props {
  templates: CoreTemplate[];
  sets: AptisSet[];
  progress: UserProgressStore;
  selectedId: string;
  gradingMode: GradingMode;
  onChangeGradingMode: (mode: GradingMode) => void;
  onSelectTemplate: (id: string) => void;
  onSaveAttempt: (
    templateId: string,
    accuracy: number,
    formatErrorCount: number,
    mistakes: GradeResult["mistakes"],
    lastDraft?: string,
    lastP1Drafts?: string[]
  ) => void;
  onJumpToSet: (setId: number) => void;
}

export interface TopicVariant {
  key: string;
  setId?: number;
  chipLabel: string;
  dropdownLabel: string;
  samplePrompt?: SamplePromptInfo;
  practiceMarkup?: string;
  practiceTarget: string;
  vi: string;
}

function formatClubTitle(raw: string): string {
  const cleaned = raw
    .replace(/\([^)]*\)/g, "")
    .replace(/[–-]\s*THÁNG\s*\d+/gi, "")
    .trim();
  return cleaned
    .toLowerCase()
    .replace(/(?:^|\s)\S/g, (ch) => ch.toUpperCase());
}

export function buildTopicVariants(
  tpl: CoreTemplate,
  sets: AptisSet[]
): TopicVariant[] {
  const defaultVariant: TopicVariant = {
    key: "default",
    chipLabel: "Mẫu gốc khung",
    dropdownLabel: `Mẫu chuẩn gốc (${tpl.code})`,
    samplePrompt: tpl.samplePrompt,
    practiceMarkup: tpl.practiceMarkup,
    practiceTarget: tpl.practiceTarget,
    vi: tpl.vi,
  };

  if (tpl.part === 1 || tpl.appliedSets.length === 0) {
    return [defaultVariant];
  }

  const setById = new Map(sets.map((s) => [s.id, s]));
  const variants: TopicVariant[] = [defaultVariant];
  const clues = tpl.samplePrompt?.clues || tpl.subtitle || "";

  for (const setId of tpl.appliedSets) {
    const s = setById.get(setId);
    if (!s) continue;
    const clubName = formatClubTitle(s.title);

    if (tpl.part === 2) {
      variants.push({
        key: `set:${s.id}`,
        setId: s.id,
        chipLabel: `${s.code} · ${clubName}`,
        dropdownLabel: `${s.code} · ${clubName} — "${s.part2.prompt.slice(0, 48)}${s.part2.prompt.length > 48 ? "..." : ""}"`,
        samplePrompt: {
          setRef: `${s.code} · ${s.title}`,
          promptEn: s.part2.prompt,
          promptVi: lookupPromptVi(s.part2.prompt) || "",
          clues,
        },
        practiceMarkup: s.part2.answerMarkup,
        practiceTarget: s.part2.answer,
        vi: s.part2.vi,
      });
    } else if (tpl.part === 3) {
      const codeNum = tpl.id.replace("P3-", "").replace("_", ".");
      const matching = s.part3
        .map((q, idx) => ({ q, idx }))
        .filter(({ q }) => (q.templateTag || "").includes(codeNum));
      const targets = matching.length > 0 ? matching : s.part3.map((q, idx) => ({ q, idx })).slice(0, 1);

      for (const { q, idx } of targets) {
        const suffix = targets.length > 1 ? ` (Câu ${idx + 1})` : "";
        variants.push({
          key: `set:${s.id}:q${idx}`,
          setId: s.id,
          chipLabel: `${s.code} · ${clubName}${suffix}`,
          dropdownLabel: `${s.code} · ${clubName}${suffix} — "${q.question.slice(0, 44)}${q.question.length > 44 ? "..." : ""}"`,
          samplePrompt: {
            setRef: `${s.code} · ${s.title} (Câu ${idx + 1})`,
            promptEn: q.question,
            promptVi: lookupPromptVi(q.question) || "",
            clues,
          },
          practiceMarkup: q.answerMarkup,
          practiceTarget: q.answer,
          vi: q.vi,
        });
      }
    } else if (tpl.part === "4-friend") {
      variants.push({
        key: `set:${s.id}`,
        setId: s.id,
        chipLabel: `${s.code} · ${clubName}`,
        dropdownLabel: `${s.code} · ${clubName} (${s.part4.scenarioTag || "Email Bạn"})`,
        samplePrompt: {
          setRef: `${s.code} · ${s.title}`,
          noticeEn: s.part4.notice,
          noticeVi: lookupPromptVi(s.part4.notice) || "",
          promptEn: s.part4.friendPrompt,
          promptVi: lookupPromptVi(s.part4.friendPrompt) || "",
          clues,
        },
        practiceMarkup: s.part4.friend.answerMarkup,
        practiceTarget: s.part4.friend.answer,
        vi: s.part4.friend.vi,
      });
    } else if (tpl.part === "4-manager") {
      variants.push({
        key: `set:${s.id}`,
        setId: s.id,
        chipLabel: `${s.code} · ${clubName}`,
        dropdownLabel: `${s.code} · ${clubName} (${s.part4.scenarioTag || "Email Quản lý"})`,
        samplePrompt: {
          setRef: `${s.code} · ${s.title}`,
          noticeEn: s.part4.notice,
          noticeVi: lookupPromptVi(s.part4.notice) || "",
          promptEn: s.part4.managerPrompt,
          promptVi: lookupPromptVi(s.part4.managerPrompt) || "",
          clues,
        },
        practiceMarkup: s.part4.manager.answerMarkup,
        practiceTarget: s.part4.manager.answer,
        vi: s.part4.manager.vi,
      });
    }
  }

  return variants;
}

const PART_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "Tất cả (26)" },
  { id: "1", label: "Part 1 (8 nhóm)" },
  { id: "2", label: "Part 2 (5)" },
  { id: "3", label: "Part 3 (5)" },
  { id: "4", label: "Part 4 (8)" },
];

function getTaskKind(part: CoreTemplate["part"]): TaskKind {
  if (part === 1) return "p1";
  if (part === 2) return "p2";
  if (part === 3) return "p3";
  return part === "4-friend" ? "p4-friend" : "p4-manager";
}

function statusLabel(status: "not_started" | "practicing" | "mastered") {
  if (status === "mastered") return "Đã thuộc";
  if (status === "practicing") return "Đang luyện";
  return "Chưa học";
}

export function CoreTemplateTrainer({
  templates,
  sets,
  progress,
  selectedId,
  gradingMode,
  onChangeGradingMode,
  onSelectTemplate,
  onSaveAttempt,
  onJumpToSet,
}: Props) {
  const [partFilter, setPartFilter] = useState("all");
  const [support, setSupport] = useState<SupportLevel>("shadow");
  const [showRef, setShowRef] = useState(false);
  const [showViInExam, setShowViInExam] = useState(true);
  const [showPromptVi, setShowPromptVi] = useState(true);
  const [selectedTopicKey, setSelectedTopicKey] = useState("default");
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});

  const current = useMemo(
    () => templates.find((t) => t.id === selectedId) || templates[0],
    [templates, selectedId]
  );

  const topicVariants = useMemo(
    () => buildTopicVariants(current, sets),
    [current, sets]
  );

  const activePractice = useMemo(
    () => topicVariants.find((v) => v.key === selectedTopicKey) || topicVariants[0],
    [topicVariants, selectedTopicKey]
  );

  // Typing states
  const [textInput, setTextInput] = useState("");
  const [p1Inputs, setP1Inputs] = useState<string[]>([]);
  const [singleResult, setSingleResult] = useState<GradeResult | null>(null);
  const [p1Results, setP1Results] = useState<GradeResult[] | null>(null);
  const [isGrading, setIsGrading] = useState(false);
  const [gradeNotice, setGradeNotice] = useState<string | null>(null);

  // Load saved draft when switching template
  useEffect(() => {
    const saved = progress.templates[current.id];
    setSingleResult(null);
    setP1Results(null);
    setGradeNotice(null);
    setSelectedTopicKey("default");
    if (current.part === 1 && current.p1Items) {
      const initial = current.p1Items.map(
        (_, i) => saved?.lastP1Drafts?.[i] ?? ""
      );
      setP1Inputs(initial);
      setTextInput("");
    } else {
      setTextInput(topicDrafts[`${current.id}::default`] ?? saved?.lastDraft ?? "");
      setP1Inputs([]);
    }
  }, [current.id]);

  const handleSelectTopic = (nextKey: string) => {
    if (nextKey === selectedTopicKey) return;
    setTopicDrafts((prev) => ({
      ...prev,
      [`${current.id}::${selectedTopicKey}`]: textInput,
    }));
    setSelectedTopicKey(nextKey);
    setSingleResult(null);
    setGradeNotice(null);
    setTextInput(topicDrafts[`${current.id}::${nextKey}`] ?? "");
  };

  const handleTextChange = (nextText: string) => {
    setTextInput(nextText);
    setTopicDrafts((prev) => ({
      ...prev,
      [`${current.id}::${activePractice.key}`]: nextText,
    }));
  };

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (partFilter === "all") return true;
      if (partFilter === "4") return t.part === "4-friend" || t.part === "4-manager";
      return String(t.part) === partFilter;
    });
  }, [templates, partFilter]);

  const currentIdx = templates.findIndex((t) => t.id === current.id);
  const nextTemplate =
    currentIdx >= 0 && currentIdx + 1 < templates.length
      ? templates[currentIdx + 1]
      : null;

  const currentProg = progress.templates[current.id];
  const currentStatus = getStatus(currentProg);

  const handleGradeSingle = async () => {
    if (isGrading) return;
    setIsGrading(true);
    setGradeNotice(null);
    try {
      const questionContext =
        activePractice.samplePrompt?.promptEn ||
        `${current.title} (${activePractice.vi})`;
      const batch = await gradeHybridBatch(
        [
          {
            id: `${current.id}:${activePractice.key}`,
            taskType: getTaskKind(current.part),
            question: questionContext,
            expected: activePractice.practiceTarget,
            userAnswer: textInput,
          },
        ],
        gradingMode
      );
      const res = batch.results[`${current.id}:${activePractice.key}`];
      if (!res) return;
      setSingleResult(res);
      setGradeNotice(batch.notice ?? null);
      onSaveAttempt(
        current.id,
        res.accuracy,
        res.formatErrorCount,
        res.mistakes,
        activePractice.key === "default" ? textInput : undefined,
        undefined
      );
    } finally {
      setIsGrading(false);
    }
  };

  const handleGradeP1Group = async () => {
    if (!current.p1Items || isGrading) return;
    setIsGrading(true);
    setGradeNotice(null);
    try {
      const batch = await gradeHybridBatch(
        current.p1Items.map((item, idx) => ({
          id: `p1_${idx}`,
          taskType: "p1",
          question: item.question,
          expected: item.answer,
          userAnswer: p1Inputs[idx] || "",
        })),
        gradingMode
      );
      const results = current.p1Items.map((_, idx) => batch.results[`p1_${idx}`]);
      setP1Results(results);
      setGradeNotice(batch.notice ?? null);

      const avgAcc =
        Math.round(
          (results.reduce((s, r) => s + r.accuracy, 0) / results.length) * 10
        ) / 10;
      const totalFormatErrors = results.reduce(
        (s, r) => s + r.formatErrorCount,
        0
      );
      const allMistakes = results.flatMap((r) => r.mistakes);

      onSaveAttempt(
        current.id,
        avgAcc,
        totalFormatErrors,
        allMistakes,
        undefined,
        p1Inputs
      );
    } finally {
      setIsGrading(false);
    }
  };

  const handleReset = () => {
    setSingleResult(null);
    setP1Results(null);
    setGradeNotice(null);
    if (current.part === 1 && current.p1Items) {
      setP1Inputs(current.p1Items.map(() => ""));
    } else {
      handleTextChange("");
    }
  };

  const fillInText = useMemo(
    () => buildFillInHint(activePractice.practiceTarget),
    [activePractice.practiceTarget]
  );

  const p1GroupAvg = useMemo(() => {
    if (!p1Results || p1Results.length === 0) return null;
    const avg =
      Math.round(
        (p1Results.reduce((s, r) => s + r.accuracy, 0) / p1Results.length) * 10
      ) / 10;
    const errCount = p1Results.reduce((s, r) => s + r.formatErrorCount, 0);
    const passedCount = p1Results.filter((r) => r.passed).length;
    return { avg, errCount, passedCount, total: p1Results.length };
  }, [p1Results]);

  return (
    <div className="split-layout">
      {/* LEFT SIDEBAR: 26 CORE TEMPLATES */}
      <aside className="card sidebar-card">
        <div className="sidebar-head">
          <div className="row-between">
            <strong style={{ fontSize: 15 }}>Khung văn cốt lõi</strong>
            <span className="small soft">
              {
                templates.filter(
                  (t) => getStatus(progress.templates[t.id]) === "mastered"
                ).length
              }
              /{templates.length} đã thuộc
            </span>
          </div>
          <div className="chip-row">
            {PART_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip ${partFilter === f.id ? "active" : ""}`}
                onClick={() => setPartFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sidebar-list">
          {filteredTemplates.map((tpl) => {
            const p = progress.templates[tpl.id];
            const st = getStatus(p);
            return (
              <button
                key={tpl.id}
                type="button"
                className={`list-item ${tpl.id === current.id ? "active" : ""}`}
                onClick={() => onSelectTemplate(tpl.id)}
              >
                <div className="list-item-top">
                  <span className="list-item-code">{tpl.code}</span>
                  <span className={`status-pill status-${st}`}>
                    {st === "mastered"
                      ? `✓ ${p.bestAccuracy}%`
                      : st === "practicing"
                      ? `${p.bestAccuracy}%`
                      : "Chưa học"}
                  </span>
                </div>
                <span className="list-item-title">{tpl.title}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* RIGHT MAIN WORKSPACE */}
      <section className="stack-md">
        {/* Header card */}
        <div className="card card-pad stack-md">
          <div className="row-between">
            <div>
              <div className="row-gap" style={{ marginBottom: 4 }}>
                <span className="brand-badge">{current.code}</span>
                <span className={`status-pill status-${currentStatus}`}>
                  {statusLabel(currentStatus)}
                  {currentProg ? ` · Cao nhất ${currentProg.bestAccuracy}%` : ""}
                </span>
              </div>
              <h2 className="section-title">{current.title}</h2>
              {current.subtitle && (
                <div className="small muted" style={{ marginTop: 3 }}>
                  {current.subtitle}
                </div>
              )}
            </div>

            {nextTemplate && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onSelectTemplate(nextTemplate.id)}
              >
                Khung tiếp ({nextTemplate.code}) <ArrowRight size={15} />
              </button>
            )}
          </div>

          {/* 3 Support Level Switcher + Grading Mode */}
          <div className="stack-sm">
            <div className="row-between">
              <span className="small muted" style={{ fontWeight: 700 }}>
                Chọn mức hỗ trợ khi gõ:
              </span>
              <GradingModeToggle
                mode={gradingMode}
                onChange={(m) => {
                  setGradeNotice(null);
                  onChangeGradingMode(m);
                }}
                disabled={isGrading}
              />
            </div>
            <div className="support-bar">
              <button
                type="button"
                className={`support-btn ${support === "shadow" ? "active" : ""}`}
                onClick={() => setSupport("shadow")}
              >
                <span className="support-btn-title">
                  <Eye size={15} /> 1. Văn mẫu mờ (Shadowing)
                </span>
                <span className="support-btn-desc">
                  Hiện rõ văn mẫu + tô màu từ khóa để gõ theo cho quen tay
                </span>
              </button>

              <button
                type="button"
                className={`support-btn ${support === "fill" ? "active" : ""}`}
                onClick={() => setSupport("fill")}
              >
                <span className="support-btn-title">
                  <Sparkles size={15} /> 2. Ẩn một phần (Fill-in)
                </span>
                <span className="support-btn-desc">
                  Chỉ hiện đầu câu, từ nối, chữ cái đầu & nghĩa tiếng Việt
                </span>
              </button>

              <button
                type="button"
                className={`support-btn ${support === "exam" ? "active" : ""}`}
                onClick={() => setSupport("exam")}
              >
                <span className="support-btn-title">
                  <Target size={15} /> 3. Ẩn hoàn toàn (Thi thật)
                </span>
                <span className="support-btn-desc">
                  Tự gõ 100% từ trí nhớ để kiểm tra độ thuộc lòng
                </span>
              </button>
            </div>
          </div>

          {/* Inline Topic / Club Switcher inside CoreTemplateTrainer */}
          {current.part !== 1 && topicVariants.length > 1 && (
            <div className="topic-picker-box">
              <div className="row-between">
                <span className="small" style={{ fontWeight: 700 }}>
                  Chọn chủ đề / CLB để thử trực tiếp trên khung {current.code} ({current.appliedSets.length} đề):
                </span>
                <div className="row-gap">
                  <select
                    className="topic-select"
                    aria-label="Chọn chủ đề luyện theo khung"
                    value={activePractice.key}
                    onChange={(e) => handleSelectTopic(e.target.value)}
                  >
                    {topicVariants.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.dropdownLabel}
                      </option>
                    ))}
                  </select>
                  {activePractice.setId !== undefined && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      title={`Chuyển sang làm cả Đề #${String(activePractice.setId).padStart(2, "0")} ở tab Thi thử 47 Đề`}
                      onClick={() => onJumpToSet(activePractice.setId!)}
                    >
                      Mở Đề #{String(activePractice.setId).padStart(2, "0")} thi thử{" "}
                      <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="topic-pills-wrap">
                {topicVariants.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    className={`topic-chip ${activePractice.key === v.key ? "active" : ""}`}
                    onClick={() => handleSelectTopic(v.key)}
                  >
                    {v.chipLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Collapsible Skeleton & Keyword Table (Part 2, 3, 4) */}
          {current.part !== 1 && (
            <div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowRef((v) => !v)}
              >
                <BookOpen size={15} />
                {showRef
                  ? "Ẩn khung công thức & bảng từ khóa thay thế"
                  : "Xem khung công thức [từ khóa] & bảng thay từ nhanh"}
                {showRef ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showRef && (
                <div className="stack-sm" style={{ marginTop: 12 }}>
                  <div className="hint-box" style={{ background: "var(--bg)" }}>
                    {parseBoldMarkup(current.skeleton).map((seg, i) =>
                      seg.isKeyword ? (
                        <span key={i} className="keyword-hl">
                          {seg.text}
                        </span>
                      ) : (
                        <span key={i}>{seg.text}</span>
                      )
                    )}
                  </div>

                  {current.keywordTable.length > 1 && (
                    <div style={{ overflowX: "auto" }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            {current.keywordTable[0].map((h, i) => (
                              <th key={i}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {current.keywordTable.slice(1).map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* PRACTICE AREA: PART 1 GROUP MODE vs PART 2/3/4 ESSAY MODE */}
        {current.part === 1 && current.p1Items ? (
          <div className="card card-pad stack-md">
            <div className="row-between">
              <div className="small muted">
                <strong>Hướng dẫn:</strong> Gõ đúng từng đáp án chốt (viết hoa chữ cái đầu, có dấu chấm{" "}
                <code>.</code> cuối câu).
              </div>
              <div className="row-gap">
                <button type="button" className="btn btn-sm" onClick={handleReset}>
                  <RotateCcw size={14} /> Xóa hết làm lại
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={isGrading}
                  onClick={handleGradeP1Group}
                >
                  {isGrading ? (
                    <>
                      <Loader2 size={15} className="spin" /> Đang chấm...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} /> Kiểm tra cả nhóm ({current.p1Items.length} câu)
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

            {p1GroupAvg && (
              <div
                className="vi-box"
                style={{
                  borderLeftColor:
                    p1GroupAvg.passedCount === p1GroupAvg.total &&
                    p1GroupAvg.errCount === 0
                      ? "var(--green)"
                      : "var(--amber)",
                  background:
                    p1GroupAvg.passedCount === p1GroupAvg.total &&
                    p1GroupAvg.errCount === 0
                      ? "var(--green-bg)"
                      : "var(--amber-bg)",
                }}
              >
                <strong>
                  Kết quả nhóm: Đạt {p1GroupAvg.passedCount}/{p1GroupAvg.total} câu ·{" "}
                  {p1GroupAvg.avg}% ·{" "}
                  {p1GroupAvg.passedCount === p1GroupAvg.total &&
                  p1GroupAvg.errCount === 0
                    ? "ĐÃ THUỘC NHÓM NÀY! 🎉"
                    : p1GroupAvg.errCount > 0
                    ? `${p1GroupAvg.errCount} lỗi trình bày/cần rà soát`
                    : "Còn câu cần chỉnh thêm"}
                </strong>
              </div>
            )}

            <div className="stack-md">
              {current.p1Items.map((item, idx) => {
                const val = p1Inputs[idx] || "";
                const wc = countWords(val);
                const res = p1Results?.[idx];
                return (
                  <div
                    key={item.stt}
                    className="stack-sm"
                    style={{
                      paddingBottom: 14,
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    <div className="row-between">
                      <div>
                        <strong>
                          Câu {idx + 1}. {item.question}
                        </strong>
                        <span className="small muted" style={{ marginLeft: 8 }}>
                          ({item.vi})
                        </span>
                      </div>
                      <div className="row-gap">
                        {res && <GradeStatusBadge status={res.status} />}
                        <WordCounterBadge
                          count={wc}
                          limit={current.wordLimit}
                          compact
                        />
                      </div>
                    </div>

                    {support === "shadow" && (
                      <div className="small shadow-text" style={{ fontSize: 15 }}>
                        Mẫu gõ theo: <strong>{item.answer}</strong>
                      </div>
                    )}
                    {support === "fill" && (
                      <div className="small fill-text">
                        Gợi ý: {buildFillInHint(item.answer)}
                      </div>
                    )}

                    <input
                      type="text"
                      className="writing-input"
                      spellCheck={false}
                      autoComplete="off"
                      placeholder={
                        support === "shadow"
                          ? item.answer
                          : "Gõ câu đủ Chủ – Vị (viết hoa chữ đầu, kết thúc dấu chấm)..."
                      }
                      value={val}
                      onChange={(e) => {
                        const next = [...p1Inputs];
                        next[idx] = e.target.value;
                        setP1Inputs(next);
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

            <div className="row-between">
              <button type="button" className="btn" onClick={handleReset}>
                <RotateCcw size={15} /> Xóa làm lại
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isGrading}
                onClick={handleGradeP1Group}
              >
                {isGrading ? (
                  <>
                    <Loader2 size={16} className="spin" /> Đang chấm...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} /> Kiểm tra cả nhóm
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* PART 2, 3, 4 PRACTICE CARD */
          <div className="card card-pad stack-md">
            {/* Authentic Sample English Prompt + Vietnamese Reading Aid */}
            {activePractice.samplePrompt && (
              <div className="prompt-sample-card">
                <div className="row-between">
                  <div className="row-gap">
                    <strong style={{ fontSize: 14, color: "var(--primary)" }}>
                      Câu hỏi / Đề bài tiếng Anh ({activePractice.chipLabel})
                    </strong>
                    <span className="chip">{activePractice.samplePrompt.setRef}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowPromptVi((v) => !v)}
                  >
                    <Languages size={14} />
                    {showPromptVi ? "Ẩn dịch đề (tự đọc)" : "Hiện dịch đề tiếng Việt"}
                  </button>
                </div>

                {activePractice.samplePrompt.noticeEn && (
                  <div className="prompt-notice-en">
                    <div className="small muted" style={{ fontWeight: 700, marginBottom: 3 }}>
                      Thông báo CLB (Club Notice):
                    </div>
                    <div>{activePractice.samplePrompt.noticeEn}</div>
                    {showPromptVi && activePractice.samplePrompt.noticeVi && (
                      <div className="prompt-vi">
                        <strong>Dịch thông báo:</strong> {activePractice.samplePrompt.noticeVi}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="prompt-en-text">{activePractice.samplePrompt.promptEn}</div>
                  {showPromptVi && activePractice.samplePrompt.promptVi && (
                    <div className="prompt-vi">
                      <strong>Dịch đề:</strong> {activePractice.samplePrompt.promptVi}
                    </div>
                  )}
                </div>

                <div className="clue-bar">
                  <strong>Từ khóa nhận diện nhanh khi đi thi:</strong>{" "}
                  <span>{activePractice.samplePrompt.clues}</span>
                </div>
              </div>
            )}

            {/* Vietnamese Meaning Box */}
            {support !== "exam" || showViInExam ? (
              <div className="vi-box">
                <div className="row-between">
                  <div>
                    <strong>Nghĩa tiếng Việt để nhớ ý:</strong> {activePractice.vi}
                  </div>
                  {support === "exam" && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setShowViInExam(false)}
                    >
                      Ẩn luôn tiếng Việt
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowViInExam(true)}
                >
                  Hiện gợi ý tiếng Việt
                </button>
              </div>
            )}

            {/* Support Hint Display */}
            {support === "shadow" && (
              <div className="stack-sm">
                <div className="row-between small muted">
                  <span>
                    <strong>Văn mẫu để gõ theo</strong> (chữ thường = 80% khung cố định học thuộc;{" "}
                    <span className="keyword-hl">chữ xanh</span> = 20% từ khóa thay theo đề{" "}
                    <strong>{activePractice.chipLabel}</strong>):
                  </span>
                </div>
                <div className="hint-box shadow-text">
                  {activePractice.practiceMarkup
                    ? parseBoldMarkup(activePractice.practiceMarkup).map((seg, i) =>
                        seg.isKeyword ? (
                          <span key={i} className="keyword-hl">
                            {seg.text}
                          </span>
                        ) : (
                          <span key={i}>{seg.text}</span>
                        )
                      )
                    : activePractice.practiceTarget}
                </div>
              </div>
            )}

            {support === "fill" && (
              <div className="stack-sm">
                <div className="small muted">
                  <strong>Khung ẩn một phần (Fill-in):</strong> tự nhớ lại các từ bị che dấu gạch dưới:
                </div>
                <div className="hint-box fill-text">{fillInText}</div>
              </div>
            )}

            {support === "exam" && (
              <div className="small soft">
                🎯 Chế độ Thi thật: Đã ẩn toàn bộ văn mẫu tiếng Anh. Hãy tự gõ lại từ trí nhớ!
              </div>
            )}

            {/* Live Word Counter + Typing Box */}
            <div className="stack-sm">
              <div className="row-between">
                <label htmlFor="tpl-editor" style={{ fontWeight: 700, fontSize: 14.5 }}>
                  Ô luyện gõ của bạn (đã tắt tự sửa lỗi trình duyệt để rèn chính tả thật):
                </label>
                <WordCounterBadge
                  count={countWords(textInput)}
                  limit={current.wordLimit}
                />
              </div>

              <textarea
                id="tpl-editor"
                className="writing-textarea"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                rows={
                  current.part === "4-manager"
                    ? 11
                    : current.part === "4-friend"
                    ? 7
                    : 5
                }
                placeholder={
                  support === "exam"
                    ? "Type your answer here..."
                    : current.part === "4-manager"
                    ? "Dear Sir/Madam,\n\nI hope this email reaches you in the best health. My name is Nguyen The Phat...\n\nYours sincerely,\nNguyen The Phat."
                    : current.part === "4-friend"
                    ? "Hi Nam,\n\nHow are you? I hope you're well...\n\nLove,\nPhat."
                    : "Bắt đầu gõ câu tiếng Anh của bạn vào đây..."
                }
                value={textInput}
                onChange={(e) => handleTextChange(e.target.value)}
              />
            </div>

            <div className="row-between">
              <div className="row-gap">
                <button type="button" className="btn" onClick={handleReset}>
                  <RotateCcw size={15} /> Xóa làm lại
                </button>
                <button
                  type="button"
                  className="btn"
                  title="Điền mẫu chuẩn vào ô để xem thử cách bộ chấm hoạt động"
                  onClick={() => handleTextChange(activePractice.practiceTarget)}
                >
                  <CopyCheck size={15} /> Điền mẫu để test
                </button>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={isGrading}
                onClick={handleGradeSingle}
              >
                {isGrading ? (
                  <>
                    <Loader2 size={16} className="spin" /> Đang chấm...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} /> Kiểm tra & Chấm bài
                  </>
                )}
              </button>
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
        )}

        {/* Grade Result for Part 2/3/4 */}
        {singleResult && (
          <GradeReport
            result={singleResult}
            targetMarkup={activePractice.practiceMarkup}
            targetPlain={activePractice.practiceTarget}
            vi={activePractice.vi}
            title={`Kết quả chấm: ${current.code} · ${activePractice.chipLabel}`}
          />
        )}
      </section>
    </div>
  );
}
