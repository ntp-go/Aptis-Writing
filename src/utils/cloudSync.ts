import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ActivityLogItem, UserProgressStore } from "../types";

const PROFILE_CODE_KEY = "aptis_b1_profile_code_v1";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || "").trim();
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

function isValidKey(k: string): boolean {
  return (
    k.length > 20 &&
    !k.includes("dan_publishable") &&
    !k.includes("your_") &&
    !k.includes("YOUR_")
  );
}

export function isCloudConfigured(): boolean {
  return Boolean(SUPABASE_URL.startsWith("https://") && isValidKey(SUPABASE_KEY));
}

export function getConfiguredSupabaseUrl(): string {
  return SUPABASE_URL;
}

let cachedClient: SupabaseClient | null = null;

function getClient(): SupabaseClient | null {
  if (!isCloudConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false },
    });
  }
  return cachedClient;
}

export function normalizeProfileCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
}

export function loadSavedProfileCode(): string {
  try {
    return normalizeProfileCode(localStorage.getItem(PROFILE_CODE_KEY) || "");
  } catch {
    return "";
  }
}

export function saveProfileCode(code: string): void {
  try {
    const norm = normalizeProfileCode(code);
    if (norm) localStorage.setItem(PROFILE_CODE_KEY, norm);
    else localStorage.removeItem(PROFILE_CODE_KEY);
  } catch {
    // ignore
  }
}

export async function fetchCloudData(profileCode: string): Promise<{
  progress: UserProgressStore | null;
  logs: ActivityLogItem[];
  error?: string;
}> {
  const client = getClient();
  const code = normalizeProfileCode(profileCode);
  if (!client || !code) {
    return { progress: null, logs: [], error: "Chưa cấu hình khóa kết nối Supabase." };
  }

  try {
    const [progRes, logsRes] = await Promise.all([
      client
        .from("user_progress")
        .select("progress_json")
        .eq("profile_code", code)
        .maybeSingle(),
      client
        .from("activity_logs")
        .select("id, mode, target_id, target_label, accuracy, format_errors, passed, created_at")
        .eq("profile_code", code)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    if (progRes.error) {
      return { progress: null, logs: [], error: progRes.error.message };
    }
    if (logsRes.error) {
      return { progress: null, logs: [], error: logsRes.error.message };
    }

    const remoteProgress = progRes.data?.progress_json
      ? (progRes.data.progress_json as UserProgressStore)
      : null;

    const remoteLogs: ActivityLogItem[] = (logsRes.data || []).map((row) => ({
      id: String(row.id),
      mode: row.mode === "mock_set" ? "mock_set" : "template",
      targetId: String(row.target_id),
      targetLabel: String(row.target_label),
      accuracy: Number(row.accuracy),
      formatErrors: Number(row.format_errors),
      passed: Boolean(row.passed),
      createdAt: String(row.created_at),
    }));

    return { progress: remoteProgress, logs: remoteLogs };
  } catch (err) {
    return {
      progress: null,
      logs: [],
      error: err instanceof Error ? err.message : "Lỗi mạng khi kết nối Supabase.",
    };
  }
}

export async function pushCloudProgress(
  profileCode: string,
  store: UserProgressStore
): Promise<{ ok: boolean; error?: string }> {
  const client = getClient();
  const code = normalizeProfileCode(profileCode);
  if (!client || !code) return { ok: false, error: "Chưa cấu hình Supabase." };

  try {
    const { error } = await client.from("user_progress").upsert(
      {
        profile_code: code,
        progress_json: store,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "profile_code" }
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Lỗi mạng khi lưu dữ liệu.",
    };
  }
}

export async function insertCloudActivity(
  profileCode: string,
  item: ActivityLogItem
): Promise<{ ok: boolean; error?: string }> {
  const client = getClient();
  const code = normalizeProfileCode(profileCode);
  if (!client || !code) return { ok: false };

  try {
    const { error } = await client.from("activity_logs").insert({
      profile_code: code,
      mode: item.mode,
      target_id: item.targetId,
      target_label: item.targetLabel,
      accuracy: item.accuracy,
      format_errors: item.formatErrors,
      passed: item.passed,
      created_at: item.createdAt,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function deleteCloudProfile(profileCode: string): Promise<void> {
  const client = getClient();
  const code = normalizeProfileCode(profileCode);
  if (!client || !code) return;

  try {
    await Promise.all([
      client.from("user_progress").delete().eq("profile_code", code),
      client.from("activity_logs").delete().eq("profile_code", code),
    ]);
  } catch {
    // ignore
  }
}
