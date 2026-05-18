import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type {
  MeetingMetadata,
  ProcessRequest,
  ProcessResponse,
} from "@/lib/types";
import { getLLMProvider } from "@/lib/llm";
import {
  appendActionItemsToGoogleSheets,
  appendExecutiveToGoogleDocs,
  appendInternalToGoogleDocs,
} from "@/lib/google";
import { addTrackerItem } from "@/lib/tracker";
import { getMeetingTypes } from "@/lib/settings";

// ============================================================
// POST /api/process-meeting
// 1. Validasi request (transcript + metadata).
// 2. Proses transcript via LLM provider (default: Gemini).
// 3. Sync paralel:
//    - Executive outline → Google Doc shared (untuk Jeremy/JD).
//    - Internal long-form → Google Doc pribadi (opsional).
//    - Action items → Google Sheet "Sheet1" tracker (legacy).
//    - Action items → Google Sheet "Tracker" tab (sumber Weekly Digest).
// 4. Return data + status per service.
// ============================================================

const MAX_TRANSCRIPT_LENGTH = 200_000; // ~50k tokens, masih comfortable di Gemini context

async function getValidMeetingTypeIds(): Promise<string[]> {
  try {
    const types = await getMeetingTypes();
    return types.map((t) => t.id);
  } catch {
    // If settings sheet read fails, fall back to built-in defaults so the
    // endpoint still works.
    return ["jeremy_jd", "melvil", "ampm", "internal", "other"];
  }
}

function validateMetadataShape(
  raw: unknown,
  validTypes: string[]
): { ok: true; metadata: MeetingMetadata } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "metadata is required." };
  }
  const m = raw as Record<string, unknown>;

  const type = m.type;
  if (typeof type !== "string" || !validTypes.includes(type)) {
    return {
      ok: false,
      error: `metadata.type harus salah satu dari: ${validTypes.join(", ")}.`,
    };
  }

  const date = m.date;
  if (typeof date !== "string" || date.length === 0) {
    return { ok: false, error: "metadata.date wajib (ISO date string)." };
  }

  const title = typeof m.title === "string" ? m.title : undefined;

  let participants: string[] | undefined;
  if (m.participants !== undefined) {
    if (
      !Array.isArray(m.participants) ||
      !m.participants.every((p): p is string => typeof p === "string")
    ) {
      return {
        ok: false,
        error: "metadata.participants harus array of string.",
      };
    }
    participants = m.participants.map((p) => p.trim()).filter(Boolean);
  }

  let recordingUrl: string | undefined;
  if (m.recordingUrl !== undefined && m.recordingUrl !== "") {
    if (typeof m.recordingUrl !== "string") {
      return { ok: false, error: "metadata.recordingUrl harus string." };
    }
    try {
      new URL(m.recordingUrl);
    } catch {
      return {
        ok: false,
        error: "metadata.recordingUrl bukan URL valid.",
      };
    }
    recordingUrl = m.recordingUrl;
  }

  return {
    ok: true,
    metadata: {
      type,
      title,
      date,
      participants,
      recordingUrl,
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<ProcessRequest>;

    if (!body.transcript || body.transcript.trim().length === 0) {
      return NextResponse.json<ProcessResponse>(
        { success: false, error: "Transcript wajib diisi." },
        { status: 400 }
      );
    }

    if (body.transcript.length > MAX_TRANSCRIPT_LENGTH) {
      return NextResponse.json<ProcessResponse>(
        {
          success: false,
          error: `Transcript terlalu panjang (max ${MAX_TRANSCRIPT_LENGTH} karakter, saat ini ${body.transcript.length}).`,
        },
        { status: 413 }
      );
    }

    const validTypes = await getValidMeetingTypeIds();
    const metaValidation = validateMetadataShape(body.metadata, validTypes);
    if (!metaValidation.ok) {
      return NextResponse.json<ProcessResponse>(
        { success: false, error: metaValidation.error },
        { status: 400 }
      );
    }
    const metadata = metaValidation.metadata;

    // ---- Step 1: Proses via LLM ----
    const provider = getLLMProvider();
    let data;
    try {
      data = await provider.processTranscript(
        body.transcript.trim(),
        metadata
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "LLM processing failed.";
      console.error(`[API] ${provider.name} processing error:`, message);
      return NextResponse.json<ProcessResponse>(
        { success: false, error: `LLM Error: ${message}` },
        { status: 500 }
      );
    }

    // ---- Step 2: Sync paralel ke Google Workspace ----
    let googleDocsStatus: "success" | "error" = "success";
    let googleSheetsStatus: "success" | "error" = "success";
    let googleDocsError: string | undefined;
    let googleSheetsError: string | undefined;

    // Source string yang dipakai untuk row Tracker — biar Weekly Digest
    // bisa trace asal-usul item.
    const trackerSource = `Meeting ${metadata.type} ${metadata.date}`;

    // Bangun job append ke Tracker (1 row per action item).
    const trackerJobs = data.actionItems.map((ai) =>
      addTrackerItem({
        topic: ai.task,
        // Map ActionItemStatus → TrackerStatus
        status:
          ai.status === "Done"
            ? "Done"
            : ai.status === "In Progress"
              ? "In Progress"
              : ai.status === "Blocked"
                ? "Blocked"
                : "To Discuss",
        priority: "Medium",
        stakeholder: ai.pic,
        source: trackerSource,
        nextAction: ai.timeline ? `Timeline: ${ai.timeline}` : undefined,
      }).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[API] Tracker append error:", msg);
        // Tidak throw — biarkan Promise.allSettled lain tetap jalan.
        return null;
      })
    );

    const [execResult, internalResult, sheetsResult, ...trackerResults] =
      await Promise.allSettled([
        appendExecutiveToGoogleDocs(data, metadata),
        appendInternalToGoogleDocs(data, metadata),
        appendActionItemsToGoogleSheets(data, metadata),
        ...trackerJobs,
      ]);

    if (execResult.status === "rejected") {
      googleDocsStatus = "error";
      googleDocsError =
        execResult.reason instanceof Error
          ? execResult.reason.message
          : String(execResult.reason);
      console.error("[API] Executive Doc sync error:", googleDocsError);
    }

    // Internal doc gagal tidak diangkat ke "googleDocsStatus" karena opsional,
    // tapi tetap kita log dan ekspos kalau ada error.
    if (internalResult.status === "rejected") {
      const msg =
        internalResult.reason instanceof Error
          ? internalResult.reason.message
          : String(internalResult.reason);
      console.error("[API] Internal Doc sync error:", msg);
      // Append ke googleDocsError supaya client tahu
      googleDocsError = googleDocsError
        ? `${googleDocsError}; Internal doc: ${msg}`
        : `Internal doc: ${msg}`;
    }

    if (sheetsResult.status === "rejected") {
      googleSheetsStatus = "error";
      googleSheetsError =
        sheetsResult.reason instanceof Error
          ? sheetsResult.reason.message
          : String(sheetsResult.reason);
      console.error("[API] Sheet sync error:", googleSheetsError);
    }

    // Tracker append errors: aggregate count for the response. Tidak diangkat
    // ke googleSheetsStatus utama karena legacy Sheet1 tracker tetap primary.
    const trackerFailed = trackerResults.filter(
      (r) => r.status === "rejected" || (r.status === "fulfilled" && r.value === null)
    ).length;
    if (trackerFailed > 0) {
      const note = `Tracker tab: ${trackerFailed} of ${trackerJobs.length} action items gagal di-sync. Cek kolom Logs Vercel.`;
      googleSheetsError = googleSheetsError
        ? `${googleSheetsError}; ${note}`
        : note;
    }

    return NextResponse.json<ProcessResponse>({
      success: true,
      data,
      googleDocsStatus,
      googleSheetsStatus,
      googleDocsError,
      googleSheetsError,
    });
  } catch (err) {
    console.error("[API] Unexpected error:", err);
    const message = err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json<ProcessResponse>(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
