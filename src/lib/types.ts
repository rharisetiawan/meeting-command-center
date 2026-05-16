// ============================================================
// Meeting Command Center — Shared TypeScript Interfaces
// ============================================================

export type MeetingType =
  | "jeremy_jd"
  | "melvil"
  | "ampm"
  | "internal"
  | "other";

export type ActionItemStatus =
  | "Pending"
  | "In Progress"
  | "Done"
  | "Blocked";

export const MEETING_TYPE_LABELS: Record<MeetingType, string> = {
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
