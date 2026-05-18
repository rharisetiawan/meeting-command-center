// ============================================================
// POST /api/comprehensive-recap/sync
// Step 2 dari Mode 3: user sudah review/edit recap, sekarang pilih
// tujuan sync. Setiap target independent → kalau salah satu gagal,
// yang lain tetap jalan (Promise.allSettled).
//
// Body:
//   {
//     recap: ComprehensiveRecapOutput  (boleh sudah di-edit user),
//     metadata: MeetingMetadata,
//     targets: { toExecDoc, toInternalDoc, toSheet, toTracker }  (booleans)
//   }
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  appendComprehensiveRecapActionItemsToSheet,
  appendComprehensiveRecapToExecutiveDoc,
  appendComprehensiveRecapToInternalDoc,
} from "@/lib/google";
import { addTrackerItem } from "@/lib/tracker";
import { getMeetingTypes } from "@/lib/settings";
import {
  ACTION_ITEM_STATUSES,
  type ActionItem,
  type ActionItemStatus,
  type ComprehensiveRecapOutput,
  type ComprehensiveRecapSyncRequest,
  type ComprehensiveRecapSyncResponse,
  type ComprehensiveRecapSyncTargets,
  type MeetingMetadata,
} from "@/lib/types";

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
    return { ok: false, error: "metadata.date wajib." };
  }
  const title = typeof m.title === "string" ? m.title : undefined;
  let participants: string[] | undefined;
  if (m.participants !== undefined) {
    if (
      !Array.isArray(m.participants) ||
      !m.participants.every((p): p is string => typeof p === "string")
    ) {
      return { ok: false, error: "metadata.participants harus array string." };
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

/**
 * Validasi recap shape — penting karena setelah user edit di UI, kita tidak
 * bisa percaya begitu saja. Setiap field di-cek tipenya, dan untuk
 * actionItems statusnya harus valid enum.
 */
function validateRecap(
  raw: unknown
): { ok: true; recap: ComprehensiveRecapOutput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "recap object is required." };
  }
  const r = raw as Record<string, unknown>;
  if (typeof r.context !== "string") {
    return { ok: false, error: "recap.context must be string." };
  }
  if (typeof r.executiveSummary !== "string") {
    return { ok: false, error: "recap.executiveSummary must be string." };
  }
  if (
    !Array.isArray(r.discussionPoints) ||
    !r.discussionPoints.every((dp) => {
      const x = dp as Record<string, unknown>;
      return typeof x?.topic === "string" && typeof x?.summary === "string";
    })
  ) {
    return { ok: false, error: "recap.discussionPoints invalid." };
  }
  if (
    !Array.isArray(r.decisions) ||
    !r.decisions.every((d) => {
      const x = d as Record<string, unknown>;
      return (
        typeof x?.decision === "string" &&
        (x?.rationale === undefined || typeof x.rationale === "string")
      );
    })
  ) {
    return { ok: false, error: "recap.decisions invalid." };
  }
  if (
    !Array.isArray(r.actionItems) ||
    !r.actionItems.every((a) => {
      const x = a as Record<string, unknown>;
      return (
        typeof x?.task === "string" &&
        typeof x?.pic === "string" &&
        typeof x?.timeline === "string" &&
        typeof x?.status === "string" &&
        ACTION_ITEM_STATUSES.includes(x.status as ActionItemStatus)
      );
    })
  ) {
    return { ok: false, error: "recap.actionItems invalid." };
  }
  if (
    !Array.isArray(r.openQuestions) ||
    !r.openQuestions.every((q) => typeof q === "string")
  ) {
    return { ok: false, error: "recap.openQuestions invalid." };
  }
  if (
    !Array.isArray(r.risks) ||
    !r.risks.every((rk) => {
      const x = rk as Record<string, unknown>;
      return (
        typeof x?.risk === "string" &&
        (x?.mitigation === undefined || typeof x.mitigation === "string")
      );
    })
  ) {
    return { ok: false, error: "recap.risks invalid." };
  }
  if (
    !Array.isArray(r.nextSteps) ||
    !r.nextSteps.every((n) => {
      const x = n as Record<string, unknown>;
      return (
        typeof x?.step === "string" &&
        (x?.when === undefined || typeof x.when === "string")
      );
    })
  ) {
    return { ok: false, error: "recap.nextSteps invalid." };
  }
  return { ok: true, recap: raw as ComprehensiveRecapOutput };
}

function validateTargets(
  raw: unknown
): { ok: true; targets: ComprehensiveRecapSyncTargets } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "targets object is required." };
  }
  const t = raw as Record<string, unknown>;
  const keys: (keyof ComprehensiveRecapSyncTargets)[] = [
    "toExecDoc",
    "toInternalDoc",
    "toSheet",
    "toTracker",
  ];
  for (const k of keys) {
    if (typeof t[k] !== "boolean") {
      return { ok: false, error: `targets.${k} must be boolean.` };
    }
  }
  return {
    ok: true,
    targets: {
      toExecDoc: t.toExecDoc as boolean,
      toInternalDoc: t.toInternalDoc as boolean,
      toSheet: t.toSheet as boolean,
      toTracker: t.toTracker as boolean,
    },
  };
}

function trackerStatusFromActionItem(
  ai: ActionItem
): "Done" | "In Progress" | "Blocked" | "To Discuss" {
  if (ai.status === "Done") return "Done";
  if (ai.status === "In Progress") return "In Progress";
  if (ai.status === "Blocked") return "Blocked";
  return "To Discuss";
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<ComprehensiveRecapSyncRequest>;

    const validTypes = await getValidMeetingTypeIds();
    const metaCheck = validateMetadata(body.metadata, validTypes);
    if (!metaCheck.ok) {
      return NextResponse.json<ComprehensiveRecapSyncResponse>(
        { success: false, error: metaCheck.error },
        { status: 400 }
      );
    }
    const recapCheck = validateRecap(body.recap);
    if (!recapCheck.ok) {
      return NextResponse.json<ComprehensiveRecapSyncResponse>(
        { success: false, error: recapCheck.error },
        { status: 400 }
      );
    }
    const targetsCheck = validateTargets(body.targets);
    if (!targetsCheck.ok) {
      return NextResponse.json<ComprehensiveRecapSyncResponse>(
        { success: false, error: targetsCheck.error },
        { status: 400 }
      );
    }

    const { metadata } = metaCheck;
    const { recap } = recapCheck;
    const { targets } = targetsCheck;

    if (
      !targets.toExecDoc &&
      !targets.toInternalDoc &&
      !targets.toSheet &&
      !targets.toTracker
    ) {
      return NextResponse.json<ComprehensiveRecapSyncResponse>(
        {
          success: false,
          error:
            "Pilih minimal 1 tujuan sync (Executive Doc / Internal Doc / Sheet / Tracker).",
        },
        { status: 400 }
      );
    }

    const results: ComprehensiveRecapSyncResponse["results"] = {
      execDoc: targets.toExecDoc ? "synced" : "skipped",
      internalDoc: targets.toInternalDoc ? "synced" : "skipped",
      sheet: targets.toSheet ? "synced" : "skipped",
      tracker: targets.toTracker ? "synced" : "skipped",
    };
    const errors: NonNullable<ComprehensiveRecapSyncResponse["errors"]> = {};

    // Each target runs as its own promise so failures don't cascade.
    const trackerSource = `Recap ${metadata.type} ${metadata.date}`;

    const trackerJobs = targets.toTracker
      ? recap.actionItems.map((ai) =>
          addTrackerItem({
            topic: ai.task,
            status: trackerStatusFromActionItem(ai),
            priority: "Medium",
            stakeholder: ai.pic,
            source: trackerSource,
            nextAction: ai.timeline ? `Timeline: ${ai.timeline}` : undefined,
          }).catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            console.error("[comprehensive-recap/sync] tracker append error:", msg);
            return null; // count below
          })
        )
      : [];

    const [execDocResult, internalDocResult, sheetResult, ...trackerResults] =
      await Promise.allSettled([
        targets.toExecDoc
          ? appendComprehensiveRecapToExecutiveDoc(recap, metadata)
          : Promise.resolve(),
        targets.toInternalDoc
          ? appendComprehensiveRecapToInternalDoc(recap, metadata)
          : Promise.resolve(),
        targets.toSheet
          ? appendComprehensiveRecapActionItemsToSheet(recap, metadata)
          : Promise.resolve(),
        ...trackerJobs,
      ]);

    if (targets.toExecDoc && execDocResult.status === "rejected") {
      results.execDoc = "error";
      const reason = execDocResult.reason;
      errors.toExecDoc =
        reason instanceof Error ? reason.message : String(reason);
      console.error("[comprehensive-recap/sync] execDoc error:", errors.toExecDoc);
    }
    if (targets.toInternalDoc && internalDocResult.status === "rejected") {
      results.internalDoc = "error";
      const reason = internalDocResult.reason;
      errors.toInternalDoc =
        reason instanceof Error ? reason.message : String(reason);
      console.error(
        "[comprehensive-recap/sync] internalDoc error:",
        errors.toInternalDoc
      );
    }
    if (targets.toSheet && sheetResult.status === "rejected") {
      results.sheet = "error";
      const reason = sheetResult.reason;
      errors.toSheet =
        reason instanceof Error ? reason.message : String(reason);
      console.error("[comprehensive-recap/sync] sheet error:", errors.toSheet);
    }

    let trackerItemsAdded = 0;
    if (targets.toTracker) {
      const failedTracker = trackerResults.filter(
        (r) =>
          r.status === "rejected" || (r.status === "fulfilled" && r.value === null)
      ).length;
      const succeededTracker = trackerResults.length - failedTracker;
      trackerItemsAdded = succeededTracker;
      if (trackerJobs.length === 0) {
        // Tracker dipilih tapi tidak ada action item di recap → laporkan jujur.
        results.tracker = "skipped";
      } else if (failedTracker === trackerJobs.length) {
        results.tracker = "error";
        errors.toTracker = `All ${trackerJobs.length} tracker append calls failed. Check logs.`;
      } else if (failedTracker > 0) {
        results.tracker = "error";
        errors.toTracker = `${failedTracker} of ${trackerJobs.length} tracker rows failed.`;
      }
    }

    return NextResponse.json<ComprehensiveRecapSyncResponse>({
      success: true,
      results,
      errors: Object.keys(errors).length ? errors : undefined,
      trackerItemsAdded,
    });
  } catch (err) {
    console.error("[comprehensive-recap/sync] unexpected error:", err);
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json<ComprehensiveRecapSyncResponse>(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
