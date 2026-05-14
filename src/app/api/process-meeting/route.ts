import { NextRequest, NextResponse } from "next/server";
import type { ProcessRequest, ProcessResponse } from "@/lib/types";
import { processTranscript } from "@/lib/anthropic";
import { appendToGoogleDocs, appendToGoogleSheets } from "@/lib/google";

// ============================================================
// POST /api/process-meeting
// 1. Send transcript to Claude for structured extraction
// 2. Sync results to Google Docs & Sheets in parallel
// 3. Return results + sync statuses to the client
// ============================================================

export async function POST(request: NextRequest) {
  try {
    const body: ProcessRequest = await request.json();

    if (!body.transcript || body.transcript.trim().length === 0) {
      return NextResponse.json<ProcessResponse>(
        { success: false, error: "Transcript is required." },
        { status: 400 }
      );
    }

    // ---- Step 1: Process with Claude ----
    let data;
    try {
      data = await processTranscript(body.transcript);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "LLM processing failed.";
      console.error("[API] Claude processing error:", message);
      return NextResponse.json<ProcessResponse>(
        { success: false, error: `LLM Error: ${message}` },
        { status: 500 }
      );
    }

    // ---- Step 2: Sync to Google Workspace (parallel, independent) ----
    let googleDocsStatus: "success" | "error" = "success";
    let googleSheetsStatus: "success" | "error" = "success";

    const [docsResult, sheetsResult] = await Promise.allSettled([
      appendToGoogleDocs(data, body.videoLink),
      appendToGoogleSheets(data),
    ]);

    if (docsResult.status === "rejected") {
      googleDocsStatus = "error";
      console.error(
        "[API] Google Docs sync error:",
        docsResult.reason?.message || docsResult.reason
      );
    }

    if (sheetsResult.status === "rejected") {
      googleSheetsStatus = "error";
      console.error(
        "[API] Google Sheets sync error:",
        sheetsResult.reason?.message || sheetsResult.reason
      );
    }

    // ---- Step 3: Return results ----
    return NextResponse.json<ProcessResponse>({
      success: true,
      data,
      googleDocsStatus,
      googleSheetsStatus,
    });
  } catch (err) {
    console.error("[API] Unexpected error:", err);
    return NextResponse.json<ProcessResponse>(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}
