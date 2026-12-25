// What staff set on /staff: the wait for new orders and the pause. One row in
// D1 (binding DB), read on every request so a change applies at once.
import { pickupSettings } from "./pickup.js";

const CREATE = "CREATE TABLE IF NOT EXISTS controls (id INTEGER PRIMARY KEY CHECK (id = 1), wait_minutes INTEGER, wait_until INTEGER, paused_until INTEGER)";

// -> { wait: { minutes, until } | null, pausedUntil: ms | null }, without expired values.
export async function readControls(env, now = Date.now()) {
  let row = null;
  try {
    row = await env.DB.prepare("SELECT wait_minutes, wait_until, paused_until FROM controls WHERE id = 1").first();
  } catch (e) {
    if (!/no such table/i.test(e.message)) throw e; // nothing saved yet
  }
  return {
    wait: row?.wait_minutes != null && row.wait_until > now ? { minutes: row.wait_minutes, until: row.wait_until } : null,
    pausedUntil: row?.paused_until > now ? row.paused_until : null,
  };
}

// Each save touches only its own columns, so two devices can't undo each other.
const save = (env, sql, ...args) => env.DB.batch([env.DB.prepare(CREATE), env.DB.prepare(sql).bind(...args)]);
// minutes null: back to the automatic wait.
export const saveWait = (env, minutes, until) => save(env,
  "INSERT INTO controls (id, wait_minutes, wait_until) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET wait_minutes = excluded.wait_minutes, wait_until = excluded.wait_until",
  minutes, minutes === null ? null : until);
// until null: resume.
export const savePause = (env, until) => save(env,
  "INSERT INTO controls (id, paused_until) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET paused_until = excluded.paused_until", until);

// Pickup settings with the staff controls applied. No database connected: the
// plain settings. Database unreadable: ordering off, so a pause is never ignored.
export async function currentSettings(env, now = Date.now()) {
  const settings = pickupSettings(env);
  if (!env.DB) return settings;
  try {
    const { wait, pausedUntil } = await readControls(env, now);
    return { ...settings, wait, ...(pausedUntil && { off: "paused" }) };
  } catch (e) {
    console.error("staff controls unreadable:", e.message);
    return { ...settings, off: "error" };
  }
}
