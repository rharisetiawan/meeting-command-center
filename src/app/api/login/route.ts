// ============================================================
// POST /api/login — verify password (Settings sheet → env fallback),
// set HMAC session cookie.
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/proxy";
import { createSessionToken } from "@/lib/edge-auth";
import { getActivePassword } from "@/lib/settings";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 hari

export async function POST(request: NextRequest) {
  let expected: string | undefined;
  try {
    expected = await getActivePassword();
  } catch (err) {
    console.error("[login] failed to read active password:", err);
    expected = process.env.APP_PASSWORD;
  }

  if (!expected) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Password belum dikonfigurasi. Set APP_PASSWORD di environment, atau setup awal lewat Settings sheet.",
      },
      { status: 500 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const password =
    body && typeof body === "object" && "password" in body
      ? String((body as { password: unknown }).password ?? "")
      : "";

  if (!password) {
    return NextResponse.json(
      { success: false, error: "Password kosong." },
      { status: 400 }
    );
  }

  if (password !== expected) {
    return NextResponse.json(
      { success: false, error: "Password salah." },
      { status: 401 }
    );
  }

  let token: string;
  try {
    token = await createSessionToken();
  } catch (err) {
    console.error("[login] failed to create session token:", err);
    return NextResponse.json(
      {
        success: false,
        error:
          "Tidak bisa membuat session token. Pastikan AUTH_SECRET (atau APP_PASSWORD) ter-set.",
      },
      { status: 500 }
    );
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
