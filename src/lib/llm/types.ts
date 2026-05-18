// ============================================================
// LLM Provider Abstraction
// Pluggable backend untuk transcript processing.
// ============================================================

import type { MeetingMetadata, MeetingOutput, TrackerItem, WeeklyDigestOutput, WeeklyDigestRequest } from "../types";

export interface LLMProvider {
  /** Display name (mis. "gemini", "claude") — dipakai di logs & error messages. */
  readonly name: string;

  /**
   * Proses transcript meeting jadi structured output (dual: internal + executive).
   * @throws Error kalau API key tidak terkonfigurasi atau response tidak valid.
   */
  processTranscript(
    transcript: string,
    metadata: MeetingMetadata
  ): Promise<MeetingOutput>;

  /**
   * Compose a weekly digest message (English) from a list of tracker items
   * scoped to a week range. Used by the Weekly Digest tab.
   */
  composeWeeklyDigest(
    items: TrackerItem[],
    request: WeeklyDigestRequest
  ): Promise<WeeklyDigestOutput>;
}
