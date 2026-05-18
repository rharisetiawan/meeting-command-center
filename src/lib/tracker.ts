// ============================================================
// Tracker — Persistent backlog stored in Google Sheets.
// One row per topic / follow-up / decision pending.
//
// Sheet tab name: "Tracker"
// Columns (A..J):
//   A: ID
//   B: Created       (YYYY-MM-DD)
//   C: LastUpdated   (YYYY-MM-DD)
//   D: Topic
//   E: Status        (To Discuss | In Progress | Blocked | On Hold | Done)
//   F: Priority      (Urgent | High | Medium | Low)
//   G: Stakeholder
//   H: Source        (free text — "Meeting JD 2026-05-11", "Self note", ...)
//   I: NextAction
//   J: Notes
//
// We keep this in the same Spreadsheet as the action items tracker
// (GOOGLE_SHEET_ID), but on a separate tab so we don't collide with the
// /api/process-meeting append flow that writes to "Sheet1".
// ============================================================

import { google } from "googleapis";
import {
  TRACKER_PRIORITIES,
  TRACKER_STATUSES,
  type TrackerItem,
  type TrackerPriority,
  type TrackerStatus,
} from "./types";

const TRACKER_TAB = "Tracker";
const TRACKER_RANGE = `${TRACKER_TAB}!A:J`;
const TRACKER_HEADER = [
  "ID",
  "Created",
  "LastUpdated",
  "Topic",
  "Status",
  "Priority",
  "Stakeholder",
  "Source",
  "NextAction",
  "Notes",
];

/**
 * Re-uses the JWT auth flow from google.ts. We import lazily to avoid
 * circular module init issues.
 */
async function getAuthClient() {
  const { getServiceAccountAuth } = await import("./google");
  return getServiceAccountAuth();
}

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function generateId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `T-${ts}-${rand}`;
}

function normaliseStatus(value: string): TrackerStatus {
  const trimmed = value.trim();
  // Tolerate the legacy "1 - To Discuss" prefix style from Hari's old sheet
  const stripped = trimmed.replace(/^\d+\s*-\s*/, "").trim();
  const match = TRACKER_STATUSES.find(
    (s) => s.toLowerCase() === stripped.toLowerCase()
  );
  return match ?? "To Discuss";
}

function normalisePriority(value: string): TrackerPriority {
  const trimmed = value.trim();
  const stripped = trimmed.replace(/^\d+\s*-\s*/, "").trim();
  const match = TRACKER_PRIORITIES.find(
    (p) => p.toLowerCase() === stripped.toLowerCase()
  );
  return match ?? "Medium";
}

/**
 * Make sure the Tracker tab exists with header row. Idempotent.
 * Returns the spreadsheet id we worked on.
 */
export async function ensureTrackerSheet(): Promise<string> {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) {
    throw new Error(
      "GOOGLE_SHEET_ID is not set. Add it to your environment (see .env.example)."
    );
  }

  const auth = await getAuthClient();
  const sheets = google.sheets({ version: "v4", auth });

  // 1. Check if tab exists
  const meta = await sheets.spreadsheets.get({ spreadsheetId: sheetId });
  const tabs = meta.data.sheets?.map((s) => s.properties?.title) ?? [];
  if (!tabs.includes(TRACKER_TAB)) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: sheetId,
      requestBody: {
        requests: [
          {
            addSheet: {
              properties: { title: TRACKER_TAB },
            },
          },
        ],
      },
    });
  }

  // 2. Ensure header row present
  const headerRes = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `${TRACKER_TAB}!A1:J1`,
  });
  const existing = headerRes.data.values?.[0] ?? [];
  const matches =
    existing.length === TRACKER_HEADER.length &&
    existing.every((cell, i) => cell === TRACKER_HEADER[i]);
  if (!matches) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `${TRACKER_TAB}!A1:J1`,
      valueInputOption: "RAW",
      requestBody: { values: [TRACKER_HEADER] },
    });
  }

  return sheetId;
}

function rowToItem(row: string[]): TrackerItem | null {
  // Row may be shorter than 10 cells if the user blanked trailing columns.
  const [
    id = "",
    created = "",
    lastUpdated = "",
    topic = "",
    status = "",
    priority = "",
    stakeholder = "",
    source = "",
    nextAction = "",
    notes = "",
  ] = row;

  if (!id.trim() && !topic.trim()) {
    // Empty row, skip
    return null;
  }

  return {
    id: id.trim() || generateId(),
    created: created.trim() || todayIso(),
    lastUpdated: lastUpdated.trim() || created.trim() || todayIso(),
    topic: topic.trim(),
    status: normaliseStatus(status),
    priority: normalisePriority(priority),
    stakeholder: stakeholder.trim(),
    source: source.trim(),
    nextAction: nextAction.trim(),
    notes: notes.trim(),
  };
}

export async function listTrackerItems(): Promise<TrackerItem[]> {
  const sheetId = await ensureTrackerSheet();
  const auth = await getAuthClient();
  const sheets = google.sheets({ version: "v4", auth });

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: TRACKER_RANGE,
  });

  const rows = res.data.values ?? [];
  // Skip header row
  const items: TrackerItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const item = rowToItem(rows[i]);
    if (item && item.topic) items.push(item);
  }
  return items;
}

export interface AddTrackerInput {
  topic: string;
  status?: TrackerStatus;
  priority?: TrackerPriority;
  stakeholder?: string;
  source?: string;
  nextAction?: string;
  notes?: string;
}

export async function addTrackerItem(
  input: AddTrackerInput
): Promise<TrackerItem> {
  if (!input.topic || !input.topic.trim()) {
    throw new Error("Topic is required.");
  }

  const sheetId = await ensureTrackerSheet();
  const auth = await getAuthClient();
  const sheets = google.sheets({ version: "v4", auth });

  const today = todayIso();
  const item: TrackerItem = {
    id: generateId(),
    created: today,
    lastUpdated: today,
    topic: input.topic.trim(),
    status: input.status ?? "To Discuss",
    priority: input.priority ?? "Medium",
    stakeholder: input.stakeholder?.trim() ?? "",
    source: input.source?.trim() ?? "Self note",
    nextAction: input.nextAction?.trim() ?? "",
    notes: input.notes?.trim() ?? "",
  };

  await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId,
    range: TRACKER_RANGE,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: {
      values: [
        [
          item.id,
          item.created,
          item.lastUpdated,
          item.topic,
          item.status,
          item.priority,
          item.stakeholder,
          item.source,
          item.nextAction,
          item.notes,
        ],
      ],
    },
  });

  return item;
}
