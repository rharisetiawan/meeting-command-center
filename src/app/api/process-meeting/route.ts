import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type {
  MeetingMetadata,
  MeetingType,
  ProcessRequest,
  ProcessResponse,
} from "@/lib/types";
import { MEETING_TYPE_LABELS } from "@/lib/types";
import { getLLMProvider } from "@/lib/llm";
import {
  appendActionItemsToGoogleSheets,
  appendExecutiveToGoogleDocs,
  appendInternalToGoogleDocs,
} from "@/lib/google";

// ============================================================
// POST /api/process-meeting
// 1. Validasi request (transcript + metadata).
// 2. Proses transcript via LLM provider (default: Gemini).
// 3. Sync paralel:
//    - Executive outline → Google Doc shared (untuk Jeremy/JD).
//    - Internal long-form → Google Doc pribadi (opsional).
//    - Action items → Google Sheet tracker.
// 4. Return data + status per service.
// ============================================================

const MAX_TRANSCRIPT_LENGTH = 200_000; // ~50k tokens, masih comfortable di Gemini context

const VALID_MEETING_TYPES: MeetingType[] = Object.keys(
  MEETING_TYPE_LABELS
) as MeetingType[];

function validateMetadata(
  raw: unknown
): { ok: true; metadata: MeetingMetadata } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "metadata is required." };
  }
  const m = raw as Record<string, unknown>;

  const type = m.type;
  if (typeof type !== "string" || !VALID_MEETING_TYPES.includes(type as MeetingType)) {
    return {
      ok: false,
      error: `metadata.type harus salah satu dari: ${VALID_MEETING_TYPES.join(", ")}.`,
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
      type: type as MeetingType,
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

    const metaValidation = validateMetadata(body.metadata);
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

    const [execResult, internalResult, sheetsResult] = await Promise.allSettled([
      appendExecutiveToGoogleDocs(data, metadata),
      appendInternalToGoogleDocs(data, metadata),
      appendActionItemsToGoogleSheets(data, metadata),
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
      // Jangan flip status jadi error kalau executive berhasil — biar UX-nya jelas
      // bahwa shared doc tetap ter-sync.
    }

    if (sheetsResult.status === "rejected") {
      googleSheetsStatus = "error";
      googleSheetsError =
        sheetsResult.reason instanceof Error
          ? sheetsResult.reason.message
          : String(sheetsResult.reason);
      console.error("[API] Sheet sync error:", googleSheetsError);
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
