"use client";

import { useEffect, useState, useCallback } from "react";
import type {
  MeetingTypeEntry,
  PreferencesGetResponse,
} from "@/lib/types";

const FALLBACK_TYPES: MeetingTypeEntry[] = [
  { id: "jeremy_jd", label: "Jeremy + JD" },
  { id: "melvil", label: "Melvil (Team Lead)" },
  { id: "ampm", label: "AMPM" },
  { id: "internal", label: "Internal" },
  { id: "other", label: "Other" },
];

interface UseMeetingTypesResult {
  meetingTypes: MeetingTypeEntry[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Fetches meeting types from /api/preferences.
 * Falls back to a hard-coded list while loading or on error so the
 * UI is never empty.
 */
export function useMeetingTypes(): UseMeetingTypesResult {
  const [meetingTypes, setMeetingTypes] =
    useState<MeetingTypeEntry[]>(FALLBACK_TYPES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/preferences", { method: "GET" });
      const json = (await res.json()) as PreferencesGetResponse;
      if (!res.ok || !json.success || !json.meetingTypes) {
        setError(json.error || "Failed to load meeting types.");
        return;
      }
      setMeetingTypes(
        json.meetingTypes.length > 0 ? json.meetingTypes : FALLBACK_TYPES
      );
    } catch {
      setError("Network error loading preferences.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  return { meetingTypes, loading, error, reload };
}
