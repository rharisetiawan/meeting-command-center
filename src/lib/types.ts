// ============================================================
// Meeting Command Center — Shared TypeScript Interfaces
// ============================================================

export interface ActionItem {
  task: string;
  pic: string; // Person In Charge
  timeline: string;
}

export interface MeetingOutput {
  executiveSummary: string;
  keyDiscussionPoints: string[];
  actionItems: ActionItem[];
}

export interface ProcessRequest {
  transcript: string;
  videoLink?: string;
}

export interface ProcessResponse {
  success: boolean;
  data?: MeetingOutput;
  googleDocsStatus?: "success" | "error";
  googleSheetsStatus?: "success" | "error";
  error?: string;
}
