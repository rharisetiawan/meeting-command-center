// ============================================================
// LLM Provider Abstraction
// Pluggable backend untuk transcript processing.
// ============================================================

import type {
  ComprehensiveRecapOutput,
  MeetingMetadata,
  MeetingOutput,
  TrackerItem,
  WeeklyDigestOutput,
  WeeklyDigestRequest,
} from "../types";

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

  /**
   * Generate a comprehensive recap (Mode 3 — Hybrid 2-step). Returns a
   * richer structure than `processTranscript`, including discussion points,
   * decisions with rationale, open questions, risks, and next steps.
   * Output goes to the UI for user review/edit before being synced.
   */
  generateComprehensiveRecap(
    transcript: string,
    metadata: MeetingMetadata,
    extraContext?: string
  ): Promise<ComprehensiveRecapOutput>;
}
