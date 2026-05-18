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
  type TrackerItem,
  type WeeklyDigestOutput,
  type WeeklyDigestRequest,
} from "../types";
import { getGeminiApiKey, getGeminiModel } from "../settings";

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
  // Lookup is async (settings sheet) so we accept either a pre-resolved label
  // via metadata.title fallback or fall back to the static dictionary to
  // keep this function synchronous and prompt-build cheap.
  const typeLabel = MEETING_TYPE_LABELS[metadata.type] ?? metadata.type;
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

// ============================================================
// Weekly Digest schema + prompts
// ============================================================

const DIGEST_SECTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    heading: { type: Type.STRING },
    bullets: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["heading", "bullets"],
};

const DIGEST_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    weekRange: { type: Type.STRING },
    greeting: { type: Type.STRING },
    completed: DIGEST_SECTION_SCHEMA,
    inProgress: DIGEST_SECTION_SCHEMA,
    blocked: DIGEST_SECTION_SCHEMA,
    upNext: DIGEST_SECTION_SCHEMA,
    needInput: DIGEST_SECTION_SCHEMA,
    closing: { type: Type.STRING },
  },
  required: [
    "weekRange",
    "greeting",
    "completed",
    "inProgress",
    "blocked",
    "upNext",
    "needInput",
    "closing",
  ],
};

function buildDigestSystemPrompt(): string {
  return `You are a weekly digest writer for a Production Manager (Hari) reporting to the company CEO (Jeremy).

Tone: friendly-professional, conversational. Hari is Indonesian and his English is good but not perfect — small grammar imperfections are OK and even preferred (it should sound like Hari, not like ChatGPT).

Audience: Jeremy. Jeremy is busy and wants something scannable. He has explicitly asked for "the outline of your notes — what you're working on, in what order".

Hard rules:
- Output language: ENGLISH only.
- Bullets must be ONE LINE each. No nested bullets. No long paragraphs.
- Each bullet should mention WHAT and (where useful) WHY / NEXT STEP.
- For Blocked items, always say WHAT is blocking + WHAT YOU NEED from Jeremy/JD.
- For Need-Input items, frame each as a yes/no or A/B question if possible.
- Don't invent data. If a section is empty, set bullets to [].
- Keep total length under ~300 words.

Sections meaning:
- completed: Items finished THIS week (status = Done with lastUpdated in window).
- inProgress: Items currently being worked on (status = In Progress).
- blocked: Items where Hari is stuck waiting on someone.
- upNext: What Hari plans to work on next (To Discuss + On Hold items, or items implied by extra context).
- needInput: Direct questions Hari needs Jeremy to answer / decide.

The greeting can reference the week, mention "first time sending this format" or similar light context if appropriate.
The closing should be a one-line sign-off like "Let me know if anything is unclear, talk soon" — Hari-style English.
`;
}

function trackerItemsToBullets(items: TrackerItem[]): string {
  if (items.length === 0) return "(none)";
  return items
    .map((it) => {
      const parts = [
        `- [${it.status}] [${it.priority}] ${it.topic}`,
        it.stakeholder ? `stakeholder: ${it.stakeholder}` : "",
        it.nextAction ? `next: ${it.nextAction}` : "",
        it.notes ? `notes: ${it.notes.slice(0, 240)}` : "",
        it.source ? `source: ${it.source}` : "",
        `updated: ${it.lastUpdated}`,
      ]
        .filter(Boolean)
        .join(" | ");
      return parts;
    })
    .join("\n");
}

function validateDigestOutput(data: unknown): WeeklyDigestOutput {
  if (!data || typeof data !== "object") {
    throw new Error("Gemini digest response is not an object.");
  }
  const obj = data as Record<string, unknown>;
  const requiredStrings = ["weekRange", "greeting", "closing"];
  for (const k of requiredStrings) {
    if (typeof obj[k] !== "string") {
      throw new Error(`Gemini digest missing string field: ${k}.`);
    }
  }
  const sectionKeys = [
    "completed",
    "inProgress",
    "blocked",
    "upNext",
    "needInput",
  ];
  for (const k of sectionKeys) {
    const v = obj[k] as { heading?: unknown; bullets?: unknown } | undefined;
    if (
      !v ||
      typeof v.heading !== "string" ||
      !Array.isArray(v.bullets) ||
      !v.bullets.every((b) => typeof b === "string")
    ) {
      throw new Error(`Gemini digest section invalid: ${k}.`);
    }
  }

  const out = obj as unknown as WeeklyDigestOutput;
  out.fullText = renderDigestPlaintext(out);
  return out;
}

function renderDigestPlaintext(d: WeeklyDigestOutput): string {
  const renderSection = (
    label: string,
    section: { heading: string; bullets: string[] }
  ): string => {
    const heading = section.heading?.trim() || label;
    if (!section.bullets || section.bullets.length === 0) {
      return `${heading}\n  - (nothing this week)`;
    }
    return `${heading}\n${section.bullets.map((b) => `  - ${b}`).join("\n")}`;
  };

  return [
    `Hi Jeremy,`,
    ``,
    `Weekly Update — ${d.weekRange}`,
    ``,
    d.greeting?.trim(),
    ``,
    renderSection("Completed this week", d.completed),
    ``,
    renderSection("In progress", d.inProgress),
    ``,
    renderSection("Blocked / Waiting", d.blocked),
    ``,
    renderSection("Up next", d.upNext),
    ``,
    renderSection("Need your input", d.needInput),
    ``,
    d.closing?.trim(),
    ``,
    `— Hari`,
  ]
    .filter((line) => line !== undefined && line !== null)
    .join("\n");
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
    const apiKey = await getGeminiApiKey();
    if (!apiKey) {
      throw new Error(
        "Gemini API key belum di-set. Buka tab Preferences → LLM Settings, atau set GEMINI_API_KEY di env."
      );
    }

    const model = await getGeminiModel();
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

  async composeWeeklyDigest(
    items: TrackerItem[],
    request: WeeklyDigestRequest
  ): Promise<WeeklyDigestOutput> {
    const apiKey = await getGeminiApiKey();
    if (!apiKey) {
      throw new Error(
        "Gemini API key belum di-set. Buka tab Preferences → LLM Settings, atau set GEMINI_API_KEY di env."
      );
    }
    const model = await getGeminiModel();
    const ai = getClient(apiKey);

    const itemsText = trackerItemsToBullets(items);
    const focus = request.focusAreas?.trim();
    const extra = request.extraContext?.trim();

    const userPrompt = [
      `Compose a weekly digest message for Jeremy.`,
      ``,
      `Week range: ${request.weekStart} to ${request.weekEnd}`,
      focus ? `Focus areas this week: ${focus}` : "",
      extra ? `Extra context Hari wants to share:\n${extra}` : "",
      ``,
      `Tracker items in scope (${items.length} total):`,
      itemsText,
      ``,
      `Now produce the structured digest. Keep bullets one-line. English only.`,
      `For weekRange field, format like "May 12 - May 18, 2026".`,
    ]
      .filter(Boolean)
      .join("\n");

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }],
        },
      ],
      config: {
        systemInstruction: buildDigestSystemPrompt(),
        responseMimeType: "application/json",
        responseJsonSchema: DIGEST_RESPONSE_SCHEMA,
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error("Gemini returned empty digest response.");
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(
        `Failed to parse Gemini digest response as JSON. Raw: ${text.slice(0, 200)}...`
      );
    }
    return validateDigestOutput(parsed);
  },
};
