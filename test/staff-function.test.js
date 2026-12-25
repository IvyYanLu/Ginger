import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { menuGet, checkoutPost, staffGet, staffPost, resetMenuCache } from "./helpers/bundle.js";
import { fakeD1, brokenD1 } from "./helpers/d1.js";
import { objects, location, env } from "./fixtures/catalog.js";

const FRI_530PM = Date.parse("2026-11-27T22:30:00Z");
const FRI_CLOSE = Date.parse("2026-11-28T03:00:00Z");
const PASS = "test-passcode-1234";
const makeEnv = (over = {}) => ({
  ...env, BUSY_PREP_TIME: "FRI-SAT 17:00-19:00 PT30M", PICKUP_CUTOFF: "MON-THU:10,FRI-SAT:15,SUN:10",
  DB: fakeD1(), STAFF_PASSCODE: PASS, STAFF_SESSION_KEY: "k".repeat(32), ...over,
});
beforeEach(() => resetMenuCache());

function setup(t, { squareDown = false } = {}) {
  t.mock.timers.enable({ apis: ["Date"], now: FRI_530PM });
  const links = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (squareDown) return Response.json({}, { status: 500 });
    if (url.includes("/v2/locations/")) return Response.json({ location });
    if (url.includes("/v2/catalog/list")) return Response.json({ objects });
    links.push(JSON.parse(init.body));
    return Response.json({ payment_link: { url: "https://square.link/u/abc" } });
  });
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  return links;
}
const URL_ = "https://order.example/api/staff";
const post = (e, body, cookie, headers = {}) => staffPost({ env: e, request: new Request(URL_, {
  method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { ...(cookie && { Cookie: cookie }), ...headers } }) });
const get = (e, cookie) => staffGet({ env: e, request: new Request(URL_, { headers: cookie ? { Cookie: cookie } : {} }) });
const signIn = async (e, passcode = PASS) => (await post(e, { action: "signin", passcode })).headers.get("Set-Cookie")?.split(";")[0];
const menu = async (e) => (await (await menuGet({ env: e })).json()).pickup;
const order = (e, extra = {}) => checkoutPost({ env: e, request: new Request("https://order.example/api/checkout", { method: "POST",
  body: JSON.stringify({ items: [{ id: "V_EDA", modifiers: [], qty: 1 }], name: "Alex", ...extra }) }) });

test("sign-in: cookie is long-lived and protected, and renewed on each visit", async (t) => {
  setup(t);
  const e = makeEnv();
  const res = await post(e, { action: "signin", passcode: PASS });
  assert.equal(res.status, 200);
  const c = res.headers.get("Set-Cookie");
  assert.match(c, /^__Host-staff=[0-9a-f]{64}; Path=\/; Max-Age=34560000; HttpOnly; Secure; SameSite=Strict$/);
  assert.ok(!c.includes(PASS));
  const again = await get(e, c.split(";")[0]);
  assert.equal(again.status, 200);
  assert.equal(again.headers.get("Set-Cookie"), c);
  assert.equal(again.headers.get("Cache-Control"), "no-store");
});
test("sign-in: wrong passcodes are refused but never lock out; full-width typing works", async (t) => {
  setup(t);
  const e = makeEnv();
  for (let i = 0; i < 15; i++) assert.equal((await post(e, { action: "signin", passcode: "wrong" + i })).status, 401);
  assert.ok(await signIn(e, " ｔｅｓｔ－ｐａｓｓｃｏｄｅ－１２３４ "));
});
test("no access without a valid cookie; a new passcode signs devices out", async (t) => {
  setup(t);
  const e = makeEnv();
  const cookie = await signIn(e);
  assert.equal((await get(e)).status, 401);
  for (const action of ["pause", "resume", "wait"]) assert.equal((await post(e, { action, minutes: 30 }, "__Host-staff=" + "0".repeat(64))).status, 401);
  assert.equal((await get({ ...e, STAFF_PASSCODE: "another-passcode-99" }, cookie)).status, 401);
  assert.equal((await menu(e)).off, undefined);
});
test("another site's request is refused; sign out clears the cookie", async (t) => {
  setup(t);
  const e = makeEnv();
  const cookie = await signIn(e);
  assert.equal((await post(e, { action: "pause" }, cookie, { Origin: "https://evil.example" })).status, 403);
  assert.equal((await post(e, { action: "pause" }, cookie, { Origin: "https://order.example" })).status, 200);
  assert.match((await post(e, { action: "signout" }, cookie)).headers.get("Set-Cookie"), /Max-Age=0/);
});
test("unfinished setup: 503 on the staff page, ordering unaffected", async (t) => {
  setup(t);
  for (const over of [{ DB: undefined }, { STAFF_PASSCODE: "" }, { STAFF_SESSION_KEY: "" }]) {
    const res = await get(makeEnv(over));
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, "setup");
  }
  assert.equal((await menu(makeEnv({ DB: undefined }))).asap.available, true);
});
test("bad input is refused", async (t) => {
  setup(t);
  const e = makeEnv();
  const cookie = await signIn(e);
  for (const b of ["{", "null", { action: "wait", minutes: 7 }, { action: "wait", minutes: 95 }, { action: "wait", minutes: -5 }, { action: "wait", minutes: "30" }, { action: "wait" }, { action: "nope" }]) {
    assert.equal((await post(e, b, cookie)).status, 400, JSON.stringify(b));
  }
  assert.equal((await post(e, { action: "signin", passcode: 5 })).status, 401);
});
test("wait: menu and new orders use it until closing; Normal removes it", async (t) => {
  const links = setup(t);
  const e = makeEnv();
  const cookie = await signIn(e);
  assert.deepEqual(await (await get(e, cookie)).json(), { auto: 30, wait: null, waitUntil: null, pausedUntil: null });
  const res = await post(e, { action: "wait", minutes: 60 }, cookie);
  assert.deepEqual(await res.json(), { auto: 30, wait: 60, waitUntil: FRI_CLOSE, pausedUntil: null });
  assert.equal((await menu(e)).asap.minutes, 60);
  assert.equal((await order(e, { asapMinutes: 60 })).status, 200);
  assert.equal(links[0].order.fulfillments[0].pickup_details.prep_time_duration, "PT60M");
  await post(e, { action: "wait", minutes: 0 }, cookie);
  assert.equal((await menu(e)).asap.minutes, 0); // 0 is a real wait, not "normal"
  await post(e, { action: "wait", minutes: null }, cookie);
  assert.equal((await menu(e)).asap.minutes, 30); // automatic busy wait
  await post(e, { action: "wait", minutes: 45 }, cookie);
  t.mock.timers.setTime(FRI_CLOSE);
  assert.equal((await (await get(e, cookie)).json()).wait, null);
});
test("checkout stops when the wait grew after the customer loaded the page", async (t) => {
  const links = setup(t);
  const e = makeEnv();
  const cookie = await signIn(e);
  await post(e, { action: "wait", minutes: 45 }, cookie);
  const res = await order(e, { asapMinutes: 30 });
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: "The wait is now about 45 minutes. Tap checkout again to continue, or choose another pickup time.", stale: true });
  assert.equal((await order(e, { asapMinutes: "30" })).status, 400);
  assert.equal(links.length, 0);
  assert.equal((await order(e, { asapMinutes: 60 })).status, 200); // got shorter: fine
});
test("pause stops ASAP and scheduled orders; resume restores; pause ends at closing", async (t) => {
  const links = setup(t);
  const e = makeEnv();
  const cookie = await signIn(e);
  await post(e, { action: "wait", minutes: 45 }, cookie);
  const s = await (await post(e, { action: "pause" }, cookie)).json();
  assert.deepEqual(s, { auto: 30, wait: 45, waitUntil: FRI_CLOSE, pausedUntil: FRI_CLOSE }); // the wait is kept
  const p = await menu(e);
  assert.deepEqual([p.off, p.asap.available, p.slots], ["paused", false, []]);
  for (const extra of [{}, { pickupAt: "2026-11-28T16:00:00.000Z" }]) {
    const res = await order(e, extra);
    assert.equal(res.status, 409);
    assert.match((await res.json()).error, /paused.*call us at \+17815550100/);
  }
  assert.equal(links.length, 0);
  await post(e, { action: "resume" }, cookie);
  assert.equal((await order(e)).status, 200);
  await post(e, { action: "pause" }, cookie);
  t.mock.timers.setTime(FRI_CLOSE);
  assert.equal((await order(e, { pickupAt: "2026-11-28T16:00:00.000Z" })).status, 200);
});
test("Square down: pause still saves, for 12 hours", async (t) => {
  setup(t, { squareDown: true });
  const e = makeEnv();
  const s = await (await post(e, { action: "pause" }, await signIn(e))).json();
  assert.equal(s.pausedUntil, FRI_530PM + 12 * 3600_000);
});
test("database down: menu shows, ordering is off, staff page reports it", async (t) => {
  const links = setup(t);
  const e = makeEnv({ DB: brokenD1() });
  const cookie = await signIn(makeEnv());
  const p = await menu(e);
  assert.deepEqual([p.off, p.slots], ["error", []]);
  assert.equal((await order(e)).status, 503);
  assert.equal(links.length, 0);
  assert.equal((await post(e, { action: "pause" }, cookie)).status, 502);
  assert.equal((await get(e, cookie)).status, 502);
});
