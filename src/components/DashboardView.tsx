import { useMemo, useRef, useState } from "react";
import {
  Download,
  Upload,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  History,
  Cloud,
} from "lucide-react";
import type {
  AptisSet,
  CloudSyncState,
  CoreTemplate,
  LearnStatus,
  UserProgressStore,
} from "../types";
import {
  exportProgressJson,
  getStatus,
  parseImportedProgress,
} from "../utils/storage";

interface Props {
  templates: CoreTemplate[];
  sets: AptisSet[];
  progress: UserProgressStore;
  profileCode: string;
  cloudState: CloudSyncState;
  onOpenCloudModal: () => void;
  onImportProgress: (store: UserProgressStore) => void;
  onResetAll: () => void;
  onClearMistakeWord: (wordKey: string) => void;
  onOpenTemplate: (id: string) => void;
  onOpenSet: (id: number) => void;
}

export function DashboardView({
  templates,
  sets,
  progress,
  profileCode,
  cloudState,
  onOpenCloudModal,
  onImportProgress,
  onResetAll,
  onClearMistakeWord,
  onOpenTemplate,
  onOpenSet,
}: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [setStatusFilter, setSetStatusFilter] = useState<"all" | LearnStatus>("all");
  const [setSearch, setSetSearch] = useState("");
  const [importMsg, setImportMsg] = useState<string | null>(null);

  // Quick drill state for misspelled words
  const [drillWord, setDrillWord] = useState<string | null>(null);
  const [drillInput, setDrillInput] = useState("");
  const [drillHits, setDrillHits] = useState(0);

  const tplStats = useMemo(() => {
    let mastered = 0;
    let practicing = 0;
    for (const t of templates) {
      const st = getStatus(progress.templates[t.id]);
      if (st === "mastered") mastered++;
      else if (st === "practicing") practicing++;
    }
    return { mastered, practicing, total: templates.length };
  }, [templates, progress.templates]);

  const setStats = useMemo(() => {
    let mastered = 0;
    let practicing = 0;
    for (const s of sets) {
      const st = getStatus(progress.sets[s.id]);
      if (st === "mastered") mastered++;
      else if (st === "practicing") practicing++;
    }
    return { mastered, practicing, total: sets.length };
  }, [sets, progress.sets]);

  const topMistakes = useMemo(() => {
    return Object.entries(progress.mistakes)
      .map(([key, rec]) => {
        const topWrong = Object.entries(rec.wrongTyped).sort(
          (a, b) => b[1] - a[1]
        );
        return { key, ...rec, topWrong };
      })
      .sort((a, b) => b.totalMistakes - a.totalMistakes)
      .slice(0, 20);
  }, [progress.mistakes]);

  const filteredSets = useMemo(() => {
    const q = setSearch.trim().toLowerCase();
    return sets.filter((s) => {
      const st = getStatus(progress.sets[s.id]);
      if (setStatusFilter !== "all" && st !== setStatusFilter) return false;
      if (
        q &&
        !s.title.toLowerCase().includes(q) &&
        !s.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sets, progress.sets, setStatusFilter, setSearch]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedProgress(text);
    if (!parsed) {
      setImportMsg("File JSON không hợp lệ, vui lòng chọn đúng file đã Export trước đó.");
    } else {
      onImportProgress(parsed);
      setImportMsg("Đã khôi phục tiến độ học tập thành công! ✓");
    }
    e.target.value = "";
  };

  const handleDrillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drillWord) return;
    const targetRec = progress.mistakes[drillWord];
    if (!targetRec) return;
    if (drillInput.trim() === targetRec.expected) {
      const nextHits = drillHits + 1;
      setDrillInput("");
      if (nextHits >= 3) {
        onClearMistakeWord(drillWord);
        setDrillWord(null);
        setDrillHits(0);
      } else {
        setDrillHits(nextHits);
      }
    }
  };

  return (
    <div className="stack-lg">
      {/* Backup & Actions bar */}
      <div className="row-between">
        <div>
          <h2 className="section-title">Tổng quan tiến độ ôn thi APTIS Writing B1</h2>
          <div className="small muted">
            {profileCode && cloudState === "synced"
              ? `Đang đồng bộ Cloud với mã "${profileCode}" · `
              : "Lưu tự động trên máy này · "}
            Đạt mốc <strong>Đã thuộc</strong> khi ≥ 95% chính xác & 0 lỗi trình bày.
          </div>
        </div>
        <div className="row-gap">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onOpenCloudModal}
          >
            <Cloud size={15} />
            {profileCode ? `Cloud: ${profileCode}` : "Bật đồng bộ Cloud"}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => exportProgressJson(progress)}
          >
            <Download size={15} /> Export JSON sao lưu
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={15} /> Import JSON khôi phục
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="btn btn-sm btn-danger-ghost"
            onClick={() => {
              if (
                window.confirm(
                  "Bạn có chắc muốn xóa toàn bộ tiến độ và lịch sử luyện tập không?"
                )
              ) {
                onResetAll();
              }
            }}
          >
            <Trash2 size={15} /> Xóa tiến độ
          </button>
        </div>
      </div>

      {importMsg && <div className="vi-box">{importMsg}</div>}

      {/* 4 Summary Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Khung mẫu đã thuộc</div>
          <div className="stat-val" style={{ color: "var(--green)" }}>
            {tplStats.mastered} / {tplStats.total}
          </div>
          <div className="stat-sub">Đang luyện: {tplStats.practicing} khung</div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${(tplStats.mastered / Math.max(tplStats.total, 1)) * 100}%`,
                background: "#16a34a",
              }}
            />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Bộ đề đã thuộc (≥95%)</div>
          <div className="stat-val" style={{ color: "var(--primary)" }}>
            {setStats.mastered} / {setStats.total}
          </div>
          <div className="stat-sub">Đang luyện: {setStats.practicing} đề</div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${(setStats.mastered / Math.max(setStats.total, 1)) * 100}%`,
              }}
            />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Tổng bộ đề đã đụng qua</div>
          <div className="stat-val">
            {setStats.mastered + setStats.practicing} / {setStats.total}
          </div>
          <div className="stat-sub">
            Còn {setStats.total - setStats.mastered - setStats.practicing} đề chưa làm
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Từ hay gõ sai chính tả</div>
          <div className="stat-val" style={{ color: "var(--red)" }}>
            {Object.keys(progress.mistakes).length}
          </div>
          <div className="stat-sub">Ôn kỹ bên dưới để đi thi không sai vặt</div>
        </div>
      </div>

      {/* RECENT ACTIVITY HISTORY */}
      <div className="card card-pad stack-md">
        <div className="row-between">
          <div className="row-gap">
            <History size={20} color="var(--primary)" />
            <h3 className="sub-title">Lịch sử hoạt động gần đây</h3>
          </div>
          <span className="small soft">
            {progress.activities.length > 0
              ? `Hiển thị ${Math.min(progress.activities.length, 20)} lượt nộp bài mới nhất${
                  profileCode ? ` · Đồng bộ theo mã "${profileCode}"` : ""
                }`
              : "Tự động lưu mỗi lần bạn bấm Kiểm tra hoặc Nộp bài"}
          </span>
        </div>

        {progress.activities.length === 0 ? (
          <div className="small muted">
            Chưa có lượt làm bài nào. Hãy luyện 1 khung mẫu hoặc nộp 1 bộ đề để xem lịch sử tại đây!
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Chế độ</th>
                  <th>Bài đã làm</th>
                  <th>Chính xác</th>
                  <th>Lỗi trình bày</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {progress.activities.slice(0, 20).map((act) => (
                  <tr key={act.id}>
                    <td className="small muted" style={{ whiteSpace: "nowrap" }}>
                      {new Date(act.createdAt).toLocaleString("vi-VN", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td>
                      <span className="chip" style={{ fontSize: 12 }}>
                        {act.mode === "mock_set" ? "Thi thử 47 đề" : "Khung mẫu"}
                      </span>
                    </td>
                    <td>
                      <strong>{act.targetLabel}</strong>
                    </td>
                    <td>
                      <strong
                        style={{
                          color:
                            act.accuracy >= 95
                              ? "var(--green)"
                              : act.accuracy >= 80
                              ? "var(--amber)"
                              : "var(--red)",
                        }}
                      >
                        {act.accuracy}%
                      </strong>
                    </td>
                    <td>
                      {act.formatErrors === 0 ? (
                        <span style={{ color: "var(--green)", fontWeight: 600 }}>0 lỗi</span>
                      ) : (
                        <span style={{ color: "var(--red)", fontWeight: 600 }}>
                          {act.formatErrors} lỗi
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          act.passed ? "status-mastered" : "status-practicing"
                        }`}
                      >
                        {act.passed ? "✓ Đạt" : "Cần luyện"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          if (act.mode === "mock_set") {
                            const num = Number(act.targetId.replace("set-", ""));
                            if (num) onOpenSet(num);
                          } else {
                            onOpenTemplate(act.targetId);
                          }
                        }}
                      >
                        Mở lại
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MISSPELLED WORDS SECTION */}
      <div className="card card-pad stack-md">
        <div className="row-between">
          <div className="row-gap">
            <AlertTriangle size={20} color="var(--amber)" />
            <h3 className="sub-title">Từ hay sai cần ôn lại</h3>
          </div>
          <span className="small soft">
            Tự động ghi lại mỗi khi bạn gõ lệch chính tả lúc bấm Kiểm tra
          </span>
        </div>

        {topMistakes.length === 0 ? (
          <div className="small muted">
            Chưa ghi nhận lỗi chính tả nào! Hãy bắt đầu luyện gõ ở Chế độ 1 hoặc Chế độ 2.
          </div>
        ) : (
          <>
            {drillWord && progress.mistakes[drillWord] && (
              <form
                onSubmit={handleDrillSubmit}
                className="vi-box stack-sm"
                style={{ borderLeftColor: "var(--amber)" }}
              >
                <div className="row-between">
                  <div>
                    <Sparkles size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                    <strong>Luyện gõ sửa lỗi từ:</strong>{" "}
                    <span className="keyword-hl" style={{ fontSize: 16 }}>
                      {progress.mistakes[drillWord].expected}
                    </span>{" "}
                    — Gõ đúng <strong>3 lần liên tiếp</strong> để xóa khỏi danh sách hay sai ({drillHits}/3)
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setDrillWord(null);
                      setDrillHits(0);
                    }}
                  >
                    Đóng
                  </button>
                </div>
                <div className="row-gap">
                  <input
                    type="text"
                    className="writing-input"
                    style={{ maxWidth: 280 }}
                    spellCheck={false}
                    autoFocus
                    placeholder={`Gõ chính xác: ${progress.mistakes[drillWord].expected}`}
                    value={drillInput}
                    onChange={(e) => setDrillInput(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Kiểm tra (Enter)
                  </button>
                </div>
              </form>
            )}

            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Từ đúng cần nhớ</th>
                    <th>Bạn hay gõ nhầm thành</th>
                    <th>Số lần sai</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {topMistakes.map((m) => (
                    <tr key={m.key}>
                      <td>
                        <strong style={{ color: "var(--green)", fontSize: 15 }}>
                          {m.expected}
                        </strong>
                      </td>
                      <td>
                        <div className="row-gap">
                          {m.topWrong.slice(0, 3).map(([wrong, cnt]) => (
                            <span key={wrong} className="tok tok-extra" style={{ fontSize: 13 }}>
                              {wrong} ({cnt}x)
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <strong>{m.totalMistakes}</strong> lần
                      </td>
                      <td>
                        <div className="row-gap">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setDrillWord(m.key);
                              setDrillInput("");
                              setDrillHits(0);
                            }}
                          >
                            Luyện gõ 3 lần
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Đánh dấu đã nhớ từ này"
                            onClick={() => onClearMistakeWord(m.key)}
                          >
                            <CheckCircle2 size={14} /> Đã nhớ
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* CORE TEMPLATES QUICK PROGRESS */}
      <div className="card card-pad stack-md">
        <div className="row-between">
          <h3 className="sub-title">
            Tiến độ 26 Khung mẫu cốt lõi (bấm vào khung để luyện ngay)
          </h3>
        </div>
        <div className="sets-grid">
          {templates.map((t) => {
            const tp = progress.templates[t.id];
            const st = getStatus(tp);
            return (
              <button
                key={t.id}
                type="button"
                className="set-tile"
                onClick={() => onOpenTemplate(t.id)}
              >
                <div className="row-between" style={{ width: "100%" }}>
                  <strong style={{ fontSize: 14 }}>{t.code}</strong>
                  <span className={`status-pill status-${st}`}>
                    {st === "mastered"
                      ? `✓ ${tp.bestAccuracy}%`
                      : st === "practicing"
                      ? `${tp.bestAccuracy}%`
                      : "Chưa học"}
                  </span>
                </div>
                <div className="small muted" style={{ lineHeight: 1.4 }}>
                  {t.title}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 47 SETS PROGRESS GRID */}
      <div className="card card-pad stack-md">
        <div className="row-between">
          <h3 className="sub-title">
            Tiến độ 47 Bộ đề thi thử (bấm vào đề để vào phòng thi)
          </h3>
          <div className="row-gap">
            <input
              type="text"
              className="search-input"
              style={{ width: 220 }}
              placeholder="Tìm số đề hoặc tên CLB..."
              value={setSearch}
              onChange={(e) => setSetSearch(e.target.value)}
            />
            <div className="chip-row">
              {(
                [
                  ["all", "Tất cả"],
                  ["not_started", "Chưa làm"],
                  ["practicing", "Đang luyện"],
                  ["mastered", "Đã thuộc"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`chip ${setStatusFilter === key ? "active" : ""}`}
                  onClick={() => setSetStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="sets-grid">
          {filteredSets.map((s) => {
            const sp = progress.sets[s.id];
            const st = getStatus(sp);
            return (
              <button
                key={s.id}
                type="button"
                className="set-tile"
                onClick={() => onOpenSet(s.id)}
              >
                <div className="row-between" style={{ width: "100%" }}>
                  <strong style={{ fontSize: 14 }}>
                    {s.code} · {s.title.split("(")[0].trim()}
                  </strong>
                  <span className={`status-pill status-${st}`}>
                    {st === "mastered"
                      ? `✓ ${sp.bestAccuracy}%`
                      : st === "practicing"
                      ? `${sp.bestAccuracy}%`
                      : "Chưa làm"}
                  </span>
                </div>
                <div className="small soft">
                  {sp && sp.attempts > 0
                    ? `Đã nộp ${sp.attempts} lần · ${
                        sp.zeroFormatErrors ? "0 lỗi trình bày" : "Cần soát trình bày"
                      }`
                    : "Chưa thi thử · 4 phần · 50 phút"}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
