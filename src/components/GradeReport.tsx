import { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Award,
} from "lucide-react";
import type { GradeResult } from "../types";
import { parseBoldMarkup } from "../utils/hints";
import {
  GradeStatusBadge,
  getGradeSourceLabel,
  getGradeStatusMeta,
} from "./GradingModeToggle";

interface Props {
  result: GradeResult;
  targetMarkup?: string;
  targetPlain: string;
  vi?: string;
  title?: string;
}

export function GradeReport({
  result,
  targetMarkup,
  targetPlain,
  vi,
  title,
}: Props) {
  const [showSample, setShowSample] = useState(false);

  const meta = getGradeStatusMeta(result.status);
  const showWordDiff =
    result.source === "tier1-exact" || result.source === "strict-local";

  return (
    <div className="card card-pad stack-md" style={{ borderColor: "var(--primary-border)" }}>
      {/* Top summary */}
      <div className="row-between">
        <div className="row-gap">
          {title && <h4 className="sub-title">{title}</h4>}
          <GradeStatusBadge status={result.status} />
          <span
            style={{
              fontSize: 20,
              fontWeight: 800,
              color: meta.color,
            }}
          >
            {result.accuracy}%
          </span>
          {result.passedMastery ? (
            <span className="status-pill status-mastered">
              <Award size={13} /> Đạt mốc ĐÃ THUỘC
            </span>
          ) : (
            <span className="status-pill status-practicing">
              Cần đạt chuẩn & 0 lỗi trình bày
            </span>
          )}
          <span className="source-pill">{getGradeSourceLabel(result.source)}</span>
        </div>

        <div className="row-gap small muted">
          {showWordDiff && (
            <>
              <span>
                Đúng: <strong style={{ color: "var(--green)" }}>{result.correctCount}</strong>
              </span>
              <span>·</span>
              <span>
                Sai chính tả: <strong style={{ color: "var(--red)" }}>{result.wrongCount}</strong>
              </span>
              <span>·</span>
              <span>
                Thiếu: <strong style={{ color: "var(--amber)" }}>{result.missingCount}</strong>
              </span>
              <span>·</span>
              <span>
                Thừa: <strong style={{ color: "var(--red)" }}>{result.extraCount}</strong>
              </span>
              <span>·</span>
            </>
          )}
          <span>
            Số từ: <strong>{result.wordCount}</strong>/{result.targetWordCount}
          </span>
        </div>
      </div>

      {/* Feedback + Suggestion callout */}
      {result.feedback && (
        <div className={meta.feedbackClass}>
          <div>
            <strong>Nhận xét:</strong> {result.feedback}
          </div>
          {result.suggestion && (
            <div className="grade-suggestion">
              <strong>Gợi ý sửa:</strong>{" "}
              <span style={{ fontWeight: 600 }}>{result.suggestion}</span>
            </div>
          )}
        </div>
      )}

      {/* Section A: Word-by-word Diff (only Tier 1 exact or Strict Exact mode) */}
      {showWordDiff && (
        <div className="stack-sm">
          <div className="row-between">
            <strong style={{ fontSize: 14.5 }}>
              A. Soi đối chiếu văn mẫu (Word Diff)
            </strong>
            <div className="row-gap small">
              <span className="tok tok-correct" style={{ fontSize: 12 }}>
                Từ đúng
              </span>
              <span className="tok-wrong" style={{ fontSize: 12 }}>
                <span className="tok-wrong-typed">sai</span> →{" "}
                <span className="tok-wrong-fix">đúng</span>
              </span>
              <span className="tok tok-missing" style={{ fontSize: 12 }}>
                thiếu từ
              </span>
              <span className="tok tok-extra" style={{ fontSize: 12 }}>
                từ thừa
              </span>
            </div>
          </div>

          <div className="diff-container">
            {result.diff.map((tok, i) => {
              if (tok.type === "correct") {
                return (
                  <span key={i} className="tok tok-correct">
                    {tok.typed}
                  </span>
                );
              }
              if (tok.type === "wrong") {
                return (
                  <span
                    key={i}
                    className="tok-wrong"
                    title={`Bạn gõ "${tok.typed}" → Đúng phải là "${tok.expected}"`}
                  >
                    <span className="tok-wrong-typed">{tok.typed}</span>
                    <span>→</span>
                    <span className="tok-wrong-fix">{tok.expected}</span>
                  </span>
                );
              }
              if (tok.type === "extra") {
                return (
                  <span key={i} className="tok tok-extra" title="Từ gõ thừa so với văn mẫu">
                    {tok.typed}
                    <span className="tok-extra-tag">[thừa]</span>
                  </span>
                );
              }
              return (
                <span key={i} className="tok tok-missing" title="Từ bị gõ thiếu">
                  +{tok.expected}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Section B: Format & APTIS Rules */}
      <div className="stack-sm">
        <div className="row-between">
          <strong style={{ fontSize: 14.5 }}>
            {showWordDiff
              ? "B. Soi cách trình bày & Luật APTIS "
              : "Soi cách trình bày & Luật APTIS "}
            {result.formatErrorCount === 0 ? (
              <span style={{ color: "var(--green)" }}>(0 lỗi ✓)</span>
            ) : (
              <span style={{ color: "var(--red)" }}>
                ({result.formatErrorCount} lỗi cần sửa)
              </span>
            )}
          </strong>
        </div>

        <div className="rules-list">
          {result.rules.map((r) => {
            const cls = r.passed
              ? "rule-row rule-pass"
              : r.severity === "warning"
              ? "rule-row rule-warn"
              : "rule-row rule-fail";
            return (
              <div key={r.id} className={cls}>
                <div style={{ marginTop: 2, flexShrink: 0 }}>
                  {r.passed ? (
                    <CheckCircle2 size={18} color="var(--green)" />
                  ) : r.severity === "warning" ? (
                    <AlertTriangle size={18} color="var(--amber)" />
                  ) : (
                    <XCircle size={18} color="var(--red)" />
                  )}
                </div>
                <div>
                  <div className="rule-title">{r.label}</div>
                  <div className="rule-detail">{r.detail}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Collapsible model answer */}
      <div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setShowSample((s) => !s)}
        >
          {showSample ? <EyeOff size={15} /> : <Eye size={15} />}
          {showSample ? "Ẩn đáp án mẫu chuẩn" : "Xem đáp án mẫu chuẩn (tô xanh từ khóa thay)"}
        </button>

        {showSample && (
          <div className="stack-sm" style={{ marginTop: 10 }}>
            <div className="hint-box" style={{ background: "var(--bg)" }}>
              {targetMarkup
                ? parseBoldMarkup(targetMarkup).map((seg, i) =>
                    seg.isKeyword ? (
                      <span key={i} className="keyword-hl">
                        {seg.text}
                      </span>
                    ) : (
                      <span key={i}>{seg.text}</span>
                    )
                  )
                : targetPlain}
            </div>
            {vi && (
              <div className="vi-box">
                <strong>Dịch nghĩa:</strong> {vi}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
