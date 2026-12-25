// Staff controls API for public/staff.html. Errors are codes; the page words them in Chinese.
import { getLocation } from "../../lib/square.js";
import { closingAfter, pickupSettings, prepAt, DEFAULT_TZ } from "../../lib/pickup.js";
import { readControls, saveWait, savePause } from "../../lib/controls.js";
import { authReady, checkPasscode, signedIn, sessionCookie, clearCookie } from "../../lib/staff-auth.js";

const json = (body, status = 200, cookie) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store", ...(cookie && { "Set-Cookie": cookie }) } });
const okWait = (m) => m === null || (Number.isInteger(m) && m >= 0 && m <= 90 && m % 5 === 0);

// The current state, renewing the sign-in.
async function state(env) {
  const now = Date.now();
  const { wait, pausedUntil } = await readControls(env, now);
  const { base, busy } = pickupSettings(env);
  return json({ auto: prepAt(now, DEFAULT_TZ, base, busy), wait: wait?.minutes ?? null, waitUntil: wait?.until ?? null, pausedUntil }, 200, await sessionCookie(env));
}
// When a change made now ends. Square being down must not stop a pause.
async function changeEnds(env) {
  const location = await getLocation(env).catch((e) => console.error("staff: hours unavailable:", e.message));
  return closingAfter(location);
}
const guard = (handler) => async (ctx) => {
  if (!ctx.env.DB || !authReady(ctx.env)) return json({ error: "setup" }, 503);
  try { return await handler(ctx); } catch (e) {
    console.error("staff API failed:", e.message);
    return json({ error: "failed" }, 502);
  }
};

export const onRequestGet = guard(async ({ env, request }) =>
  (await signedIn(env, request)) ? state(env) : json({ error: "signin" }, 401));

export const onRequestPost = guard(async ({ env, request }) => {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "origin" }, 403);
  const body = await request.json().catch(() => null);
  if (body?.action === "signin") return (await checkPasscode(env, body.passcode)) ? state(env) : json({ error: "passcode" }, 401);
  if (!(await signedIn(env, request))) return json({ error: "signin" }, 401);
  switch (body?.action) {
    case "signout": return json({}, 200, clearCookie);
    case "wait":
      if (!okWait(body.minutes)) return json({ error: "invalid" }, 400);
      await saveWait(env, body.minutes, body.minutes === null ? null : await changeEnds(env));
      return state(env);
    case "pause": await savePause(env, await changeEnds(env)); return state(env);
    case "resume": await savePause(env, null); return state(env);
    default: return json({ error: "invalid" }, 400);
  }
});
