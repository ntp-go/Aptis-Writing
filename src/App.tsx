import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ClipboardCheck,
  BarChart3,
  Sun,
  Moon,
  PenTool,
  Cloud,
  CloudOff,
  Zap,
  BookMarked,
} from "lucide-react";
import rawData from "./data/aptisData.json";
import type {
  ActivityLogItem,
  AptisDataset,
  CloudSyncState,
  GradingMode,
  SetDrafts,
  SpellingMistake,
  UserProgressStore,
} from "./types";
import {
  appendActivityLog,
  createEmptyStore,
  loadProgress,
  mergeProgressStores,
  recordSetAttempt,
  recordTemplateAttempt,
  saveProgress,
  saveSetDraftsOnly,
} from "./utils/storage";
import {
  deleteCloudProfile,
  fetchCloudData,
  insertCloudActivity,
  isCloudConfigured,
  loadSavedProfileCode,
  pushCloudProgress,
  saveProfileCode,
} from "./utils/cloudSync";
import { CoreTemplateTrainer } from "./components/CoreTemplateTrainer";
import { MockTestTrainer } from "./components/MockTestTrainer";
import { DashboardView } from "./components/DashboardView";
import { CloudSyncModal } from "./components/CloudSyncModal";
import { CrashCourseView } from "./components/CrashCourseView";
import { ReadingPart4VocabTrainer } from "./components/ReadingPart4VocabTrainer";

const dataset = rawData as AptisDataset;

type MainTab = "templates" | "mock" | "crash" | "readingVocab" | "dashboard";

export function App() {
  const [tab, setTab] = useState<MainTab>("templates");
  const [progress, setProgress] = useState<UserProgressStore>(() => loadProgress());
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    dataset.templates[0]?.id || "P1-G1"
  );
  const [selectedSetId, setSelectedSetId] = useState<number>(
    dataset.sets[0]?.id || 1
  );

  // Cloud sync (Cách 2: profile_code)
  const [profileCode, setProfileCode] = useState<string>(() => loadSavedProfileCode());
  const [cloudState, setCloudState] = useState<CloudSyncState>(() =>
    !isCloudConfigured()
      ? "unconfigured"
      : loadSavedProfileCode()
      ? "syncing"
      : "disconnected"
  );
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [showCloudModal, setShowCloudModal] = useState(false);

  const skipNextPushRef = useRef(false);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  // Save locally & apply theme on every change
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", progress.theme);
    saveProgress(progress);
  }, [progress]);

  // Connect & merge helper
  const syncWithCloud = useCallback(async (code: string) => {
    if (!isCloudConfigured()) {
      setCloudState("unconfigured");
      return;
    }
    setCloudState("syncing");
    setCloudError(null);

    const res = await fetchCloudData(code);
    if (res.error) {
      setCloudState("error");
      setCloudError(res.error);
      return;
    }

    const merged = mergeProgressStores(progressRef.current, res.progress, res.logs);
    skipNextPushRef.current = true;
    setProgress(merged);

    const pushRes = await pushCloudProgress(code, merged);
    if (!pushRes.ok) {
      setCloudState("error");
      setCloudError(pushRes.error || "Không thể đẩy dữ liệu lên Supabase.");
      return;
    }

    saveProfileCode(code);
    setProfileCode(code);
    setCloudState("synced");
    setLastSyncedAt(new Date().toISOString());
  }, []);

  // Auto-sync on mount if profileCode already saved
  useEffect(() => {
    if (profileCode && isCloudConfigured()) {
      void syncWithCloud(profileCode);
    }
  }, []);

  // Debounced auto-push to Supabase whenever progress updates while connected
  useEffect(() => {
    if (!profileCode || !isCloudConfigured()) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      setCloudState("syncing");
      const res = await pushCloudProgress(profileCode, progress);
      if (res.ok) {
        setCloudState("synced");
        setCloudError(null);
        setLastSyncedAt(new Date().toISOString());
      } else {
        setCloudState("error");
        setCloudError(res.error || "Lỗi đồng bộ tự động.");
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [progress, profileCode]);

  const toggleTheme = () => {
    setProgress((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  };

  const handleTemplateAttempt = (
    templateId: string,
    accuracy: number,
    formatErrorCount: number,
    mistakes: SpellingMistake[],
    lastDraft?: string,
    lastP1Drafts?: string[]
  ) => {
    const tpl = dataset.templates.find((t) => t.id === templateId);
    const act: ActivityLogItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: "template",
      targetId: templateId,
      targetLabel: tpl ? `${tpl.code} · ${tpl.title}` : templateId,
      accuracy,
      formatErrors: formatErrorCount,
      passed: accuracy >= 95 && formatErrorCount === 0,
      createdAt: new Date().toISOString(),
    };

    setProgress((prev) => {
      const updated = recordTemplateAttempt(
        prev,
        templateId,
        accuracy,
        formatErrorCount === 0,
        mistakes,
        lastDraft,
        lastP1Drafts
      );
      return appendActivityLog(updated, act);
    });

    if (profileCode && isCloudConfigured()) {
      void insertCloudActivity(profileCode, act);
    }
  };

  const handleSaveSetDrafts = (setId: number, drafts: SetDrafts) => {
    setProgress((prev) => saveSetDraftsOnly(prev, setId, drafts));
  };

  const handleSubmitFullSet = (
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
    mistakes: SpellingMistake[],
    drafts: SetDrafts
  ) => {
    const setObj = dataset.sets.find((s) => s.id === setId);
    const act: ActivityLogItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: "mock_set",
      targetId: `set-${String(setId).padStart(2, "0")}`,
      targetLabel: setObj ? `Đề ${setObj.code} · ${setObj.title}` : `Đề #${setId}`,
      accuracy: overallAccuracy,
      formatErrors: formatErrorCount,
      passed: overallAccuracy >= 95 && formatErrorCount === 0,
      createdAt: new Date().toISOString(),
    };

    setProgress((prev) => {
      const updated = recordSetAttempt(
        prev,
        setId,
        overallAccuracy,
        formatErrorCount === 0,
        partScores,
        mistakes,
        drafts
      );
      return appendActivityLog(updated, act);
    });

    if (profileCode && isCloudConfigured()) {
      void insertCloudActivity(profileCode, act);
    }
  };

  const handleClearMistakeWord = (wordKey: string) => {
    setProgress((prev) => {
      const nextMistakes = { ...prev.mistakes };
      delete nextMistakes[wordKey];
      return { ...prev, mistakes: nextMistakes };
    });
  };

  const handleResetAll = () => {
    if (profileCode && isCloudConfigured()) {
      void deleteCloudProfile(profileCode);
    }
    setProgress((prev) => ({
      ...createEmptyStore(),
      theme: prev.theme,
      gradingMode: prev.gradingMode ?? "hybrid",
    }));
  };

  const gradingMode: GradingMode = progress.gradingMode === "strict" ? "strict" : "hybrid";
  const handleChangeGradingMode = (nextMode: GradingMode) => {
    setProgress((prev) => ({
      ...prev,
      gradingMode: nextMode,
    }));
  };

  const handleDisconnectCloud = () => {
    saveProfileCode("");
    setProfileCode("");
    setCloudState(isCloudConfigured() ? "disconnected" : "unconfigured");
    setCloudError(null);
    setLastSyncedAt(null);
  };

  const handleOpenTemplate = (id: string) => {
    setSelectedTemplateId(id);
    setTab("templates");
  };

  const handleOpenSet = (id: number) => {
    setSelectedSetId(id);
    setTab("mock");
  };

  return (
    <div>
      {/* TOP NAVIGATION BAR */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <PenTool size={22} color="var(--primary)" />
            <span>APTIS Writing B1 Trainer</span>
            <span className="brand-badge">47 Đề</span>
          </div>

          <nav className="nav-tabs" aria-label="Chế độ luyện tập">
            <button
              type="button"
              className={`nav-tab ${tab === "templates" ? "active" : ""}`}
              onClick={() => setTab("templates")}
            >
              <BookOpen size={16} />
              1. Học Khung mẫu ({dataset.templates.length})
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "mock" ? "active" : ""}`}
              onClick={() => setTab("mock")}
            >
              <ClipboardCheck size={16} />
              2. Thi thử {dataset.sets.length} Bộ đề
            </button>
            <button
              type="button"
              className={`nav-tab nav-tab-crash ${tab === "crash" ? "active" : ""}`}
              onClick={() => setTab("crash")}
              title="Lộ trình rút gọn cấp tốc 10 ngày + Bộ bổ nghĩa vạn năng dùng chung"
            >
              <Zap size={16} />
              3. Cấp tốc 10 Ngày
            </button>
            <button
              type="button"
              className={`nav-tab nav-tab-vocab ${tab === "readingVocab" ? "active" : ""}`}
              onClick={() => setTab("readingVocab")}
              title="Luyện thuộc lòng từ vựng & Paraphrase trọng tâm APTIS Reading Part 4"
            >
              <BookMarked size={16} />
              4. Từ vựng Reading Part 4
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "dashboard" ? "active" : ""}`}
              onClick={() => setTab("dashboard")}
            >
              <BarChart3 size={16} />
              5. Tiến độ & Lịch sử
            </button>
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className={`btn btn-sm cloud-btn ${
                cloudState === "synced"
                  ? "cloud-ok"
                  : cloudState === "error"
                  ? "cloud-err"
                  : ""
              }`}
              onClick={() => setShowCloudModal(true)}
              title="Đồng bộ tiến độ & lịch sử hoạt động giữa nhiều máy"
            >
              {cloudState === "error" ? <CloudOff size={15} /> : <Cloud size={15} />}
              {profileCode
                ? cloudState === "syncing"
                  ? `${profileCode} · Đang lưu...`
                  : profileCode
                : "Đồng bộ Cloud"}
            </button>

            <button
              type="button"
              className="btn icon-btn"
              onClick={toggleTheme}
              title={
                progress.theme === "dark"
                  ? "Chuyển sang giao diện Sáng"
                  : "Chuyển sang giao diện Tối"
              }
            >
              {progress.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="main-container">
        {tab === "templates" && (
          <CoreTemplateTrainer
            templates={dataset.templates}
            sets={dataset.sets}
            progress={progress}
            selectedId={selectedTemplateId}
            gradingMode={gradingMode}
            onChangeGradingMode={handleChangeGradingMode}
            onSelectTemplate={setSelectedTemplateId}
            onSaveAttempt={handleTemplateAttempt}
            onJumpToSet={handleOpenSet}
          />
        )}

        {tab === "mock" && (
          <MockTestTrainer
            sets={dataset.sets}
            progress={progress}
            selectedSetId={selectedSetId}
            gradingMode={gradingMode}
            onChangeGradingMode={handleChangeGradingMode}
            onSelectSet={setSelectedSetId}
            onSaveDrafts={handleSaveSetDrafts}
            onSubmitFullSet={handleSubmitFullSet}
          />
        )}

        {tab === "crash" && (
          <CrashCourseView sets={dataset.sets} onJumpToSet={handleOpenSet} />
        )}

        {tab === "readingVocab" && <ReadingPart4VocabTrainer />}

        {tab === "dashboard" && (
          <DashboardView
            templates={dataset.templates}
            sets={dataset.sets}
            progress={progress}
            profileCode={profileCode}
            cloudState={cloudState}
            onOpenCloudModal={() => setShowCloudModal(true)}
            onImportProgress={(imported) => setProgress(imported)}
            onResetAll={handleResetAll}
            onClearMistakeWord={handleClearMistakeWord}
            onOpenTemplate={handleOpenTemplate}
            onOpenSet={handleOpenSet}
          />
        )}
      </main>

      <CloudSyncModal
        open={showCloudModal}
        profileCode={profileCode}
        cloudState={cloudState}
        cloudError={cloudError}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setShowCloudModal(false)}
        onConnectProfile={syncWithCloud}
        onManualSync={() => syncWithCloud(profileCode)}
        onDisconnect={handleDisconnectCloud}
      />
    </div>
  );
}
export default App;
