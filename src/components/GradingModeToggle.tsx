import {
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { GradeSource, GradeStatus, GradingMode } from "../types";

export function getGradeStatusMeta(status: GradeStatus) {
  switch (status) {
    case "exact":
      return {
        label: "Chuẩn văn mẫu",
        badgeClass: "grade-badge grade-badge-exact",
        feedbackClass: "grade-feedback grade-feedback-exact",
        color: "var(--green)",
      };
    case "accepted":
      return {
        label: "Đúng - Diễn đạt linh hoạt",
        badgeClass: "grade-badge grade-badge-accepted",
        feedbackClass: "grade-feedback grade-feedback-accepted",
        color: "var(--teal)",
      };
    case "warning":
      return {
        label: "Gần đúng - Lỗi nhỏ",
        badgeClass: "grade-badge grade-badge-warning",
        feedbackClass: "grade-feedback grade-feedback-warning",
        color: "var(--amber)",
      };
    case "wrong":
      return {
        label: "Chưa đạt",
        badgeClass: "grade-badge grade-badge-wrong",
        feedbackClass: "grade-feedback grade-feedback-wrong",
        color: "var(--red)",
      };
  }
}

export function getGradeSourceLabel(source: GradeSource): string {
  switch (source) {
    case "tier1-exact":
      return "Tier 1 · Khớp mẫu tức thì";
    case "tier2-ai":
      return "Tier 2 · Gemini AI";
    case "fallback-local":
      return "Fallback · Đối chiếu tại máy";
    case "strict-local":
      return "Chấm gắt Exact";
  }
}

export function GradeStatusBadge({ status }: { status: GradeStatus }) {
  const meta = getGradeStatusMeta(status);
  const Icon =
    status === "exact" || status === "accepted"
      ? CheckCircle2
      : status === "warning"
      ? AlertTriangle
      : XCircle;
  return (
    <span className={meta.badgeClass}>
      <Icon size={13} />
      {meta.label}
    </span>
  );
}

interface ToggleProps {
  mode: GradingMode;
  onChange: (mode: GradingMode) => void;
  disabled?: boolean;
}

export function GradingModeToggle({ mode, onChange, disabled }: ToggleProps) {
  return (
    <div
      className="mode-switch"
      role="group"
      aria-label="Chế độ chấm bài"
      title={
        mode === "hybrid"
          ? "Đang bật Chấm linh hoạt (AI): chấp nhận từ đồng nghĩa/diễn đạt tương đương B1, vẫn bắt lỗi chính tả & Chủ-Vị."
          : "Đang bật Chấm gắt theo mẫu (Exact): so khớp từng từ để luyện thuộc lòng 100%."
      }
    >
      <button
        type="button"
        disabled={disabled}
        className={`mode-btn ${mode === "hybrid" ? "active" : ""}`}
        onClick={() => onChange("hybrid")}
      >
        <Sparkles size={13} />
        Chấm linh hoạt (AI)
      </button>
      <button
        type="button"
        disabled={disabled}
        className={`mode-btn ${mode === "strict" ? "active" : ""}`}
        onClick={() => onChange("strict")}
      >
        <ShieldCheck size={13} />
        Chấm gắt theo mẫu (Exact)
      </button>
    </div>
  );
}
