// ============================================================
// LLM Provider Factory
// Pilih provider berdasarkan env var LLM_PROVIDER.
// Default: gemini. Tambah case baru di sini untuk swap ke Claude/OpenAI dll.
// ============================================================

import { geminiProvider } from "./gemini";
import type { LLMProvider } from "./types";

export type { LLMProvider } from "./types";

export function getLLMProvider(): LLMProvider {
  const name = (process.env.LLM_PROVIDER ?? "gemini").toLowerCase();

  switch (name) {
    case "gemini":
      return geminiProvider;
    default:
      throw new Error(
        `Unknown LLM_PROVIDER "${name}". Supported: "gemini". Tambahkan case baru di src/lib/llm/index.ts kalau mau pakai provider lain.`
      );
  }
}
