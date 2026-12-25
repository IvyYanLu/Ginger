// Sign-in for /staff: one shared passcode, remembered by a signed cookie. The
// cookie value depends on both secrets, so changing either signs out every device.
const COOKIE = "__Host-staff";
const MAX_AGE = 34_560_000; // 400 days, the most browsers allow; renewed on each visit
const attrs = (age) => `; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

// Full-width letters from a Chinese keyboard count as the plain ones.
const clean = (s) => (typeof s === "string" ? s.normalize("NFKC").trim() : "");

export const authReady = (env) => !!clean(env.STAFF_PASSCODE) && (env.STAFF_SESSION_KEY ?? "").length >= 32;

async function sign(env, passcode) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(env.STAFF_SESSION_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode("ginger-staff:" + clean(passcode)));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Compares every character, so timing doesn't reveal how much matched.
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const checkPasscode = async (env, passcode) => same(await sign(env, passcode), await sign(env, env.STAFF_PASSCODE));
export async function signedIn(env, request) {
  const value = (request.headers.get("Cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) ?? "";
  return same(value, await sign(env, env.STAFF_PASSCODE));
}
export const sessionCookie = async (env) => `${COOKIE}=${await sign(env, env.STAFF_PASSCODE)}${attrs(MAX_AGE)}`;
export const clearCookie = `${COOKIE}=${attrs(0)}`;
