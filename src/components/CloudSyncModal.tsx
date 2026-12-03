import { useState } from "react";
import {
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  LogOut,
} from "lucide-react";
import type { CloudSyncState } from "../types";
import {
  getConfiguredSupabaseUrl,
  isCloudConfigured,
  normalizeProfileCode,
} from "../utils/cloudSync";

interface Props {
  open: boolean;
  profileCode: string;
  cloudState: CloudSyncState;
  cloudError: string | null;
  lastSyncedAt: string | null;
  onClose: () => void;
  onConnectProfile: (code: string) => Promise<void>;
  onManualSync: () => Promise<void>;
  onDisconnect: () => void;
}

export function CloudSyncModal({
  open,
  profileCode,
  cloudState,
  cloudError,
  lastSyncedAt,
  onClose,
  onConnectProfile,
  onManualSync,
  onDisconnect,
}: Props) {
  const [inputCode, setInputCode] = useState(profileCode || "phat-hust");
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const configured = isCloudConfigured();

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeProfileCode(inputCode);
    if (clean.length < 3) {
      setLocalMsg("Mã hồ sơ cần ít nhất 3 ký tự (chữ không dấu, số, dấu - hoặc _).");
      return;
    }
    setLocalMsg(null);
    await onConnectProfile(clean);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="card card-pad modal-card stack-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <div className="row-gap">
            <Cloud size={20} color="var(--primary)" />
            <h3 className="sub-title">Đồng bộ Cloud giữa nhiều máy (Không cần mật khẩu)</h3>
          </div>
          <button
            type="button"
            className="btn icon-btn"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={16} />
          </button>
        </div>

        <div className="vi-box small">
          <strong>Cách dùng cực nhanh:</strong> Nhập cùng 1 <strong>Mã hồ sơ</strong> (VD:{" "}
          <code>phat-hust</code>) trên cả laptop lẫn điện thoại để tự động đồng bộ toàn bộ tiến độ,
          từ hay sai, nháp bài và lịch sử làm bài. Bạn bè muốn luyện riêng chỉ cần nhập mã khác (VD:{" "}
          <code>nam-b1</code>).
        </div>

        {!configured && (
          <div
            className="vi-box small"
            style={{
              borderLeftColor: "var(--amber)",
              background: "var(--amber-bg)",
              color: "var(--text)",
            }}
          >
            <div className="row-gap" style={{ marginBottom: 4 }}>
              <AlertTriangle size={16} color="var(--amber)" />
              <strong>Chưa dán khóa API Supabase (VITE_SUPABASE_ANON_KEY)</strong>
            </div>
            <div>
              Web vẫn đang lưu tự động vào bộ nhớ máy này. Để đồng bộ online qua Supabase (
              <code>{getConfiguredSupabaseUrl() || "https://pucjiyftdinufhcrexbi.supabase.co"}</code>
              ), hãy dán <code>VITE_SUPABASE_ANON_KEY</code> vào file <code>.env.local</code> (chạy
              local) hoặc mục <strong>Environment Variables</strong> trên Vercel.
            </div>
          </div>
        )}

        {profileCode ? (
          <div className="card card-pad stack-sm" style={{ background: "var(--surface-2)" }}>
            <div className="row-between">
              <div>
                <div className="small muted">Đang kết nối mã hồ sơ:</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: "var(--primary)" }}>
                  {profileCode}
                </div>
              </div>
              {cloudState === "synced" && (
                <span className="status-pill status-mastered">
                  <CheckCircle2 size={13} /> Đã đồng bộ
                </span>
              )}
              {cloudState === "syncing" && (
                <span className="status-pill status-practicing">Đang đồng bộ...</span>
              )}
              {cloudState === "error" && (
                <span
                  className="status-pill"
                  style={{ background: "var(--red-bg)", color: "var(--red)" }}
                >
                  <CloudOff size={13} /> Lỗi đồng bộ
                </span>
              )}
            </div>

            {lastSyncedAt && (
              <div className="small soft">
                Đồng bộ gần nhất:{" "}
                {new Date(lastSyncedAt).toLocaleString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  day: "2-digit",
                  month: "2-digit",
                })}
              </div>
            )}

            {cloudError && (
              <div className="small" style={{ color: "var(--red)" }}>
                Chi tiết lỗi: {cloudError}
              </div>
            )}

            <div className="row-gap" style={{ marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!configured || cloudState === "syncing"}
                onClick={onManualSync}
              >
                <RefreshCw size={14} /> Đồng bộ ngay
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setInputCode(profileCode);
                  onDisconnect();
                }}
              >
                <LogOut size={14} /> Đổi mã hồ sơ khác
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="stack-sm">
            <label htmlFor="profile-code-input" className="small" style={{ fontWeight: 700 }}>
              Nhập mã hồ sơ của bạn (viết liền không dấu, tối thiểu 3 ký tự):
            </label>
            <div className="row-gap">
              <input
                id="profile-code-input"
                type="text"
                className="writing-input"
                style={{ flex: 1 }}
                placeholder="VD: phat-hust"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                autoFocus
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!configured || cloudState === "syncing"}
              >
                <Cloud size={15} />
                {cloudState === "syncing" ? "Đang kết nối..." : "Kết nối & Đồng bộ"}
              </button>
            </div>
            {localMsg && (
              <div className="small" style={{ color: "var(--red)" }}>
                {localMsg}
              </div>
            )}
            {cloudError && (
              <div className="small" style={{ color: "var(--red)" }}>
                Lỗi kết nối Supabase: {cloudError}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
