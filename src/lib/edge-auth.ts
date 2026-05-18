// ============================================================
// Edge-safe HMAC session tokens.
//
// Runs both in Edge (proxy.ts) and Node runtimes (API routes).
// Uses Web Crypto API which is available in both.
//
// Token format:   "<issuedAtMs>.<nonce>.<base64urlHmac>"
// Signing secret: AUTH_SECRET env (fallback APP_PASSWORD env).
//
// Important property: rotating the password via the Preferences UI does
// NOT invalidate existing sessions, because the signing secret is
// independent of the user-facing password. Rotating AUTH_SECRET (or
// APP_PASSWORD when AUTH_SECRET is not set) WILL invalidate all sessions.
// ============================================================

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function bytesToBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  // btoa is available in Edge & Node runtimes.
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(s: string): Uint8Array {
  let n = s.replace(/-/g, "+").replace(/_/g, "/");
  while (n.length % 4) n += "=";
  const bin = atob(n);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacSha256(
  secret: string,
  message: string
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return new Uint8Array(sig);
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Resolve signing secret. Prefer AUTH_SECRET; fall back to APP_PASSWORD env so
 * existing deployments keep working without a new env var.
 */
function getSigningSecret(): string | null {
  const s =
    process.env.AUTH_SECRET ?? process.env.APP_PASSWORD ?? "";
  return s.trim() ? s : null;
}

export async function createSessionToken(): Promise<string> {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error(
      "Cannot create session token: neither AUTH_SECRET nor APP_PASSWORD is set."
    );
  }
  const issuedAt = Date.now().toString();
  const nonceBytes = new Uint8Array(8);
  crypto.getRandomValues(nonceBytes);
  const nonce = bytesToBase64Url(nonceBytes);
  const payload = `${issuedAt}.${nonce}`;
  const sigBytes = await hmacSha256(secret, payload);
  const sig = bytesToBase64Url(sigBytes);
  return `${payload}.${sig}`;
}

export async function isSessionTokenValid(token: string): Promise<boolean> {
  const secret = getSigningSecret();
  if (!secret) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [issuedAtStr, nonce, sig] = parts;
  if (!issuedAtStr || !nonce || !sig) return false;

  const issuedAt = parseInt(issuedAtStr, 10);
  if (!Number.isFinite(issuedAt)) return false;
  if (Date.now() - issuedAt > SESSION_TTL_MS) return false;

  let providedSig: Uint8Array;
  try {
    providedSig = base64UrlToBytes(sig);
  } catch {
    return false;
  }
  const expectedSig = await hmacSha256(secret, `${issuedAtStr}.${nonce}`);
  return timingSafeEqual(expectedSig, providedSig);
}

/**
 * For backwards compatibility: if a cookie value matches APP_PASSWORD literal
 * (the old auth mode), accept it as a valid session. We migrate users
 * transparently next time they call /api/login.
 */
export function isLegacyPasswordCookie(cookieValue: string): boolean {
  const envPw = process.env.APP_PASSWORD;
  if (!envPw) return false;
  // Constant-time-ish; lengths must match.
  if (cookieValue.length !== envPw.length) return false;
  let diff = 0;
  for (let i = 0; i < envPw.length; i++) {
    diff |= cookieValue.charCodeAt(i) ^ envPw.charCodeAt(i);
  }
  return diff === 0;
}
