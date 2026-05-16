// ============================================================
// POST /api/logout — clear auth cookie.
// ============================================================

import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME } from "@/proxy";

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
