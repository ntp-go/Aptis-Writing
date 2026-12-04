import { useMemo, useState } from "react";
import {
  Zap,
  Copy,
  Check,
  Languages,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  ArrowRight,
  Wand2,
} from "lucide-react";
import type { AptisSet, GradeResult, TaskKind, WordLimit } from "../types";
import { countWords, gradeHybridBatch } from "../utils/grader";
import { lookupPromptVi, parseBoldMarkup } from "../utils/hints";
import { WordCounterBadge } from "./WordCounterBadge";
import { GradeReport } from "./GradeReport";

interface Props {
  sets: AptisSet[];
  onJumpToSet: (setId: number) => void;
}

type CrashSection = "overview" | "p1" | "p2" | "p3" | "p4";
type SandboxSlot = "p2" | "p3-0" | "p3-1" | "p3-2" | "p4-friend" | "p4-manager";

const LIMITS: Record<TaskKind, WordLimit> = {
  p1: { min: 2, max: 10, safeMin: 3, safeMax: 7 },
  p2: { min: 20, max: 30, safeMin: 24, safeMax: 30 },
  p3: { min: 30, max: 40, safeMin: 34, safeMax: 40 },
  "p4-friend": { min: 45, max: 60, safeMin: 50, safeMax: 58 },
  "p4-manager": { min: 120, max: 150, safeMin: 135, safeMax: 150 },
};

const UNIVERSAL_FRAMES = {
  p2PresentReason:
    "I want to join the **[tên CLB trên đề]** because I want to learn more about **[1 từ chủ đề]**. Also, I enjoy **sharing ideas** with people who **share this hobby**.",
  p2PresentHabit:
    "I usually **[động từ + ở đâu trên đề]** **every weekend** because I am keen on **it**. I enjoy it since it helps me **learn new things** and **reduce study stress**.",
  p2PresentDescribe:
    "I am interested in **[tên đồ/nơi trên đề]** because it is **helpful** and **relaxing**. I often **spend time on it**, which helps me **feel happy daily**.",
  p2Past:
    "Last weekend, I **[V-ed hoạt động trên đề]** because I wanted to **relax after school**. It was **interesting**, and it helped me **feel really happy**.",
  p3Advice:
    "If I were you, I would **[1 gợi ý ngắn]** because it is **simple** and **very helpful**. Also, it is a good idea to **practice every day** so that you can **improve fast**.",
  p3Opinion:
    "I **[totally agree / do not agree]** with this idea because it **[brings benefits / causes trouble]** and **[saves time / hurts health]**. Also, people **feel better** when **they act wisely**, so I believe **this matters**.",
  p3Compare:
    "I prefer **[phương án A]** to **[phương án B]** because **[phương án A]** is **better** and **very useful**. Although **[phương án B]** has some good points, I still enjoy **[phương án A]** much more since **it saves time**.",
  p3Past:
    "I still remember when **[chuyện quá khứ trên đề]** **last year** while I was **with Nam**. **It was unforgettable**, so I felt **really happy** and **kept great memories**.",
  p3General:
    "I **[trả lời thẳng đúng thì đề]** because it is **helpful** and **exciting**. Also, I enjoy **learning new skills**, which helps me **feel happy every day**.",
  p4Friend: `Hi Nam,\n\nHow are you? I hope you're well. Have you read the email from the **[tên CLB]** about **[chủ đề 4-6 chữ lấy từ thông báo]**? I **[felt excited / felt blue]** because **[lý do ngắn]**. I think the club should **[đề xuất 1 ngắn]**. How about you? Drop me a line.\n\nLove,\nPhat.`,
  p4Manager: `Dear Sir/Madam,\n\nI hope this email reaches you in the best health. My name is Nguyen The Phat, and I have been a member of the **[tên CLB]** for 6 months. I am writing this email to express my feelings and suggestions about **[chủ đề 4-6 chữ lấy từ thông báo]**.\n\nAccording to the last email, **[tóm tắt 1 câu thông báo]**. I felt **[over the moon / down in the dumps]** because **[lý do cảm xúc dùng chung]**.\n\nFirst of all, it would be better if the club could **[đề xuất 1 dùng chung]** because **[lý do 1 dùng chung]**. Secondly, I strongly believe that we should **[đề xuất 2 dùng chung]**, and it would be great if you could **[bổ sung dùng chung]**.\n\nI am looking forward to hearing from you if my recommendations are accepted.\n\nYours sincerely,\nNguyen The Phat.`,
};

function renderMarkup(text: string) {
  return parseBoldMarkup(text).map((seg, i) =>
    seg.isKeyword ? (
      <span key={i} className="keyword-hl">
        {seg.text}
      </span>
    ) : (
      <span key={i}>{seg.text}</span>
    )
  );
}

function detectCrashFrame(set: AptisSet, slot: SandboxSlot): {
  tagLabel: string;
  frameMarkup: string;
} {
  if (slot === "p2") {
    const tag = set.part2.templateTag || "";
    if (tag.includes("2C")) {
      return { tagLabel: "Mẫu 2.2 · Quá khứ (2C)", frameMarkup: UNIVERSAL_FRAMES.p2Past };
    }
    if (tag.includes("2A")) {
      return { tagLabel: "Mẫu 2.1A · Lý do CLB (2A)", frameMarkup: UNIVERSAL_FRAMES.p2PresentReason };
    }
    if (tag.includes("2D")) {
      return { tagLabel: "Mẫu 2.1C · Mô tả (2D)", frameMarkup: UNIVERSAL_FRAMES.p2PresentDescribe };
    }
    return { tagLabel: "Mẫu 2.1B · Thói quen / Lịch (2B)", frameMarkup: UNIVERSAL_FRAMES.p2PresentHabit };
  }
  if (slot.startsWith("p3-")) {
    const idx = Number(slot.split("-")[1]) || 0;
    const tag = set.part3[idx]?.templateTag || "";
    if (tag.includes("3.1")) return { tagLabel: "Mẫu 3A · Lời khuyên (3.1)", frameMarkup: UNIVERSAL_FRAMES.p3Advice };
    if (tag.includes("3.2")) return { tagLabel: "Mẫu 3B · Quan điểm (3.2)", frameMarkup: UNIVERSAL_FRAMES.p3Opinion };
    if (tag.includes("3.3")) return { tagLabel: "Mẫu 3B · So sánh A/B (3.3)", frameMarkup: UNIVERSAL_FRAMES.p3Compare };
    if (tag.includes("3.4")) return { tagLabel: "Mẫu 3C · Kể quá khứ (3.4)", frameMarkup: UNIVERSAL_FRAMES.p3Past };
    return { tagLabel: "Mẫu 3C · Trả lời thẳng (3.5)", frameMarkup: UNIVERSAL_FRAMES.p3General };
  }
  if (slot === "p4-friend") {
    return { tagLabel: `Thư Bạn Vạn năng (${set.part4.scenarioTag || "Part 4A"})`, frameMarkup: UNIVERSAL_FRAMES.p4Friend };
  }
  return { tagLabel: `Thư Quản lý Vạn năng (${set.part4.scenarioTag || "Part 4B"})`, frameMarkup: UNIVERSAL_FRAMES.p4Manager };
}

export function CrashCourseView({ sets, onJumpToSet }: Props) {
  const [section, setSection] = useState<CrashSection>("overview");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive Sandbox state (test universal modifiers against any of the 47 sets!)
  const [selectedSetId, setSelectedSetId] = useState<number>(sets[0]?.id || 1);
  const [slot, setSlot] = useState<SandboxSlot>("p2");
  const [showPromptVi, setShowPromptVi] = useState(true);
  const [typed, setTyped] = useState("");
  const [isGrading, setIsGrading] = useState(false);
  const [gradeRes, setGradeRes] = useState<GradeResult | null>(null);
  const [gradeNotice, setGradeNotice] = useState<string | null>(null);

  const currentSet = useMemo(
    () => sets.find((s) => s.id === selectedSetId) || sets[0],
    [sets, selectedSetId]
  );

  const sandboxMeta = useMemo(() => {
    const { tagLabel, frameMarkup } = detectCrashFrame(currentSet, slot);
    if (slot === "p2") {
      return {
        kind: "p2" as TaskKind,
        tagLabel,
        frameMarkup,
        noticeEn: "",
        promptEn: currentSet.part2.prompt,
        expected: currentSet.part2.answer,
      };
    }
    if (slot.startsWith("p3-")) {
      const idx = Number(slot.split("-")[1]) || 0;
      const q = currentSet.part3[idx] || currentSet.part3[0];
      return {
        kind: "p3" as TaskKind,
        tagLabel,
        frameMarkup,
        noticeEn: "",
        promptEn: q.question,
        expected: q.answer,
      };
    }
    if (slot === "p4-friend") {
      return {
        kind: "p4-friend" as TaskKind,
        tagLabel,
        frameMarkup,
        noticeEn: currentSet.part4.notice,
        promptEn: currentSet.part4.friendPrompt,
        expected: currentSet.part4.friend.answer,
      };
    }
    return {
      kind: "p4-manager" as TaskKind,
      tagLabel,
      frameMarkup,
      noticeEn: currentSet.part4.notice,
      promptEn: currentSet.part4.managerPrompt,
      expected: currentSet.part4.manager.answer,
    };
  }, [currentSet, slot]);

  const handleCopy = async (id: string, text: string) => {
    const plain = text.replace(/\*\*/g, "");
    try {
      await navigator.clipboard.writeText(plain);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleGradeCrash = async () => {
    if (isGrading) return;
    setIsGrading(true);
    setGradeNotice(null);
    try {
      const fullQuestion = sandboxMeta.noticeEn
        ? `Notice: ${sandboxMeta.noticeEn}\nTask: ${sandboxMeta.promptEn}`
        : sandboxMeta.promptEn;
      const batch = await gradeHybridBatch(
        [
          {
            id: `crash_${currentSet.id}_${slot}`,
            taskType: sandboxMeta.kind,
            question: fullQuestion,
            expected: sandboxMeta.expected,
            userAnswer: typed,
          },
        ],
        "hybrid"
      );
      const res = batch.results[`crash_${currentSet.id}_${slot}`];
      if (res) {
        setGradeRes(res);
        setGradeNotice(batch.notice ?? null);
      }
    } finally {
      setIsGrading(false);
    }
  };

  const handleFillUniversalSkeleton = () => {
    setTyped(sandboxMeta.frameMarkup.replace(/\*\*/g, ""));
    setGradeRes(null);
  };

  const handleSectionSelect = (next: CrashSection) => {
    setSection(next);
    if (next === "p2") setSlot("p2");
    else if (next === "p3") setSlot("p3-0");
    else if (next === "p4") setSlot("p4-manager");
  };

  return (
    <div className="stack-lg">
      {/* Header Banner */}
      <div className="crash-banner">
        <div className="row-between">
          <div>
            <div className="row-gap" style={{ marginBottom: 4 }}>
              <span className="grade-badge grade-badge-accepted">
                <Zap size={13} /> Chế độ Sinh tồn 10 Ngày
              </span>
              <span className="chip">Không cần học 47 đề riêng lẻ</span>
              <span className="chip">Dùng chung 4 bộ bổ nghĩa + Chấm AI Linh hoạt</span>
            </div>
            <h2 className="section-title">
              Bộ Khung Rút Gọn & Bổ Nghĩa Vạn Năng (Phủ trọn đề thi APTIS B1)
            </h2>
            <p className="small muted" style={{ margin: "4px 0 0" }}>
              Khi thời gian gấp không học kịp 26 khung và ~200 cụm từ riêng cho 47 đề, bạn chỉ cần thuộc <strong>phần khung chữ thường</strong> + <strong>4 bộ bổ nghĩa dùng chung</strong> bên dưới, nhặt 1–3 từ khóa ngay trên đề ghép vào và luyện chấm bằng AI.
            </p>
          </div>
        </div>

        {/* Sub-navigation pills */}
        <div className="part-tabs" style={{ marginTop: 6 }}>
          <button
            type="button"
            className={`part-tab ${section === "overview" ? "active" : ""}`}
            onClick={() => handleSectionSelect("overview")}
          >
            Lộ trình & Bổ nghĩa Vạn năng
          </button>
          <button
            type="button"
            className={`part-tab ${section === "p1" ? "active" : ""}`}
            onClick={() => handleSectionSelect("p1")}
          >
            Part 1 (10 thông tin)
          </button>
          <button
            type="button"
            className={`part-tab ${section === "p2" ? "active" : ""}`}
            onClick={() => handleSectionSelect("p2")}
          >
            Part 2 (Chỉ 2 khung)
          </button>
          <button
            type="button"
            className={`part-tab ${section === "p3" ? "active" : ""}`}
            onClick={() => handleSectionSelect("p3")}
          >
            Part 3 (Chỉ 3 khung)
          </button>
          <button
            type="button"
            className={`part-tab ${section === "p4" ? "active" : ""}`}
            onClick={() => handleSectionSelect("p4")}
          >
            Part 4 (1 cặp thư vạn năng)
          </button>
        </div>
      </div>

      {/* SECTION CONTENT */}
      {section === "overview" && (
        <div className="stack-md">
          <div className="card card-pad stack-md">
            <h3 className="sub-title">1. Lịch ôn cấp tốc 10 ngày (~30 phút/ngày cho Writing)</h3>
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Giai đoạn</th>
                    <th>Mục tiêu duy nhất cần thuộc</th>
                    <th>Cách luyện tối ưu thời gian</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Ngày 1–2</strong></td>
                    <td>10 thông tin Part 1 + <strong>1 cặp thư Part 4</strong> (chiếm nhiều điểm nhất)</td>
                    <td>Gõ thuộc khung cố định thư Bạn & thư Quản lý ở tab Part 4 ngay bên trên.</td>
                  </tr>
                  <tr>
                    <td><strong>Ngày 3–4</strong></td>
                    <td><strong>2 mẫu Part 2</strong> + bộ bổ nghĩa dùng chung</td>
                    <td>Luyện lắp trực tiếp trên 4–5 đề khác nhau ở khung Gõ thử phía dưới.</td>
                  </tr>
                  <tr>
                    <td><strong>Ngày 5–6</strong></td>
                    <td><strong>3 mẫu Part 3</strong> + 3 cặp lý do đa năng</td>
                    <td>Tập chọn đúng mẫu: Khuyên (`3.1`), Đồng ý/So sánh (`3.2/3.3`), Kể/Thẳng (`3.4/3.5`).</td>
                  </tr>
                  <tr>
                    <td><strong>Ngày 7–9</strong></td>
                    <td>Làm trực tiếp trên <strong>47 Bộ đề</strong> bằng khung vạn năng</td>
                    <td>Giữ chế độ <strong>Chấm linh hoạt (AI)</strong> để kiểm tra đúng ý & chính tả mà không cần học vẹt.</td>
                  </tr>
                  <tr>
                    <td><strong>Ngày 10</strong></td>
                    <td>Bấm giờ 50 phút thi thật 1–2 đề trọn vẹn</td>
                    <td>Part 1: 3p · Part 2: 7p · Part 3: 10p · Part 4: 28p + 2p soát lỗi viết tắt & dấu câu.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="card card-pad stack-md">
            <h3 className="sub-title">2. Từ điển Bổ nghĩa Vạn năng (Học 1 lần, lắp cho cả 47 đề)</h3>
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tình huống</th>
                    <th>Cụm bổ nghĩa CỐ ĐỊNH (Dùng chung mọi chủ đề)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Mô tả cái hay / CLB / Sở thích</strong> (Part 2 & 3)</td>
                    <td>
                      <code>helpful and relaxing</code> · <code>interesting and useful</code> · <code>learn new things</code> · <code>reduce study stress</code> · <code>sharing ideas</code> · <code>feel happy daily</code>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Quá khứ vui / Kỷ niệm</strong> (Part 2C & 3.4)</td>
                    <td>
                      <code>relax after school</code> · <code>It was interesting, and it helped me feel really happy.</code> · <code>It was unforgettable, so I felt really happy and kept great memories.</code>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Ủng hộ vs Phản đối</strong> (Part 3.2 & 3.3)</td>
                    <td>
                      <strong>Tốt:</strong> <code>saves time</code> · <code>useful for everyone</code> · <code>simple and helpful</code>
                      <br />
                      <strong>Xấu:</strong> <code>wastes time</code> · <code>causes stress</code> · <code>hard for busy students</code>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Part 4 Tích cực / Góp ý</strong> (KB 1 & KB 4)</td>
                    <td>
                      <strong>Đề xuất 1:</strong> <code>share this plan on social media</code> because <code>many students check online updates daily</code>
                      <br />
                      <strong>Đề xuất 2:</strong> <code>hold activities on weekend mornings</code> + <code>keep the event free for students</code>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Part 4 Tiêu cực / Phí / Hủy lớp</strong> (KB 2)</td>
                    <td>
                      <strong>Lý do buồn:</strong> <code>many members are students with tight budgets and schedules</code>
                      <br />
                      <strong>Đề xuất:</strong> <code>keep current fees fair</code> / <code>ask members for opinions online</code> + <code>inform us earlier next time</code>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Part 4 Chọn A hay B</strong> (KB 3)</td>
                    <td>
                      <code>it is simple and suits both young and older members</code> · <code>saves money and brings people together</code> + <code>announce the final schedule soon</code>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {section === "p1" && (
        <div className="card card-pad stack-md">
          <h3 className="sub-title">Part 1: Chỉ nhớ 10 thông tin cá nhân + 4 câu ghép</h3>
          <div className="vi-box">
            <strong>Hồ sơ của Phat:</strong> <code>Nguyen The Phat</code> · <code>Hanoi</code> · <code>Da Lat</code> · <code>university student</code> · bạn <code>Nam</code> · <code>6 people</code> · <code>Nguyen Duc Canh Primary School</code> · <code>electric motorbike</code> · thích: <code>red</code>, <code>chicken</code>, <code>football</code>, <code>drill music</code>, <code>Titanic</code>, <code>dogs</code>, <code>playing video games</code>, <code>working out</code>.
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nhóm câu hỏi hay gặp</th>
                  <th>Câu chốt (Đủ Chủ – Vị, ≤ 10 từ, có dấu chấm)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Tên / Nơi ở / Nghề / Gia đình / Xe</td>
                  <td>
                    <code>My name is Nguyen The Phat.</code> · <code>I live in Hanoi.</code> · <code>I am a university student.</code> · <code>There are six people in my family.</code> · <code>I ride my electric motorbike.</code>
                  </td>
                </tr>
                <tr>
                  <td>Mọi câu hỏi sở thích (màu, ăn, nhạc, phim, rảnh...)</td>
                  <td>
                    <code>My favorite [color/food/sport/film] is [red/chicken/football/Titanic].</code> hoặc <code>I enjoy [drill music / playing video games].</code>
                  </td>
                </tr>
                <tr>
                  <td>Mọi câu muốn đi / muốn sống ở đâu</td>
                  <td>
                    <code>I want to visit Da Lat.</code> / <code>I want to live in Da Lat.</code>
                  </td>
                </tr>
                <tr>
                  <td>Mọi câu quá khứ (yesterday / last night / last time)</td>
                  <td>
                    <code>I played video games last night.</code> · <code>I watched TV last night.</code> · <code>I went out last night.</code>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "p2" && (
        <div className="card card-pad stack-md">
          <h3 className="sub-title">Part 2: Chỉ 2 Khung Vạn Năng + Bổ nghĩa Dùng chung (24–30 từ)</h3>
          <div className="stack-sm">
            <div className="row-between">
              <strong>Mẫu 2.1A · Hỏi lý do vào CLB (nhặt tên CLB + 1 từ chủ đề):</strong>
              <button type="button" className="btn btn-sm" onClick={() => handleCopy("p2r", UNIVERSAL_FRAMES.p2PresentReason)}>
                {copiedId === "p2r" ? <Check size={14} /> : <Copy size={14} />} {copiedId === "p2r" ? "Đã copy" : "Copy khung"}
              </button>
            </div>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p2PresentReason)}</div>

            <div className="row-between">
              <strong>Mẫu 2.1B · Hỏi thói quen / tần suất / lịch học (chép động từ từ đề):</strong>
              <button type="button" className="btn btn-sm" onClick={() => handleCopy("p2h", UNIVERSAL_FRAMES.p2PresentHabit)}>
                {copiedId === "p2h" ? <Check size={14} /> : <Copy size={14} />} {copiedId === "p2h" ? "Đã copy" : "Copy khung"}
              </button>
            </div>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p2PresentHabit)}</div>

            <div className="row-between">
              <strong>Mẫu 2.1C · Hỏi mô tả đồ vật / địa điểm / sở thích:</strong>
              <button type="button" className="btn btn-sm" onClick={() => handleCopy("p2d", UNIVERSAL_FRAMES.p2PresentDescribe)}>
                {copiedId === "p2d" ? <Check size={14} /> : <Copy size={14} />} {copiedId === "p2d" ? "Đã copy" : "Copy khung"}
              </button>
            </div>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p2PresentDescribe)}</div>

            <div className="row-between">
              <strong>Mẫu 2.2 · MỌI câu Quá khứ (last time / recently visited):</strong>
              <button type="button" className="btn btn-sm" onClick={() => handleCopy("p2p", UNIVERSAL_FRAMES.p2Past)}>
                {copiedId === "p2p" ? <Check size={14} /> : <Copy size={14} />} {copiedId === "p2p" ? "Đã copy" : "Copy khung"}
              </button>
            </div>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p2Past)}</div>
            <div className="small muted">
              *Mẹo: Câu hỏi Yes/No thêm <code>Yes,</code> đầu câu; riêng đề #42 mới bắt đầu còn duy trì dùng <code>I have recently started [V-ing]. I enjoy it because it helps me stay healthy and reduce stress.</code>
            </div>
          </div>
        </div>
      )}

      {section === "p3" && (
        <div className="card card-pad stack-md">
          <h3 className="sub-title">Part 3: Chỉ 3 Nhóm Mẫu + Bổ nghĩa Dùng chung (34–39 từ)</h3>
          <div className="stack-sm">
            <strong>1. Đưa lời khuyên (`give me advice / suggest / tips`):</strong>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p3Advice)}</div>

            <strong>2A. Đồng ý / Không đồng ý (`Do you agree? / What is your opinion?`):</strong>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p3Opinion)}</div>

            <strong>2B. So sánh A hay B (`Do you prefer A or B?`):</strong>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p3Compare)}</div>

            <strong>3A. Kể kỷ niệm quá khứ (`Tell me about a time / first time / bad time`):</strong>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p3Past)}</div>

            <strong>3B. Hỏi tự do (`What about you? / How often? / What do you hope?`):</strong>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p3General)}</div>
          </div>
        </div>
      )}

      {section === "p4" && (
        <div className="card card-pad stack-md">
          <h3 className="sub-title">Part 4: 1 Cặp Thư Vạn năng + 3 Bộ Đề xuất Dùng chung</h3>
          <div className="stack-sm">
            <div className="row-between">
              <strong>A. Thư Bạn (50–58 từ · CÓ viết tắt):</strong>
              <button type="button" className="btn btn-sm" onClick={() => handleCopy("p4f", UNIVERSAL_FRAMES.p4Friend)}>
                {copiedId === "p4f" ? <Check size={14} /> : <Copy size={14} />} {copiedId === "p4f" ? "Đã copy" : "Copy khung Bạn"}
              </button>
            </div>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p4Friend)}</div>

            <div className="row-between">
              <strong>B. Thư Quản lý (135–150 từ · KHÔNG viết tắt · Đủ ĐK loại 2 + Trạng từ & Động từ):</strong>
              <button type="button" className="btn btn-sm" onClick={() => handleCopy("p4m", UNIVERSAL_FRAMES.p4Manager)}>
                {copiedId === "p4m" ? <Check size={14} /> : <Copy size={14} />} {copiedId === "p4m" ? "Đã copy" : "Copy khung Quản lý"}
              </button>
            </div>
            <div className="hint-box">{renderMarkup(UNIVERSAL_FRAMES.p4Manager)}</div>
          </div>
        </div>
      )}

      {/* INTERACTIVE PRACTICE SANDBOX ON ANY OF THE 47 SETS */}
      <div className="card card-pad stack-md" style={{ borderColor: "var(--primary-border)" }}>
        <div className="row-between">
          <div>
            <div className="row-gap">
              <span className="grade-badge grade-badge-accepted">
                <Sparkles size={13} /> Thực hành lắp Bổ nghĩa Vạn năng
              </span>
              <span className="chip">{sandboxMeta.tagLabel}</span>
            </div>
            <h3 className="sub-title" style={{ marginTop: 6 }}>
              Gõ thử trên Đề thật bất kỳ & chấm bằng Gemini AI (không cần thuộc 47 đáp án riêng)
            </h3>
          </div>

          <div className="row-gap">
            <select
              className="topic-select"
              aria-label="Chọn bộ đề tập cấp tốc"
              value={selectedSetId}
              onChange={(e) => {
                setSelectedSetId(Number(e.target.value));
                setGradeRes(null);
                setGradeNotice(null);
              }}
            >
              {sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} · {s.title}
                </option>
              ))}
            </select>

            <select
              className="topic-select"
              aria-label="Chọn phần tập"
              value={slot}
              onChange={(e) => {
                setSlot(e.target.value as SandboxSlot);
                setGradeRes(null);
                setGradeNotice(null);
              }}
            >
              <option value="p2">Part 2 (20–30 từ)</option>
              <option value="p3-0">Part 3 · Câu 1 (30–40 từ)</option>
              <option value="p3-1">Part 3 · Câu 2 (30–40 từ)</option>
              <option value="p3-2">Part 3 · Câu 3 (30–40 từ)</option>
              <option value="p4-friend">Part 4 · Email Bạn (~50 từ)</option>
              <option value="p4-manager">Part 4 · Email Quản lý (120–150 từ)</option>
            </select>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onJumpToSet(currentSet.id)}
              title="Mở toàn bộ đề này ở tab Thi thử 47 Đề"
            >
              Mở Đề {currentSet.code} <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* Prompt Display + Optional Translation */}
        <div className="prompt-sample-card">
          <div className="row-between">
            <strong style={{ fontSize: 13.5, color: "var(--primary)" }}>
              Đề bài tiếng Anh ({currentSet.code} · {currentSet.title})
            </strong>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowPromptVi((v) => !v)}
            >
              <Languages size={14} />
              {showPromptVi ? "Ẩn dịch đề" : "Dịch đề TV"}
            </button>
          </div>

          {sandboxMeta.noticeEn && (
            <div className="prompt-notice-en">
              <div>{sandboxMeta.noticeEn}</div>
              {showPromptVi && lookupPromptVi(sandboxMeta.noticeEn) && (
                <div className="prompt-vi">
                  <strong>Dịch thông báo:</strong> {lookupPromptVi(sandboxMeta.noticeEn)}
                </div>
              )}
            </div>
          )}

          <div>
            <div className="prompt-en-text">{sandboxMeta.promptEn}</div>
            {showPromptVi && lookupPromptVi(sandboxMeta.promptEn) && (
              <div className="prompt-vi">
                <strong>Dịch đề:</strong> {lookupPromptVi(sandboxMeta.promptEn)}
              </div>
            )}
          </div>
        </div>

        {/* Matching Universal Frame */}
        <div className="stack-sm">
          <div className="row-between small muted">
            <span>
              <strong>Khung vạn năng gợi ý cho câu này</strong> (chỉ nhặt chữ từ đề điền vào{" "}
              <span className="keyword-hl">chỗ tô xanh</span>):
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleFillUniversalSkeleton}
            >
              <Wand2 size={14} /> Đưa khung vào ô để tự lắp từ khóa
            </button>
          </div>
          <div className="hint-box">{renderMarkup(sandboxMeta.frameMarkup)}</div>
        </div>

        {/* Editor */}
        <div className="stack-sm">
          <div className="row-between">
            <label htmlFor="crash-editor" style={{ fontWeight: 700, fontSize: 14 }}>
              Bài làm của bạn (đang chấm theo chế độ Linh hoạt AI — đúng ý & ngữ pháp là Đạt):
            </label>
            <WordCounterBadge count={countWords(typed)} limit={LIMITS[sandboxMeta.kind]} />
          </div>
          <textarea
            id="crash-editor"
            className="writing-textarea"
            spellCheck={false}
            rows={sandboxMeta.kind === "p4-manager" ? 10 : sandboxMeta.kind === "p4-friend" ? 6 : 4}
            placeholder="Gõ câu dùng khung vạn năng + bổ nghĩa chung của bạn vào đây rồi bấm Chấm bằng AI..."
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>

        <div className="row-between">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setTyped("");
              setGradeRes(null);
              setGradeNotice(null);
            }}
          >
            <RotateCcw size={15} /> Xóa viết lại
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isGrading}
            onClick={handleGradeCrash}
          >
            {isGrading ? (
              <>
                <Loader2 size={16} className="spin" /> Đang chấm bằng AI...
              </>
            ) : (
              <>
                <CheckCircle2 size={16} /> Chấm thử bằng AI (Linh hoạt)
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
            <button type="button" className="btn btn-sm" onClick={() => setGradeNotice(null)}>
              Đóng
            </button>
          </div>
        )}

        {gradeRes && (
          <GradeReport
            result={gradeRes}
            targetPlain={sandboxMeta.expected}
            title={`Kết quả luyện Cấp tốc: ${currentSet.code}`}
          />
        )}
      </div>
    </div>
  );
}
