// ============================================================
// Proxy (Next.js 16 equivalent of middleware)
// Shared-password gate untuk semua route kecuali /login & /api/login.
//
// Notes:
//   - Pakai HttpOnly + Secure cookie biar tidak bisa diakses dari JS browser.
//   - Cookie value = APP_PASSWORD literal. OK untuk internal tool 1-user.
//     Untuk multi-user / production yang lebih ketat, ganti ke JWT atau OAuth.
//   - Kalau APP_PASSWORD tidak ter-set, gate dimatikan (mode dev convenience).
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export const AUTH_COOKIE_NAME = "mcc_auth";

const PUBLIC_PATHS = ["/login", "/api/login"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;

  // Dev convenience: kalau APP_PASSWORD belum diset, biarkan semua request lewat.
  if (!password) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const cookie = request.cookies.get(AUTH_COOKIE_NAME);
  if (cookie?.value === password) {
    return NextResponse.next();
  }

  // API: balikin 401 supaya client bisa handle.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  // Page: redirect ke /login dengan ?from=... biar bisa kembali setelah login.
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("from", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Exclude Next.js internals & static assets supaya tidak intercept tiap request file.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
