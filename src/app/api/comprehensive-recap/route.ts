// ============================================================
// POST /api/comprehensive-recap
// Step 1 dari Mode 3 (Hybrid API + Manual 2-step):
//   - Validasi transcript + metadata.
//   - Panggil LLM untuk generate ComprehensiveRecap (richer dari Mode 2).
//   - Return JSON ke UI untuk user review/edit.
//
// Step 2 (sync) ada di /api/comprehensive-recap/sync — TIDAK auto-sync di sini.
// Itu poin utama Mode 3: user harus eksplisit pilih tujuan setelah review.
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getLLMProvider } from "@/lib/llm";
import { getMeetingTypes } from "@/lib/settings";
import type {
  ComprehensiveRecapRequest,
  ComprehensiveRecapResponse,
  MeetingMetadata,
} from "@/lib/types";

const MAX_TRANSCRIPT_LENGTH = 200_000;
const MAX_EXTRA_CONTEXT_LENGTH = 5_000;

async function getValidMeetingTypeIds(): Promise<string[]> {
  try {
    const types = await getMeetingTypes();
    return types.map((t) => t.id);
  } catch {
    return ["jeremy_jd", "melvil", "ampm", "internal", "other"];
  }
}

function validateMetadata(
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
      return { ok: false, error: "metadata.recordingUrl bukan URL valid." };
    }
    recordingUrl = m.recordingUrl;
  }

  return {
    ok: true,
    metadata: { type, title, date, participants, recordingUrl },
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<ComprehensiveRecapRequest>;

    if (!body.transcript || body.transcript.trim().length === 0) {
      return NextResponse.json<ComprehensiveRecapResponse>(
        { success: false, error: "Transcript wajib diisi." },
        { status: 400 }
      );
    }
    if (body.transcript.length > MAX_TRANSCRIPT_LENGTH) {
      return NextResponse.json<ComprehensiveRecapResponse>(
        {
          success: false,
          error: `Transcript terlalu panjang (max ${MAX_TRANSCRIPT_LENGTH} karakter, saat ini ${body.transcript.length}).`,
        },
        { status: 413 }
      );
    }

    if (
      body.extraContext !== undefined &&
      typeof body.extraContext !== "string"
    ) {
      return NextResponse.json<ComprehensiveRecapResponse>(
        { success: false, error: "extraContext harus string." },
        { status: 400 }
      );
    }
    if (
      typeof body.extraContext === "string" &&
      body.extraContext.length > MAX_EXTRA_CONTEXT_LENGTH
    ) {
      return NextResponse.json<ComprehensiveRecapResponse>(
        {
          success: false,
          error: `extraContext terlalu panjang (max ${MAX_EXTRA_CONTEXT_LENGTH} karakter).`,
        },
        { status: 400 }
      );
    }

    const validTypes = await getValidMeetingTypeIds();
    const metaCheck = validateMetadata(body.metadata, validTypes);
    if (!metaCheck.ok) {
      return NextResponse.json<ComprehensiveRecapResponse>(
        { success: false, error: metaCheck.error },
        { status: 400 }
      );
    }

    const provider = getLLMProvider();
    const recap = await provider.generateComprehensiveRecap(
      body.transcript.trim(),
      metaCheck.metadata,
      body.extraContext?.trim() || undefined
    );

    return NextResponse.json<ComprehensiveRecapResponse>({
      success: true,
      data: recap,
    });
  } catch (err) {
    console.error("[comprehensive-recap] error:", err);
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json<ComprehensiveRecapResponse>(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
