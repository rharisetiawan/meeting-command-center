// ============================================================
// /api/preferences
// GET  → return meeting types (and any other safe-to-read settings).
//        Password value is NEVER returned.
// POST → update preferences. Supports multiple actions:
//         - { action: "change_password", currentPassword, newPassword }
//         - { action: "set_meeting_types", types: MeetingTypeEntry[] }
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getActivePassword,
  getMeetingTypes,
  setAppPassword,
  setMeetingTypes,
  setSetting,
  getAllSettings,
  invalidateSettingsCache,
  SETTING_KEYS,
  SECRET_SETTING_KEYS,
  type MeetingTypeEntry,
} from "@/lib/settings";
import { createSessionToken } from "@/lib/edge-auth";
import { AUTH_COOKIE_NAME } from "@/proxy";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 hari

export async function GET() {
  try {
    const meetingTypes = await getMeetingTypes();
    const all = await getAllSettings();

    // Build a map of public (non-secret) settings + a "configured" flag for
    // secret ones (so the UI can show "(configured)" badge without leaking
    // the value).
    const exposedSettings: Record<string, string> = {};
    const secretConfigured: Record<string, boolean> = {};

    for (const key of [
      SETTING_KEYS.geminiModel,
      SETTING_KEYS.googleDocId,
      SETTING_KEYS.googleDocInternalId,
    ]) {
      const row = all.get(key);
      if (row && row.value) exposedSettings[key] = row.value;
    }

    for (const key of SECRET_SETTING_KEYS) {
      const row = all.get(key);
      secretConfigured[key] = !!(row && row.value && row.value.trim());
    }

    // Also report which env-fallbacks are present, so the UI can communicate
    // "you don't need to set this here, env already has it".
    const envFallbacks: Record<string, boolean> = {
      [SETTING_KEYS.geminiApiKey]: !!process.env.GEMINI_API_KEY,
      [SETTING_KEYS.geminiModel]: !!process.env.GEMINI_MODEL,
      [SETTING_KEYS.googleDocId]: !!process.env.GOOGLE_DOC_ID,
      [SETTING_KEYS.googleDocInternalId]: !!process.env.GOOGLE_DOC_INTERNAL_ID,
    };

    return NextResponse.json({
      success: true,
      meetingTypes,
      settings: exposedSettings,
      secretConfigured,
      envFallbacks,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    console.error("[preferences GET]", message);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

interface ChangePasswordBody {
  action: "change_password";
  currentPassword: string;
  newPassword: string;
}

interface SetMeetingTypesBody {
  action: "set_meeting_types";
  types: MeetingTypeEntry[];
}

/**
 * Generic settings update. Each key/value pair is written to the Settings
 * sheet. Unknown keys are accepted (caller can extend the schema later).
 *
 * Empty string clears a setting (and falls back to env on next read).
 */
interface SetSettingsBody {
  action: "set_settings";
  settings: Record<string, string>;
}

type PreferencesBody =
  | ChangePasswordBody
  | SetMeetingTypesBody
  | SetSettingsBody;

export async function POST(request: NextRequest) {
  let body: PreferencesBody;
  try {
    body = (await request.json()) as PreferencesBody;
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || !("action" in body)) {
    return NextResponse.json(
      { success: false, error: "Missing 'action' field." },
      { status: 400 }
    );
  }

  if (body.action === "change_password") {
    return handleChangePassword(body);
  }
  if (body.action === "set_meeting_types") {
    return handleSetMeetingTypes(body);
  }
  if (body.action === "set_settings") {
    return handleSetSettings(body);
  }

  return NextResponse.json(
    {
      success: false,
      error: `Unknown action: ${(body as { action: string }).action}`,
    },
    { status: 400 }
  );
}

async function handleChangePassword(body: ChangePasswordBody) {
  const current = (body.currentPassword ?? "").trim();
  const next = (body.newPassword ?? "").trim();

  if (!current || !next) {
    return NextResponse.json(
      {
        success: false,
        error: "currentPassword dan newPassword harus diisi.",
      },
      { status: 400 }
    );
  }
  if (next.length < 4) {
    return NextResponse.json(
      { success: false, error: "Password baru minimal 4 karakter." },
      { status: 400 }
    );
  }
  if (next === current) {
    return NextResponse.json(
      { success: false, error: "Password baru sama dengan yang lama." },
      { status: 400 }
    );
  }

  let active: string | undefined;
  try {
    active = await getActivePassword();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }

  if (!active) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Password belum di-setup. Setup awal harus pakai env APP_PASSWORD dulu.",
      },
      { status: 500 }
    );
  }

  if (current !== active) {
    return NextResponse.json(
      { success: false, error: "Password lama salah." },
      { status: 401 }
    );
  }

  try {
    await setAppPassword(next);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }

  // Re-issue cookie. Existing cookies remain valid (HMAC secret unchanged),
  // but rotating here gives the user a fresh 30-day session.
  let token: string;
  try {
    token = await createSessionToken();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    console.error("[preferences] re-issue token failed:", message);
    return NextResponse.json({
      success: true,
      warning: "Password di-update tapi session belum di-refresh. Logout dan login ulang.",
    });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}

async function handleSetMeetingTypes(body: SetMeetingTypesBody) {
  if (!Array.isArray(body.types)) {
    return NextResponse.json(
      { success: false, error: "types must be an array." },
      { status: 400 }
    );
  }
  try {
    await setMeetingTypes(body.types);
    const updated = await getMeetingTypes();
    return NextResponse.json({ success: true, meetingTypes: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}

/**
 * Whitelist of keys that can be written via /api/preferences set_settings.
 * Keys not in this list are rejected to prevent accidental writes to
 * sensitive setting names.
 */
const ALLOWED_SETTABLE_KEYS = new Set<string>([
  SETTING_KEYS.geminiApiKey,
  SETTING_KEYS.geminiModel,
  SETTING_KEYS.googleDocId,
  SETTING_KEYS.googleDocInternalId,
]);

async function handleSetSettings(body: SetSettingsBody) {
  if (
    !body.settings ||
    typeof body.settings !== "object" ||
    Array.isArray(body.settings)
  ) {
    return NextResponse.json(
      { success: false, error: "settings must be an object." },
      { status: 400 }
    );
  }

  const updates: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(body.settings)) {
    if (!ALLOWED_SETTABLE_KEYS.has(key)) {
      return NextResponse.json(
        { success: false, error: `Setting key not allowed: "${key}".` },
        { status: 400 }
      );
    }
    if (typeof value !== "string") {
      return NextResponse.json(
        {
          success: false,
          error: `Setting "${key}" must be a string. Use empty string to clear.`,
        },
        { status: 400 }
      );
    }
    updates.push([key, value.trim()]);
  }

  // Light-touch validation
  for (const [key, value] of updates) {
    if (key === SETTING_KEYS.googleDocId || key === SETTING_KEYS.googleDocInternalId) {
      if (value && !/^[a-zA-Z0-9_-]{20,}$/.test(value)) {
        return NextResponse.json(
          {
            success: false,
            error: `Setting "${key}" tidak terlihat seperti Google Doc ID yang valid (alfanumerik + dash/underscore, min 20 karakter).`,
          },
          { status: 400 }
        );
      }
    }
    if (key === SETTING_KEYS.geminiModel && value) {
      if (!/^gemini-[a-z0-9.\-]+$/i.test(value)) {
        return NextResponse.json(
          {
            success: false,
            error: `Model name "${value}" tidak terlihat valid. Contoh: gemini-2.5-flash, gemini-2.5-pro.`,
          },
          { status: 400 }
        );
      }
    }
  }

  try {
    for (const [key, value] of updates) {
      await setSetting(key, value);
    }
    invalidateSettingsCache();
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
