// ============================================================
// Proxy (Next.js 16 equivalent of middleware)
// Shared-password gate untuk semua route kecuali /login & /api/login.
//
// Auth flow (since Preferences feature):
//   1. /api/login terima password → verifikasi terhadap Settings sheet
//      atau APP_PASSWORD env → kalau cocok, set HMAC session cookie.
//   2. Proxy ini cek cookie HMAC. Kalau valid → lewat.
//   3. Backwards compatibility: legacy cookie (value === APP_PASSWORD literal)
//      tetap diterima sampai user login ulang.
//
// Edge runtime constraints:
//   - Tidak bisa pakai Node googleapis di sini.
//   - Verifikasi cookie pakai Web Crypto HMAC saja.
// ============================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isLegacyPasswordCookie, isSessionTokenValid } from "@/lib/edge-auth";

export const AUTH_COOKIE_NAME = "mcc_auth";

const PUBLIC_PATHS = ["/login", "/api/login"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

export async function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  const authSecret = process.env.AUTH_SECRET;

  // Dev convenience: kalau tidak ada secret apapun, biarkan semua request lewat.
  // (Production deployments selalu punya APP_PASSWORD.)
  if (!password && !authSecret) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const cookie = request.cookies.get(AUTH_COOKIE_NAME);
  const cookieValue = cookie?.value ?? "";

  let allowed = false;
  if (cookieValue) {
    // 1. Legacy literal-password cookie (pre-rotation)
    if (isLegacyPasswordCookie(cookieValue)) {
      allowed = true;
    } else {
      // 2. New HMAC session token
      try {
        allowed = await isSessionTokenValid(cookieValue);
      } catch {
        allowed = false;
      }
    }
  }

  if (allowed) return NextResponse.next();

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
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
