// ============================================================
// Meeting Command Center — Shared TypeScript Interfaces
// ============================================================

/**
 * Meeting type id. Free-form string so the user can add custom types
 * via Preferences. The five built-in defaults are kept as documented
 * fallbacks; lookup by id should always tolerate unknown values.
 */
export type MeetingType = string;

export type ActionItemStatus =
  | "Pending"
  | "In Progress"
  | "Done"
  | "Blocked";

/**
 * Built-in default meeting type labels. Used as fallback when the
 * Settings sheet is empty or unreachable. The dynamic list (with user
 * additions) is fetched from `/api/preferences`.
 */
export const MEETING_TYPE_LABELS: Record<string, string> = {
  jeremy_jd: "Jeremy + JD",
  melvil: "Melvil (Team Lead)",
  ampm: "AMPM",
  internal: "Internal",
  other: "Other",
};

export const ACTION_ITEM_STATUSES: ActionItemStatus[] = [
  "Pending",
  "In Progress",
  "Done",
  "Blocked",
];

export interface ActionItem {
  task: string;
  pic: string; // Person In Charge
  timeline: string;
  status: ActionItemStatus;
}

export interface ExecutiveOutline {
  progress: string[]; // Apa yang sedang dikerjakan
  priorities: string[]; // Urutan prioritas
  decisions: string[]; // Keputusan yang sudah disepakati
}

export interface MeetingOutput {
  internalSummary: string; // Markdown long-form, untuk catatan pribadi
  executiveOutline: ExecutiveOutline; // Scannable bullet outline untuk Jeremy/JD
  actionItems: ActionItem[];
}

export interface MeetingMetadata {
  type: MeetingType;
  title?: string;
  date: string; // ISO date string (YYYY-MM-DD)
  participants?: string[];
  recordingUrl?: string;
}

export interface ProcessRequest {
  transcript: string;
  metadata: MeetingMetadata;
}

export interface ProcessResponse {
  success: boolean;
  data?: MeetingOutput;
  googleDocsStatus?: "success" | "error";
  googleSheetsStatus?: "success" | "error";
  googleDocsError?: string;
  googleSheetsError?: string;
  error?: string;
}

// ============================================================
// Weekly Digest — untuk rekap mingguan ke Jeremy
// ============================================================

/**
 * Status untuk persistent tracker. Lebih granular dari ActionItemStatus
 * karena tracker ini juga handle item yg butuh discussion / blocked / on hold.
 */
export type TrackerStatus =
  | "To Discuss"
  | "In Progress"
  | "Blocked"
  | "On Hold"
  | "Done";

export const TRACKER_STATUSES: TrackerStatus[] = [
  "To Discuss",
  "In Progress",
  "Blocked",
  "On Hold",
  "Done",
];

export type TrackerPriority = "Urgent" | "High" | "Medium" | "Low";

export const TRACKER_PRIORITIES: TrackerPriority[] = [
  "Urgent",
  "High",
  "Medium",
  "Low",
];

/**
 * Satu baris di Google Sheet `Tracker`.
 * Kolom: ID | Created | LastUpdated | Topic | Status | Priority | Stakeholder
 *        | Source | NextAction | Notes
 */
export interface TrackerItem {
  id: string; // unique row id (ISO timestamp + random suffix)
  created: string; // ISO date YYYY-MM-DD
  lastUpdated: string; // ISO date YYYY-MM-DD
  topic: string; // short title / what is this about
  status: TrackerStatus;
  priority: TrackerPriority;
  stakeholder: string; // Jeremy, JD, Melvil, Team, Self, ...
  source: string; // free text: "Meeting JD 2026-05-11" or "Self note"
  nextAction: string; // what's the next concrete step
  notes: string; // longer context / discussion result
}

export interface WeeklyDigestSection {
  heading: string;
  bullets: string[];
}

/**
 * The composed weekly digest output. English. Slack/email friendly.
 */
export interface WeeklyDigestOutput {
  weekRange: string; // human readable e.g. "May 12 - May 18, 2026"
  greeting: string; // 1-2 sentence opener
  completed: WeeklyDigestSection; // what's done this week
  inProgress: WeeklyDigestSection; // current focus
  blocked: WeeklyDigestSection; // blockers + what's needed
  upNext: WeeklyDigestSection; // next week priorities
  needInput: WeeklyDigestSection; // questions for Jeremy
  closing: string; // sign-off
  /** Full plain-text rendering (ready to paste). */
  fullText: string;
}

export interface WeeklyDigestRequest {
  /** ISO date YYYY-MM-DD — start of the week (inclusive). */
  weekStart: string;
  /** ISO date YYYY-MM-DD — end of the week (inclusive). */
  weekEnd: string;
  /** Optional focus areas to emphasise (free text). */
  focusAreas?: string;
  /** Optional extra context to share with Jeremy this week. */
  extraContext?: string;
}

export interface WeeklyDigestResponse {
  success: boolean;
  data?: WeeklyDigestOutput;
  itemsConsidered?: number;
  error?: string;
}

// ============================================================
// Comprehensive Recap (Mode 3 — Hybrid API + Manual 2-step)
//
// Tujuan: untuk meeting "padat" (board, planning, retro) di mana user
// butuh recap LEBIH LENGKAP dari Executive Outline biasa, dan ingin
// REVIEW + EDIT sebelum di-sync ke Workspace. Output mencakup:
//   - context        : ringkasan konteks meeting (siapa, kenapa)
//   - executiveSummary: 2-3 kalimat TL;DR untuk leadership
//   - discussionPoints: bullet detailed (apa yang dibahas)
//   - decisions      : keputusan + rationale
//   - actionItems    : task + owner + due + status
//   - openQuestions  : pertanyaan yang belum terjawab
//   - risks          : risiko / blocker yang teridentifikasi
//   - nextSteps      : langkah berikut dalam timeline
//
// Flow 2-step:
//   Step 1 — POST /api/comprehensive-recap (transcript -> recap JSON).
//   Step 2 — User edit di UI, lalu POST /api/comprehensive-recap/sync
//            dengan flag-flag (toExecDoc, toInternalDoc, toSheet,
//            toTracker) untuk pilih tujuan sync.
// ============================================================

export interface RecapDecision {
  decision: string;
  rationale?: string;
}

export interface RecapDiscussionPoint {
  topic: string;
  summary: string;
}

export interface RecapRisk {
  risk: string;
  mitigation?: string;
}

export interface RecapNextStep {
  step: string;
  when?: string; // free text mis. "Senin depan", "before May 25"
}

export interface ComprehensiveRecapOutput {
  context: string;
  executiveSummary: string;
  discussionPoints: RecapDiscussionPoint[];
  decisions: RecapDecision[];
  actionItems: ActionItem[];
  openQuestions: string[];
  risks: RecapRisk[];
  nextSteps: RecapNextStep[];
}

export interface ComprehensiveRecapRequest {
  transcript: string;
  metadata: MeetingMetadata;
  /** Optional free-form context user wants the LLM to take into account. */
  extraContext?: string;
}

export interface ComprehensiveRecapResponse {
  success: boolean;
  data?: ComprehensiveRecapOutput;
  error?: string;
}

export interface ComprehensiveRecapSyncTargets {
  /** Append exec summary + decisions + action items to Executive Doc. */
  toExecDoc: boolean;
  /** Append full long-form recap to Internal Doc. */
  toInternalDoc: boolean;
  /** Append action items to legacy Sheet1 tracker. */
  toSheet: boolean;
  /** Append action items as rows in Tracker tab (so they show up in Weekly Digest). */
  toTracker: boolean;
}

export interface ComprehensiveRecapSyncRequest {
  recap: ComprehensiveRecapOutput;
  metadata: MeetingMetadata;
  targets: ComprehensiveRecapSyncTargets;
}

export interface ComprehensiveRecapSyncResponse {
  success: boolean;
  /** Per-target outcome. true = synced, false = skipped, "error" = attempted+failed. */
  results?: {
    execDoc: "synced" | "skipped" | "error";
    internalDoc: "synced" | "skipped" | "error";
    sheet: "synced" | "skipped" | "error";
    tracker: "synced" | "skipped" | "error";
  };
  errors?: Partial<Record<keyof ComprehensiveRecapSyncTargets, string>>;
  trackerItemsAdded?: number;
  error?: string;
}

// ============================================================
// Tracker CRUD types
// ============================================================

export interface TrackerListResponse {
  success: boolean;
  items?: TrackerItem[];
  error?: string;
}

export interface TrackerAddRequest {
  topic: string;
  status?: TrackerStatus;
  priority?: TrackerPriority;
  stakeholder?: string;
  source?: string;
  nextAction?: string;
  notes?: string;
}

export interface TrackerAddResponse {
  success: boolean;
  item?: TrackerItem;
  error?: string;
}

// ============================================================
// Preferences (runtime settings)
// ============================================================

export interface MeetingTypeEntry {
  id: string;
  label: string;
}

export interface PreferencesGetResponse {
  success: boolean;
  meetingTypes?: MeetingTypeEntry[];
  /** Plain (non-secret) settings that the UI can pre-fill. */
  settings?: Record<string, string>;
  /** Map of secret key → whether a value is stored in the Sheet. */
  secretConfigured?: Record<string, boolean>;
  /** Map of key → whether an env-var fallback exists. */
  envFallbacks?: Record<string, boolean>;
  error?: string;
}

export interface ChangePasswordRequest {
  action: "change_password";
  currentPassword: string;
  newPassword: string;
}

export interface SetMeetingTypesRequest {
  action: "set_meeting_types";
  types: MeetingTypeEntry[];
}

export interface SetSettingsRequest {
  action: "set_settings";
  settings: Record<string, string>;
}

export interface PreferencesPostResponse {
  success: boolean;
  meetingTypes?: MeetingTypeEntry[];
  warning?: string;
  error?: string;
}
