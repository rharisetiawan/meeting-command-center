// ============================================================
// Google Docs & Sheets API Helpers
// Uses Service Account authentication for server-side access
// ============================================================

import { google } from "googleapis";
import type { MeetingOutput } from "./types";

/**
 * Creates an authenticated Google API client using Service Account credentials.
 */
function getAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!email || !rawKey) {
    throw new Error(
      "Google Service Account credentials not configured. Set GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY in .env.local"
    );
  }

  // Handle escaped newlines from environment variables (Vercel stores them as \\n)
  const privateKey = rawKey.replace(/\\n/g, "\n");

  return new google.auth.JWT({
    email,
    key: privateKey,
    scopes: [
      "https://www.googleapis.com/auth/documents",
      "https://www.googleapis.com/auth/spreadsheets",
    ],
  });
}

/**
 * Appends the meeting summary and discussion points to a Google Doc.
 * Content is appended at the end of the document with formatted headings.
 */
export async function appendToGoogleDocs(
  data: MeetingOutput,
  videoLink?: string
): Promise<void> {
  const docId = process.env.GOOGLE_DOC_ID;
  if (!docId) {
    throw new Error("GOOGLE_DOC_ID is not configured. Add it to .env.local");
  }

  const auth = getAuth();
  const docs = google.docs({ version: "v1", auth });

  // Get current document length to know where to insert
  const doc = await docs.documents.get({ documentId: docId });
  const endIndex = doc.data.body?.content?.reduce((max, element) => {
    return Math.max(max, element.endIndex || 0);
  }, 1) || 1;

  const insertAt = endIndex - 1; // Insert before the final newline

  // Build the content to append
  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const divider = "\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";
  const heading = `📋 Meeting Summary — ${today}\n\n`;
  const summary = `Executive Summary\n${data.executiveSummary}\n\n`;
  const discussionHeader = `Key Discussion Points\n`;
  const discussionPoints = data.keyDiscussionPoints
    .map((point, i) => `${i + 1}. ${point}`)
    .join("\n");

  let fullContent = divider + heading + summary + discussionHeader + discussionPoints + "\n";

  if (videoLink) {
    fullContent += `\n🎥 Video Recording: ${videoLink}\n`;
  }

  fullContent += "\n";

  // Build batch update requests
  const requests: Parameters<typeof docs.documents.batchUpdate>[0] extends { requestBody?: infer R } ? NonNullable<R>["requests"] : never = [];

  // Insert the text content
  requests.push({
    insertText: {
      location: { index: insertAt },
      text: fullContent,
    },
  });

  // Apply bold formatting to the heading
  const headingStart = insertAt + divider.length;
  const headingEnd = headingStart + heading.length - 1; // Exclude trailing newline

  requests.push({
    updateTextStyle: {
      range: { startIndex: headingStart, endIndex: headingEnd },
      textStyle: { bold: true, fontSize: { magnitude: 14, unit: "PT" } },
      fields: "bold,fontSize",
    },
  });

  // Apply bold to "Executive Summary" label
  const summaryLabelStart = headingEnd + 1;
  const summaryLabelEnd = summaryLabelStart + "Executive Summary".length;

  requests.push({
    updateTextStyle: {
      range: { startIndex: summaryLabelStart, endIndex: summaryLabelEnd },
      textStyle: { bold: true },
      fields: "bold",
    },
  });

  // Apply bold to "Key Discussion Points" label
  const discussionLabelStart = summaryLabelStart + summary.length;
  const discussionLabelEnd =
    discussionLabelStart + "Key Discussion Points".length;

  requests.push({
    updateTextStyle: {
      range: {
        startIndex: discussionLabelStart,
        endIndex: discussionLabelEnd,
      },
      textStyle: { bold: true },
      fields: "bold",
    },
  });

  await docs.documents.batchUpdate({
    documentId: docId,
    requestBody: { requests },
  });
}

/**
 * Appends action items as new rows to a Google Sheet.
 * Columns: Date | Task | PIC | Timeline
 */
export async function appendToGoogleSheets(
  data: MeetingOutput
): Promise<void> {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) {
    throw new Error(
      "GOOGLE_SHEET_ID is not configured. Add it to .env.local"
    );
  }

  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  const today = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  // Build rows: [Date, Task, PIC, Timeline]
  const rows = data.actionItems.map((item) => [
    today,
    item.task,
    item.pic,
    item.timeline,
  ]);

  await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId,
    range: "Sheet1!A:D",
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: rows,
    },
  });
}
