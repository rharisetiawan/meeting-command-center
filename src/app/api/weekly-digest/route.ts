// ============================================================
// POST /api/weekly-digest
// 1. Read tracker items from Google Sheet (Tracker tab).
// 2. Filter by week range based on lastUpdated (and include any items
//    that are still open / pending so Jeremy sees the full picture).
// 3. Send filtered list to LLM to compose the digest in English.
// 4. Return structured digest + plain-text rendering for copy-paste.
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { listTrackerItems } from "@/lib/tracker";
import { getLLMProvider } from "@/lib/llm";
import type {
  TrackerItem,
  WeeklyDigestRequest,
  WeeklyDigestResponse,
} from "@/lib/types";

function isValidIsoDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/**
 * Decide which items are relevant for this week's digest.
 *
 * Strategy: include any item that is either
 *   - updated within [weekStart, weekEnd] (active this week), OR
 *   - still open (status != Done) regardless of lastUpdated, because
 *     Jeremy needs to see the full backlog of pending things, not just
 *     what was touched this week. We do tag them differently so the LLM
 *     can decide where they belong (Up Next vs Blocked vs In Progress).
 */
function filterItemsForWeek(
  items: TrackerItem[],
  weekStart: string,
  weekEnd: string
): TrackerItem[] {
  return items.filter((item) => {
    const inWindow =
      item.lastUpdated >= weekStart && item.lastUpdated <= weekEnd;
    const stillOpen = item.status !== "Done";
    return inWindow || stillOpen;
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<WeeklyDigestRequest>;

    if (!isValidIsoDate(body.weekStart)) {
      return NextResponse.json<WeeklyDigestResponse>(
        { success: false, error: "weekStart must be a YYYY-MM-DD date." },
        { status: 400 }
      );
    }
    if (!isValidIsoDate(body.weekEnd)) {
      return NextResponse.json<WeeklyDigestResponse>(
        { success: false, error: "weekEnd must be a YYYY-MM-DD date." },
        { status: 400 }
      );
    }
    if (body.weekStart > body.weekEnd) {
      return NextResponse.json<WeeklyDigestResponse>(
        { success: false, error: "weekStart must be <= weekEnd." },
        { status: 400 }
      );
    }

    let items: TrackerItem[];
    try {
      items = await listTrackerItems();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to read tracker.";
      console.error("[weekly-digest] tracker read error:", message);
      return NextResponse.json<WeeklyDigestResponse>(
        { success: false, error: `Tracker read error: ${message}` },
        { status: 500 }
      );
    }

    const filtered = filterItemsForWeek(items, body.weekStart, body.weekEnd);

    if (filtered.length === 0) {
      return NextResponse.json<WeeklyDigestResponse>(
        {
          success: false,
          error:
            "No tracker items in scope. Add some items in the Weekly Digest tab first.",
        },
        { status: 400 }
      );
    }

    const provider = getLLMProvider();
    const digest = await provider.composeWeeklyDigest(filtered, {
      weekStart: body.weekStart,
      weekEnd: body.weekEnd,
      focusAreas: body.focusAreas,
      extraContext: body.extraContext,
    });

    return NextResponse.json<WeeklyDigestResponse>({
      success: true,
      data: digest,
      itemsConsidered: filtered.length,
    });
  } catch (err) {
    console.error("[weekly-digest] unexpected error:", err);
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json<WeeklyDigestResponse>(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
