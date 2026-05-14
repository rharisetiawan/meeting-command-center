// ============================================================
// Anthropic Claude API Helper
// Processes meeting transcripts and returns structured JSON
// ============================================================

import Anthropic from "@anthropic-ai/sdk";
import type { MeetingOutput } from "./types";

const SYSTEM_PROMPT = `You are a senior meeting analyst. Given a raw meeting transcript, extract and return a JSON object with this exact structure:

{
  "executiveSummary": "A concise 2-3 sentence summary of the meeting's key outcomes and decisions.",
  "keyDiscussionPoints": [
    "Each point should be a clear, complete sentence summarizing a key topic discussed."
  ],
  "actionItems": [
    {
      "task": "A clear, actionable task description",
      "pic": "Name of the person responsible (Person In Charge)",
      "timeline": "When this should be completed"
    }
  ]
}

Rules:
- Return ONLY valid JSON. No markdown, no explanation, no code fences.
- The executiveSummary should capture the overall meeting outcome in 2-3 sentences.
- Include 3-7 keyDiscussionPoints, each as a substantive sentence.
- Extract ALL action items mentioned. If a person's name is mentioned with a task, use their name as PIC. If no specific person is mentioned, use "Team" or "TBD".
- For timelines, use the specific dates/deadlines mentioned. If none mentioned, infer reasonable timelines like "This week", "Next sprint", etc.
- Be thorough but concise. Quality over quantity.`;

export async function processTranscript(
  transcript: string
): Promise<MeetingOutput> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not configured. Add it to .env.local"
    );
  }

  const anthropic = new Anthropic({ apiKey });

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: `Analyze the following meeting transcript and extract the structured data as specified:\n\n---\n${transcript}\n---`,
      },
    ],
    system: SYSTEM_PROMPT,
  });

  // Extract text content from the response
  const textBlock = message.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No text response received from Claude");
  }

  // Parse the JSON response — handle potential markdown code fences
  let jsonString = textBlock.text.trim();
  if (jsonString.startsWith("```")) {
    jsonString = jsonString
      .replace(/^```(?:json)?\n?/, "")
      .replace(/\n?```$/, "");
  }

  let parsed: MeetingOutput;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error(
      `Failed to parse Claude response as JSON. Raw response: ${jsonString.slice(0, 200)}...`
    );
  }

  // Validate the structure
  if (
    !parsed.executiveSummary ||
    !Array.isArray(parsed.keyDiscussionPoints) ||
    !Array.isArray(parsed.actionItems)
  ) {
    throw new Error(
      "Claude response is missing required fields (executiveSummary, keyDiscussionPoints, actionItems)"
    );
  }

  return parsed;
}
