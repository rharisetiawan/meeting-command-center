// ============================================================
// Gemini LLM Provider
// Pakai Google GenAI SDK (@google/genai) dengan structured output
// via responseJsonSchema biar JSON-nya dijamin valid.
// ============================================================

import { GoogleGenAI, Type } from "@google/genai";
import type { LLMProvider } from "./types";
import {
  ACTION_ITEM_STATUSES,
  MEETING_TYPE_LABELS,
  type ActionItemStatus,
  type MeetingMetadata,
  type MeetingOutput,
} from "../types";

const DEFAULT_MODEL = "gemini-2.5-flash";

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    internalSummary: {
      type: Type.STRING,
      description:
        "Long-form markdown summary (catatan pribadi yang detail). Tulis dalam Bahasa Indonesia, gunakan section headings (## Context, ## Diskusi, ## Keputusan, ## Notes). Sertakan detail penting, argumen, dan konteks yang berguna untuk evaluasi diri.",
    },
    executiveOutline: {
      type: Type.OBJECT,
      description:
        "Versi scannable bullet outline untuk dibagikan ke leadership. Pendek, profesional, tanpa narasi panjang.",
      properties: {
        progress: {
          type: Type.ARRAY,
          description:
            "List apa yang sedang dikerjakan saat ini. Bullet pendek, satu baris per item, dalam Bahasa Indonesia.",
          items: { type: Type.STRING },
        },
        priorities: {
          type: Type.ARRAY,
          description:
            "Urutan prioritas kerja minggu ini / sprint ini. Bullet pendek dalam Bahasa Indonesia.",
          items: { type: Type.STRING },
        },
        decisions: {
          type: Type.ARRAY,
          description:
            "Keputusan yang sudah disepakati di meeting. Bullet pendek, factual, dalam Bahasa Indonesia.",
          items: { type: Type.STRING },
        },
      },
      required: ["progress", "priorities", "decisions"],
    },
    actionItems: {
      type: Type.ARRAY,
      description:
        "Semua action items yang muncul di meeting. Kalau person tidak disebut, pakai 'Team' atau 'TBD'.",
      items: {
        type: Type.OBJECT,
        properties: {
          task: {
            type: Type.STRING,
            description: "Deskripsi task yang jelas dan actionable.",
          },
          pic: {
            type: Type.STRING,
            description:
              "Nama Person In Charge. Pakai 'Team' atau 'TBD' kalau tidak disebut.",
          },
          timeline: {
            type: Type.STRING,
            description:
              "Deadline atau timeline. Kalau tidak disebut, infer reasonable mis. 'Minggu ini', 'Sprint berikutnya'.",
          },
          status: {
            type: Type.STRING,
            enum: ACTION_ITEM_STATUSES as unknown as string[],
            description:
              "Status awal action item. Default 'Pending' kecuali transkrip menunjukkan sudah In Progress / Done / Blocked.",
          },
        },
        required: ["task", "pic", "timeline", "status"],
      },
    },
  },
  required: ["internalSummary", "executiveOutline", "actionItems"],
};

function buildSystemPrompt(metadata: MeetingMetadata): string {
  const typeLabel = MEETING_TYPE_LABELS[metadata.type] ?? "Meeting";
  const participants =
    metadata.participants && metadata.participants.length > 0
      ? metadata.participants.join(", ")
      : "(tidak disebutkan)";

  return `Anda adalah senior meeting analyst untuk tim internal. Tugas Anda menganalisis transkrip meeting mentah dan menghasilkan DUA output sekaligus:

1. **internalSummary** — Catatan pribadi long-form dalam Markdown (Bahasa Indonesia). Detail, ada konteks, ada argumen-argumen penting. Format dengan headings ## Context, ## Diskusi, ## Keputusan, ## Notes. Ini untuk arsip pribadi user, bukan untuk dibagikan.

2. **executiveOutline** — Versi scannable untuk leadership (Jeremy & JD). HARUS:
   - Bullet-style, satu kalimat pendek per item.
   - Tanpa narasi panjang, tanpa konteks berlebihan.
   - 3 section: \`progress\` (apa yang sedang dikerjakan), \`priorities\` (urutan prioritas), \`decisions\` (keputusan).
   - Profesional, factual, dalam Bahasa Indonesia.

3. **actionItems** — Semua action items dengan status awal (default 'Pending').

Konteks meeting ini:
- Tipe: ${typeLabel}
- Tanggal: ${metadata.date}
- Peserta: ${participants}
${metadata.title ? `- Judul: ${metadata.title}` : ""}

Aturan keras:
- Output HARUS valid JSON sesuai schema.
- Bahasa: Indonesia (kecuali nama orang/term teknis).
- Jangan invent informasi yang tidak ada di transkrip.
- Kalau transkrip terlalu pendek/tidak jelas, tetap return struktur lengkap dengan array kosong atau placeholder reasonable.`;
}

function validateOutput(data: unknown): MeetingOutput {
  if (!data || typeof data !== "object") {
    throw new Error("Gemini response is not an object.");
  }
  const obj = data as Record<string, unknown>;
  if (typeof obj.internalSummary !== "string") {
    throw new Error("Gemini response missing internalSummary string.");
  }
  const outline = obj.executiveOutline as Record<string, unknown> | undefined;
  if (
    !outline ||
    !Array.isArray(outline.progress) ||
    !Array.isArray(outline.priorities) ||
    !Array.isArray(outline.decisions)
  ) {
    throw new Error("Gemini response has invalid executiveOutline.");
  }
  if (!Array.isArray(obj.actionItems)) {
    throw new Error("Gemini response missing actionItems array.");
  }
  for (const raw of obj.actionItems) {
    const item = raw as Record<string, unknown>;
    if (
      typeof item.task !== "string" ||
      typeof item.pic !== "string" ||
      typeof item.timeline !== "string" ||
      typeof item.status !== "string" ||
      !ACTION_ITEM_STATUSES.includes(item.status as ActionItemStatus)
    ) {
      throw new Error("Gemini response has invalid action item.");
    }
  }
  return data as MeetingOutput;
}

let cachedClient: GoogleGenAI | null = null;

function getClient(apiKey: string): GoogleGenAI {
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
}

export const geminiProvider: LLMProvider = {
  name: "gemini",

  async processTranscript(
    transcript: string,
    metadata: MeetingMetadata
  ): Promise<MeetingOutput> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY is not configured. Add it to your environment (lihat .env.example)."
      );
    }

    const model = process.env.GEMINI_MODEL ?? DEFAULT_MODEL;
    const ai = getClient(apiKey);

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Analisis transkrip meeting berikut dan kembalikan JSON sesuai schema yang sudah didefinisikan.\n\n--- TRANSCRIPT START ---\n${transcript}\n--- TRANSCRIPT END ---`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: buildSystemPrompt(metadata),
        responseMimeType: "application/json",
        responseJsonSchema: RESPONSE_SCHEMA,
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error("Gemini returned empty response.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(
        `Failed to parse Gemini response as JSON. Raw: ${text.slice(0, 200)}...`
      );
    }

    return validateOutput(parsed);
  },
};
