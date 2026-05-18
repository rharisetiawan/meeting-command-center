// ============================================================
// /api/tracker — list + add tracker items.
// GET  → return all tracker rows from the Tracker tab.
// POST → append a new tracker row.
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { addTrackerItem, listTrackerItems } from "@/lib/tracker";
import {
  TRACKER_PRIORITIES,
  TRACKER_STATUSES,
  type TrackerAddRequest,
  type TrackerAddResponse,
  type TrackerListResponse,
  type TrackerPriority,
  type TrackerStatus,
} from "@/lib/types";

export async function GET() {
  try {
    const items = await listTrackerItems();
    return NextResponse.json<TrackerListResponse>({ success: true, items });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    console.error("[tracker GET] error:", message);
    return NextResponse.json<TrackerListResponse>(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<TrackerAddRequest>;

    if (!body.topic || typeof body.topic !== "string" || !body.topic.trim()) {
      return NextResponse.json<TrackerAddResponse>(
        { success: false, error: "topic is required." },
        { status: 400 }
      );
    }

    let status: TrackerStatus | undefined;
    if (body.status !== undefined) {
      if (!TRACKER_STATUSES.includes(body.status as TrackerStatus)) {
        return NextResponse.json<TrackerAddResponse>(
          {
            success: false,
            error: `status must be one of: ${TRACKER_STATUSES.join(", ")}.`,
          },
          { status: 400 }
        );
      }
      status = body.status as TrackerStatus;
    }

    let priority: TrackerPriority | undefined;
    if (body.priority !== undefined) {
      if (!TRACKER_PRIORITIES.includes(body.priority as TrackerPriority)) {
        return NextResponse.json<TrackerAddResponse>(
          {
            success: false,
            error: `priority must be one of: ${TRACKER_PRIORITIES.join(", ")}.`,
          },
          { status: 400 }
        );
      }
      priority = body.priority as TrackerPriority;
    }

    const item = await addTrackerItem({
      topic: body.topic,
      status,
      priority,
      stakeholder: body.stakeholder,
      source: body.source,
      nextAction: body.nextAction,
      notes: body.notes,
    });

    return NextResponse.json<TrackerAddResponse>({ success: true, item });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    console.error("[tracker POST] error:", message);
    return NextResponse.json<TrackerAddResponse>(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
