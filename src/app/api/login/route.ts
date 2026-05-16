// ============================================================
// POST /api/login    — verify shared password, set HttpOnly cookie.
// POST /api/logout   — clear cookie.
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME } from "@/proxy";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 hari

export async function POST(request: NextRequest) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) {
    return NextResponse.json(
      {
        success: false,
        error:
          "APP_PASSWORD belum dikonfigurasi di server. App jalan tanpa auth.",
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

  if (password !== expected) {
    return NextResponse.json(
      { success: false, error: "Password salah." },
      { status: 401 }
    );
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: expected,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}
