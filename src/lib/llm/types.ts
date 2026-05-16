// ============================================================
// LLM Provider Abstraction
// Pluggable backend untuk transcript processing.
// ============================================================

import type { MeetingMetadata, MeetingOutput } from "../types";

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
}
