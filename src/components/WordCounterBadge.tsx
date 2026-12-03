import { CheckCircle2, AlertCircle } from "lucide-react";
import type { WordLimit } from "../types";

interface Props {
  count: number;
  limit: WordLimit;
  compact?: boolean;
}

export function WordCounterBadge({ count, limit, compact }: Props) {
  let cls = "wc-badge wc-idle";
  let note = `Chuẩn ${limit.min}–${limit.max} từ`;

  if (count > 0) {
    if (count < limit.min) {
      cls = "wc-badge wc-bad";
      note = `Thiếu ${limit.min - count} từ`;
    } else if (count > limit.max) {
      cls = "wc-badge wc-bad";
      note = `Thừa ${count - limit.max} từ`;
    } else {
      cls = "wc-badge wc-ok";
      const inSafe = count >= limit.safeMin && count <= limit.safeMax;
      note = inSafe ? "Vùng an toàn ✓" : "Đạt chuẩn ✓";
    }
  }

  return (
    <span className={cls} title={`Giới hạn APTIS: ${limit.min}–${limit.max} từ (an toàn ${limit.safeMin}–${limit.safeMax})`}>
      {count > 0 && count >= limit.min && count <= limit.max ? (
        <CheckCircle2 size={15} />
      ) : count > 0 ? (
        <AlertCircle size={15} />
      ) : null}
      <span>
        {count} / {limit.min}–{limit.max} từ
      </span>
      {!compact && <span style={{ fontWeight: 600, opacity: 0.9 }}>· {note}</span>}
    </span>
  );
}
