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
