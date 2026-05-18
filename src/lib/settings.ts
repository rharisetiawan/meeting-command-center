// ============================================================
// Settings — runtime-mutable preferences stored in Google Sheets.
//
// Sheet tab: "Settings"
// Layout: simple key/value rows.
//   A: Key
//   B: Value
//   C: UpdatedAt
//
// Why a sheet (not env)?
//   - User can rotate password / add meeting types without redeploy.
//   - Single source of truth; no Vercel API calls needed.
//
// We cache aggressively (60s TTL) because every request reads settings.
// ============================================================

import { google } from "googleapis";
import { getServiceAccountAuth } from "./google";

const SETTINGS_TAB = "Settings";
const SETTINGS_RANGE = `${SETTINGS_TAB}!A:C`;
const SETTINGS_HEADER = ["Key", "Value", "UpdatedAt"];

// Recognised setting keys. Free-form keys also allowed; these are just
// the ones the app reads/writes by default.
export const SETTING_KEYS = {
  // Auth
  appPassword: "app_password",
  // Meeting types (JSON array)
  meetingTypes: "meeting_types_json",
  // LLM
  geminiApiKey: "gemini_api_key",
  geminiModel: "gemini_model",
  // Google Workspace targets
  googleDocId: "google_doc_id",
  googleDocInternalId: "google_doc_internal_id",
} as const;

/**
 * Keys whose values are secret. UI should mask them by default.
 * Note: stored in Google Sheet, which is only accessible by the service
 * account + the user's Google account. Treat as private.
 */
export const SECRET_SETTING_KEYS = new Set<string>([
  SETTING_KEYS.appPassword,
  SETTING_KEYS.geminiApiKey,
]);

export interface SettingRow {
  key: string;
  value: string;
  updatedAt: string;
}

interface SettingsCache {
  fetchedAt: number;
  rows: Map<string, SettingRow>;
}

const CACHE_TTL_MS = 60_000; // 60s
let cache: SettingsCache | null = null;

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function isCacheFresh(): boolean {
  return cache !== null && Date.now() - cache.fetchedAt < CACHE_TTL_MS;
}

/**
 * Public: invalidate cache. Call this after any mutation.
 */
export function invalidateSettingsCache(): void {
  cache = null;
}

async function ensureSettingsSheet(): Promise<string> {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) {
    throw new Error(
      "GOOGLE_SHEET_ID is not set. Add it to your environment (see .env.example)."
    );
  }
  const auth = getServiceAccountAuth();
  const sheets = google.sheets({ version: "v4", auth });

  // 1. Check if Settings tab exists
  const meta = await sheets.spreadsheets.get({ spreadsheetId: sheetId });
  const tabs = meta.data.sheets?.map((s) => s.properties?.title) ?? [];
  if (!tabs.includes(SETTINGS_TAB)) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: sheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: SETTINGS_TAB } } }],
      },
    });
  }

  // 2. Ensure header row
  const headerRes = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `${SETTINGS_TAB}!A1:C1`,
  });
  const existing = headerRes.data.values?.[0] ?? [];
  const matches =
    existing.length === SETTINGS_HEADER.length &&
    existing.every((c, i) => c === SETTINGS_HEADER[i]);
  if (!matches) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `${SETTINGS_TAB}!A1:C1`,
      valueInputOption: "RAW",
      requestBody: { values: [SETTINGS_HEADER] },
    });
  }
  return sheetId;
}

async function fetchAllSettings(): Promise<Map<string, SettingRow>> {
  const sheetId = await ensureSettingsSheet();
  const auth = getServiceAccountAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: SETTINGS_RANGE,
  });
  const rows = res.data.values ?? [];
  const map = new Map<string, SettingRow>();
  for (let i = 1; i < rows.length; i++) {
    const [key = "", value = "", updatedAt = ""] = rows[i];
    if (!key.trim()) continue;
    map.set(key.trim(), {
      key: key.trim(),
      value: value ?? "",
      updatedAt: updatedAt.trim(),
    });
  }
  return map;
}

/**
 * Read all settings, with cache. Returns a Map for O(1) lookup.
 */
export async function getAllSettings(): Promise<Map<string, SettingRow>> {
  if (isCacheFresh() && cache) return cache.rows;
  try {
    const rows = await fetchAllSettings();
    cache = { fetchedAt: Date.now(), rows };
    return rows;
  } catch (err) {
    // If the sheet is unavailable, return empty so callers fall back to env.
    console.error("[settings] read error:", err);
    return new Map();
  }
}

/**
 * Read one setting. If not present in sheet, returns `fallback`.
 */
export async function getSetting(
  key: string,
  fallback?: string
): Promise<string | undefined> {
  const all = await getAllSettings();
  const row = all.get(key);
  if (row && row.value) return row.value;
  return fallback;
}

/**
 * Write a setting. Creates row if missing, updates existing otherwise.
 */
export async function setSetting(key: string, value: string): Promise<void> {
  const sheetId = await ensureSettingsSheet();
  const auth = getServiceAccountAuth();
  const sheets = google.sheets({ version: "v4", auth });

  // Find existing row index (1-based for sheet)
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: SETTINGS_RANGE,
  });
  const rows = res.data.values ?? [];
  const today = todayIso();
  let foundRowIndex = -1;
  for (let i = 1; i < rows.length; i++) {
    if ((rows[i][0] ?? "").trim() === key) {
      foundRowIndex = i + 1; // sheet rows are 1-based
      break;
    }
  }
  if (foundRowIndex >= 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `${SETTINGS_TAB}!A${foundRowIndex}:C${foundRowIndex}`,
      valueInputOption: "RAW",
      requestBody: { values: [[key, value, today]] },
    });
  } else {
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: SETTINGS_RANGE,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [[key, value, today]] },
    });
  }
  invalidateSettingsCache();
}

// ============================================================
// Convenience wrappers for app-specific settings
// ============================================================

/**
 * Generic: ambil setting dari Sheet, kalau kosong fallback ke env var.
 * Pattern ini dipakai untuk semua setting yang sebelumnya di env.
 */
async function getSettingOrEnv(
  settingKey: string,
  envVar: string
): Promise<string | undefined> {
  const fromSheet = await getSetting(settingKey);
  if (fromSheet && fromSheet.trim()) return fromSheet.trim();
  const fromEnv = process.env[envVar];
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  return undefined;
}

// ---- LLM resolvers ----

export async function getGeminiApiKey(): Promise<string | undefined> {
  return getSettingOrEnv(SETTING_KEYS.geminiApiKey, "GEMINI_API_KEY");
}

export async function getGeminiModel(): Promise<string> {
  const v = await getSettingOrEnv(SETTING_KEYS.geminiModel, "GEMINI_MODEL");
  return v ?? "gemini-2.5-flash";
}

// ---- Google Workspace target resolvers ----

export async function getGoogleDocId(): Promise<string | undefined> {
  return getSettingOrEnv(SETTING_KEYS.googleDocId, "GOOGLE_DOC_ID");
}

export async function getGoogleDocInternalId(): Promise<string | undefined> {
  return getSettingOrEnv(
    SETTING_KEYS.googleDocInternalId,
    "GOOGLE_DOC_INTERNAL_ID"
  );
}

/**
 * Get the active app password.
 * Priority: Settings sheet → env APP_PASSWORD → undefined (auth disabled).
 */
export async function getActivePassword(): Promise<string | undefined> {
  const stored = await getSetting(SETTING_KEYS.appPassword);
  if (stored && stored.trim()) return stored.trim();
  const envPw = process.env.APP_PASSWORD;
  if (envPw && envPw.trim()) return envPw.trim();
  return undefined;
}

/**
 * Set a new app password (stored in sheet, takes effect immediately).
 * Caller should re-issue the auth cookie.
 */
export async function setAppPassword(newPassword: string): Promise<void> {
  if (!newPassword || newPassword.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }
  await setSetting(SETTING_KEYS.appPassword, newPassword);
}

/** Default meeting types — used as initial seed and lint-time reference. */
export const DEFAULT_MEETING_TYPES: Array<{ id: string; label: string }> = [
  { id: "jeremy_jd", label: "Jeremy + JD" },
  { id: "melvil", label: "Melvil (Team Lead)" },
  { id: "ampm", label: "AMPM" },
  { id: "internal", label: "Internal" },
  { id: "other", label: "Other" },
];

export interface MeetingTypeEntry {
  id: string; // stable identifier, used in metadata.type and Sheet labels
  label: string; // display label in UI / Google Doc heading
}

function isMeetingTypeArray(value: unknown): value is MeetingTypeEntry[] {
  return (
    Array.isArray(value) &&
    value.every(
      (v) =>
        v !== null &&
        typeof v === "object" &&
        typeof (v as { id?: unknown }).id === "string" &&
        typeof (v as { label?: unknown }).label === "string"
    )
  );
}

/**
 * Get meeting types. Falls back to DEFAULT_MEETING_TYPES.
 * Stored as JSON string in sheet for simplicity (vs many rows).
 */
export async function getMeetingTypes(): Promise<MeetingTypeEntry[]> {
  const json = await getSetting(SETTING_KEYS.meetingTypes);
  if (!json) return DEFAULT_MEETING_TYPES.slice();
  try {
    const parsed = JSON.parse(json);
    if (isMeetingTypeArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // fall through
  }
  return DEFAULT_MEETING_TYPES.slice();
}

export async function setMeetingTypes(
  types: MeetingTypeEntry[]
): Promise<void> {
  if (types.length === 0) {
    throw new Error("At least one meeting type is required.");
  }
  const seenIds = new Set<string>();
  for (const t of types) {
    if (!t.id || !/^[a-z0-9_-]+$/i.test(t.id)) {
      throw new Error(
        `Invalid meeting type id: "${t.id}". Use letters, digits, underscore, or dash.`
      );
    }
    if (seenIds.has(t.id)) {
      throw new Error(`Duplicate meeting type id: "${t.id}".`);
    }
    seenIds.add(t.id);
    if (!t.label || !t.label.trim()) {
      throw new Error(`Meeting type "${t.id}" must have a non-empty label.`);
    }
  }
  await setSetting(SETTING_KEYS.meetingTypes, JSON.stringify(types));
}
