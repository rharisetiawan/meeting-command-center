// ============================================================
// Google Docs & Sheets API Helpers
// Pakai Service Account authentication untuk server-side access.
//
// Konsep:
//   - GOOGLE_DOC_ID:           Doc shared dengan leadership → terima executive outline.
//   - GOOGLE_DOC_INTERNAL_ID:  (Opsional) Doc pribadi user → terima internal long-form.
//   - GOOGLE_SHEET_ID:         Sheet action items tracker dengan kolom Status.
//
// Auth & client di-cache di module scope biar tidak re-instantiate tiap request.
// ============================================================

import { google } from "googleapis";
import type { docs_v1 } from "googleapis";
import {
  MEETING_TYPE_LABELS,
  type ComprehensiveRecapOutput,
  type MeetingMetadata,
  type MeetingOutput,
} from "./types";

const SHEET_HEADER_ROW = [
  "Date",
  "Meeting Type",
  "Task",
  "PIC",
  "Timeline",
  "Status",
];

let cachedAuth: InstanceType<typeof google.auth.JWT> | null = null;

/**
 * Resolve service account credentials dari env. Mendukung 2 format:
 *
 *   1. PEM split: GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY (PEM string)
 *   2. JSON paste: GOOGLE_PRIVATE_KEY = isi penuh file service-account.json
 *      (email auto-derive dari field `client_email` di JSON-nya)
 *
 * Format #2 lebih praktis: user tinggal paste file JSON dari Google Cloud
 * tanpa harus extract field manual.
 */
function resolveCredentials(): { email: string; privateKey: string } {
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;
  const envEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;

  if (!rawKey) {
    throw new Error(
      "GOOGLE_PRIVATE_KEY tidak ter-set. Tambah ke environment (lihat .env.example)."
    );
  }

  // Coba parse sebagai service account JSON dulu (lebih friendly)
  const trimmed = rawKey.trim();
  if (trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(
        "GOOGLE_PRIVATE_KEY terlihat seperti JSON tapi gagal di-parse. " +
          "Pastikan paste isi file service-account JSON dengan benar."
      );
    }
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      typeof (parsed as { private_key?: unknown }).private_key !== "string"
    ) {
      throw new Error(
        "GOOGLE_PRIVATE_KEY berupa JSON tapi tidak punya field `private_key`. " +
          "Pastikan ini service account JSON dari Google Cloud."
      );
    }
    const obj = parsed as { private_key: string; client_email?: string };
    const email = envEmail || obj.client_email;
    if (!email) {
      throw new Error(
        "Tidak bisa menentukan service account email. " +
          "Set GOOGLE_SERVICE_ACCOUNT_EMAIL atau pastikan JSON punya field `client_email`."
      );
    }
    return { email, privateKey: obj.private_key };
  }

  // Format #1: PEM string. Vercel & shell escaping menyimpan newline sebagai literal \\n
  if (!envEmail) {
    throw new Error(
      "GOOGLE_SERVICE_ACCOUNT_EMAIL tidak ter-set. Tambah ke environment (lihat .env.example)."
    );
  }
  return { email: envEmail, privateKey: rawKey.replace(/\\n/g, "\n") };
}

function getAuth(): InstanceType<typeof google.auth.JWT> {
  if (cachedAuth) return cachedAuth;

  const { email, privateKey } = resolveCredentials();

  cachedAuth = new google.auth.JWT({
    email,
    key: privateKey,
    scopes: [
      "https://www.googleapis.com/auth/documents",
      "https://www.googleapis.com/auth/spreadsheets",
    ],
  });
  return cachedAuth;
}

/**
 * Public-facing accessor used by other helpers (mis. `tracker.ts`)
 * supaya tidak perlu duplikasi credential logic.
 */
export function getServiceAccountAuth() {
  return getAuth();
}

function formatHumanDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/**
 * Resolve meeting-type id to a human label. Looks up the user-managed list
 * from Settings sheet first, falls back to the built-in defaults, finally
 * to the id itself.
 */
async function resolveMeetingTypeLabel(typeId: string): Promise<string> {
  try {
    const { getMeetingTypes } = await import("./settings");
    const types = await getMeetingTypes();
    const match = types.find((t) => t.id === typeId);
    if (match) return match.label;
  } catch {
    // ignore, fall through
  }
  return MEETING_TYPE_LABELS[typeId] ?? typeId;
}

function formatShortDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Hitung end-of-document index untuk insertAt position.
 * Google Docs API pakai UTF-16 code units, sama dengan JS string indexing.
 */
async function getDocEndIndex(
  docs: docs_v1.Docs,
  documentId: string
): Promise<number> {
  const doc = await docs.documents.get({ documentId });
  const end =
    doc.data.body?.content?.reduce(
      (max, el) => Math.max(max, el.endIndex || 0),
      1
    ) || 1;
  return Math.max(1, end - 1); // Insert sebelum trailing newline final document
}

/**
 * Helper: bangun batchUpdate requests untuk:
 *   1. Insert plain text content.
 *   2. Apply HEADING_2 ke baris pertama (meeting heading).
 *   3. Apply HEADING_3 ke sub-section headers.
 *
 * Range offset dihitung relatif terhadap insertAt position.
 */
function buildDocRequests(
  insertAt: number,
  blocks: Array<{ text: string; style?: "HEADING_2" | "HEADING_3" }>
): docs_v1.Schema$Request[] {
  const requests: docs_v1.Schema$Request[] = [];

  // Step 1: gabung semua text dan insert sekaligus
  let cursor = insertAt;
  const ranges: Array<{
    startIndex: number;
    endIndex: number;
    style: "HEADING_2" | "HEADING_3" | "NORMAL_TEXT";
  }> = [];

  let fullText = "";
  for (const block of blocks) {
    const text = block.text;
    const start = cursor;
    const end = cursor + text.length;
    ranges.push({
      startIndex: start,
      endIndex: end,
      style: block.style ?? "NORMAL_TEXT",
    });
    fullText += text;
    cursor = end;
  }

  requests.push({
    insertText: {
      location: { index: insertAt },
      text: fullText,
    },
  });

  // Step 2: apply paragraph styles per heading range
  for (const r of ranges) {
    if (r.style === "NORMAL_TEXT") continue;
    requests.push({
      updateParagraphStyle: {
        range: { startIndex: r.startIndex, endIndex: r.endIndex },
        paragraphStyle: { namedStyleType: r.style },
        fields: "namedStyleType",
      },
    });
  }

  return requests;
}

/**
 * Render executive outline ke Google Doc shared (untuk leadership).
 * Format: heading meeting, lalu bullet sections progress / priorities / decisions.
 */
export async function appendExecutiveToGoogleDocs(
  data: MeetingOutput,
  metadata: MeetingMetadata
): Promise<void> {
  const { getGoogleDocId } = await import("./settings");
  const docId = await getGoogleDocId();
  if (!docId) {
    throw new Error(
      "Google Doc ID (executive/leadership) belum di-set. Buka tab Preferences → Google Workspace, atau set GOOGLE_DOC_ID di env."
    );
  }

  const auth = getAuth();
  const docs = google.docs({ version: "v1", auth });
  const insertAt = await getDocEndIndex(docs, docId);

  const meetingLabel = await resolveMeetingTypeLabel(metadata.type);
  const dateStr = formatHumanDate(metadata.date);
  const title = metadata.title
    ? `${metadata.title} — ${meetingLabel}`
    : `${meetingLabel} Meeting`;

  const { progress, priorities, decisions } = data.executiveOutline;

  const blocks: Array<{ text: string; style?: "HEADING_2" | "HEADING_3" }> = [
    { text: "\n" },
    { text: `${title} — ${dateStr}\n`, style: "HEADING_2" },
  ];

  if (metadata.participants && metadata.participants.length > 0) {
    blocks.push({
      text: `Peserta: ${metadata.participants.join(", ")}\n`,
    });
  }
  if (metadata.recordingUrl) {
    blocks.push({ text: `Rekaman: ${metadata.recordingUrl}\n` });
  }

  if (progress.length > 0) {
    blocks.push({ text: "\n" }, { text: "Progress\n", style: "HEADING_3" });
    for (const p of progress) blocks.push({ text: `• ${p}\n` });
  }
  if (priorities.length > 0) {
    blocks.push({ text: "\n" }, { text: "Prioritas\n", style: "HEADING_3" });
    for (const p of priorities) blocks.push({ text: `• ${p}\n` });
  }
  if (decisions.length > 0) {
    blocks.push({ text: "\n" }, { text: "Keputusan\n", style: "HEADING_3" });
    for (const d of decisions) blocks.push({ text: `• ${d}\n` });
  }

  if (data.actionItems.length > 0) {
    blocks.push(
      { text: "\n" },
      { text: "Action Items\n", style: "HEADING_3" }
    );
    for (const ai of data.actionItems) {
      blocks.push({
        text: `• [${ai.status}] ${ai.task} — ${ai.pic} — ${ai.timeline}\n`,
      });
    }
  }

  blocks.push({ text: "\n" });

  const requests = buildDocRequests(insertAt, blocks);

  await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: { requests },
  });
}

/**
 * Render internal long-form summary ke Google Doc pribadi (opsional).
 * Kalau GOOGLE_DOC_INTERNAL_ID tidak ter-set, fungsi ini no-op (return false).
 */
export async function appendInternalToGoogleDocs(
  data: MeetingOutput,
  metadata: MeetingMetadata
): Promise<boolean> {
  const { getGoogleDocInternalId } = await import("./settings");
  const docId = await getGoogleDocInternalId();
  if (!docId) return false;

  const auth = getAuth();
  const docs = google.docs({ version: "v1", auth });
  const insertAt = await getDocEndIndex(docs, docId);

  const meetingLabel = await resolveMeetingTypeLabel(metadata.type);
  const dateStr = formatHumanDate(metadata.date);
  const title = metadata.title
    ? `${metadata.title} — ${meetingLabel}`
    : `${meetingLabel} Meeting`;

  const blocks: Array<{ text: string; style?: "HEADING_2" | "HEADING_3" }> = [
    { text: "\n" },
    { text: `${title} — ${dateStr}\n`, style: "HEADING_2" },
  ];
  if (metadata.recordingUrl) {
    blocks.push({ text: `Rekaman: ${metadata.recordingUrl}\n` });
  }
  blocks.push({ text: "\n" }, { text: `${data.internalSummary}\n\n` });

  const requests = buildDocRequests(insertAt, blocks);
  await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: { requests },
  });
  return true;
}

/**
 * Pastikan baris header ada di Sheet1. Idempotent — kalau sudah ada, no-op.
 */
async function ensureSheetHeader(
  sheets: ReturnType<typeof google.sheets>,
  sheetId: string
): Promise<void> {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: "Sheet1!A1:F1",
  });
  const existing = res.data.values?.[0] ?? [];
  const headerMatches =
    existing.length === SHEET_HEADER_ROW.length &&
    existing.every((cell, i) => cell === SHEET_HEADER_ROW[i]);
  if (headerMatches) return;

  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId,
    range: "Sheet1!A1:F1",
    valueInputOption: "RAW",
    requestBody: { values: [SHEET_HEADER_ROW] },
  });
}

/**
 * Append action items sebagai rows baru di Google Sheet.
 * Kolom: Date | Meeting Type | Task | PIC | Timeline | Status
 */
export async function appendActionItemsToGoogleSheets(
  data: MeetingOutput,
  metadata: MeetingMetadata
): Promise<void> {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) {
    throw new Error(
      "GOOGLE_SHEET_ID tidak ter-set. Tambah ke environment (lihat .env.example)."
    );
  }

  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  await ensureSheetHeader(sheets, sheetId);

  if (data.actionItems.length === 0) return;

  const dateStr = formatShortDate(metadata.date);
  const meetingLabel = await resolveMeetingTypeLabel(metadata.type);

  const rows = data.actionItems.map((item) => [
    dateStr,
    meetingLabel,
    item.task,
    item.pic,
    item.timeline,
    item.status,
  ]);

  await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId,
    range: "Sheet1!A:F",
    valueInputOption: "USER_ENTERED",
    requestBody: { values: rows },
  });
}


// ============================================================
// Comprehensive Recap (Mode 3) — Google Workspace sync helpers
// ============================================================

/**
 * Render comprehensive recap → Executive Doc.
 * Format compact: heading, exec summary, decisions, action items.
 * Tujuannya tetap "leadership-friendly" — tidak ke-flooded dengan
 * discussion points panjang (itu masuk Internal Doc).
 */
export async function appendComprehensiveRecapToExecutiveDoc(
  recap: ComprehensiveRecapOutput,
  metadata: MeetingMetadata
): Promise<void> {
  const { getGoogleDocId } = await import("./settings");
  const docId = await getGoogleDocId();
  if (!docId) {
    throw new Error(
      "Google Doc ID (executive) belum di-set. Buka tab Preferences → Google Workspace, atau set GOOGLE_DOC_ID di env."
    );
  }

  const auth = getAuth();
  const docs = google.docs({ version: "v1", auth });
  const insertAt = await getDocEndIndex(docs, docId);

  const meetingLabel = await resolveMeetingTypeLabel(metadata.type);
  const dateStr = formatHumanDate(metadata.date);
  const title = metadata.title
    ? `${metadata.title} — ${meetingLabel}`
    : `${meetingLabel} Meeting`;

  const blocks: Array<{ text: string; style?: "HEADING_2" | "HEADING_3" }> = [
    { text: "\n" },
    { text: `${title} — ${dateStr}\n`, style: "HEADING_2" },
  ];

  if (metadata.participants && metadata.participants.length > 0) {
    blocks.push({ text: `Peserta: ${metadata.participants.join(", ")}\n` });
  }
  if (metadata.recordingUrl) {
    blocks.push({ text: `Rekaman: ${metadata.recordingUrl}\n` });
  }

  // TL;DR
  if (recap.executiveSummary?.trim()) {
    blocks.push(
      { text: "\n" },
      { text: "TL;DR\n", style: "HEADING_3" },
      { text: `${recap.executiveSummary.trim()}\n` }
    );
  }

  // Decisions
  if (recap.decisions.length > 0) {
    blocks.push({ text: "\n" }, { text: "Keputusan\n", style: "HEADING_3" });
    for (const d of recap.decisions) {
      const line = d.rationale
        ? `• ${d.decision} — ${d.rationale}\n`
        : `• ${d.decision}\n`;
      blocks.push({ text: line });
    }
  }

  // Action items
  if (recap.actionItems.length > 0) {
    blocks.push({ text: "\n" }, { text: "Action Items\n", style: "HEADING_3" });
    for (const ai of recap.actionItems) {
      blocks.push({
        text: `• [${ai.status}] ${ai.task} — ${ai.pic} — ${ai.timeline}\n`,
      });
    }
  }

  // Next steps (kalau ada)
  if (recap.nextSteps.length > 0) {
    blocks.push({ text: "\n" }, { text: "Next Steps\n", style: "HEADING_3" });
    for (const ns of recap.nextSteps) {
      const line = ns.when ? `• ${ns.step} (${ns.when})\n` : `• ${ns.step}\n`;
      blocks.push({ text: line });
    }
  }

  blocks.push({ text: "\n" });

  const requests = buildDocRequests(insertAt, blocks);
  await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: { requests },
  });
}

/**
 * Render comprehensive recap → Internal Doc.
 * Format full: semua section termasuk context, discussion points,
 * open questions, risks. Untuk arsip pribadi.
 */
export async function appendComprehensiveRecapToInternalDoc(
  recap: ComprehensiveRecapOutput,
  metadata: MeetingMetadata
): Promise<boolean> {
  const { getGoogleDocInternalId } = await import("./settings");
  const docId = await getGoogleDocInternalId();
  if (!docId) {
    throw new Error(
      "Google Doc ID (internal) belum di-set. Buka tab Preferences → Google Workspace, atau set GOOGLE_DOC_INTERNAL_ID di env."
    );
  }

  const auth = getAuth();
  const docs = google.docs({ version: "v1", auth });
  const insertAt = await getDocEndIndex(docs, docId);

  const meetingLabel = await resolveMeetingTypeLabel(metadata.type);
  const dateStr = formatHumanDate(metadata.date);
  const title = metadata.title
    ? `${metadata.title} — ${meetingLabel}`
    : `${meetingLabel} Meeting`;

  const blocks: Array<{ text: string; style?: "HEADING_2" | "HEADING_3" }> = [
    { text: "\n" },
    { text: `${title} — ${dateStr} (Comprehensive Recap)\n`, style: "HEADING_2" },
  ];

  if (metadata.participants && metadata.participants.length > 0) {
    blocks.push({ text: `Peserta: ${metadata.participants.join(", ")}\n` });
  }
  if (metadata.recordingUrl) {
    blocks.push({ text: `Rekaman: ${metadata.recordingUrl}\n` });
  }

  if (recap.context?.trim()) {
    blocks.push(
      { text: "\n" },
      { text: "Context\n", style: "HEADING_3" },
      { text: `${recap.context.trim()}\n` }
    );
  }

  if (recap.executiveSummary?.trim()) {
    blocks.push(
      { text: "\n" },
      { text: "Executive Summary\n", style: "HEADING_3" },
      { text: `${recap.executiveSummary.trim()}\n` }
    );
  }

  if (recap.discussionPoints.length > 0) {
    blocks.push(
      { text: "\n" },
      { text: "Discussion Points\n", style: "HEADING_3" }
    );
    for (const dp of recap.discussionPoints) {
      blocks.push({ text: `• ${dp.topic}\n` });
      if (dp.summary?.trim()) {
        blocks.push({ text: `   ${dp.summary.trim()}\n` });
      }
    }
  }

  if (recap.decisions.length > 0) {
    blocks.push({ text: "\n" }, { text: "Decisions\n", style: "HEADING_3" });
    for (const d of recap.decisions) {
      const line = d.rationale
        ? `• ${d.decision} — ${d.rationale}\n`
        : `• ${d.decision}\n`;
      blocks.push({ text: line });
    }
  }

  if (recap.actionItems.length > 0) {
    blocks.push({ text: "\n" }, { text: "Action Items\n", style: "HEADING_3" });
    for (const ai of recap.actionItems) {
      blocks.push({
        text: `• [${ai.status}] ${ai.task} — ${ai.pic} — ${ai.timeline}\n`,
      });
    }
  }

  if (recap.openQuestions.length > 0) {
    blocks.push(
      { text: "\n" },
      { text: "Open Questions\n", style: "HEADING_3" }
    );
    for (const q of recap.openQuestions) {
      blocks.push({ text: `• ${q}\n` });
    }
  }

  if (recap.risks.length > 0) {
    blocks.push({ text: "\n" }, { text: "Risks\n", style: "HEADING_3" });
    for (const r of recap.risks) {
      const line = r.mitigation
        ? `• ${r.risk} — Mitigation: ${r.mitigation}\n`
        : `• ${r.risk}\n`;
      blocks.push({ text: line });
    }
  }

  if (recap.nextSteps.length > 0) {
    blocks.push({ text: "\n" }, { text: "Next Steps\n", style: "HEADING_3" });
    for (const ns of recap.nextSteps) {
      const line = ns.when ? `• ${ns.step} (${ns.when})\n` : `• ${ns.step}\n`;
      blocks.push({ text: line });
    }
  }

  blocks.push({ text: "\n" });

  const requests = buildDocRequests(insertAt, blocks);
  await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: { requests },
  });
  return true;
}

/**
 * Append action items dari ComprehensiveRecap ke Sheet1 (legacy tracker).
 * Reuses kolom yang sama dengan flow Post-Meeting.
 */
export async function appendComprehensiveRecapActionItemsToSheet(
  recap: ComprehensiveRecapOutput,
  metadata: MeetingMetadata
): Promise<void> {
  if (recap.actionItems.length === 0) return;

  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) {
    throw new Error(
      "GOOGLE_SHEET_ID tidak ter-set. Tambah ke environment (lihat .env.example)."
    );
  }

  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });
  await ensureSheetHeader(sheets, sheetId);

  const dateStr = formatShortDate(metadata.date);
  const meetingLabel = await resolveMeetingTypeLabel(metadata.type);

  const rows = recap.actionItems.map((item) => [
    dateStr,
    meetingLabel,
    item.task,
    item.pic,
    item.timeline,
    item.status,
  ]);

  await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId,
    range: "Sheet1!A:F",
    valueInputOption: "USER_ENTERED",
    requestBody: { values: rows },
  });
}
