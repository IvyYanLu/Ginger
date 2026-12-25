import { test, expect } from "@playwright/test";

// A stand-in for /api/staff that keeps state like the real one.
async function mockStaff(page, { signedIn = true } = {}) {
  const until = Date.now() + 3600_000;
  const api = { signedIn, fail: false, posts: [], state: { auto: 20, wait: null, waitUntil: null, pausedUntil: null } };
  await page.route("**/api/staff", async (r) => {
    const body = r.request().method() === "POST" ? r.request().postDataJSON() : null;
    if (body) api.posts.push(body);
    if (api.fail) return r.fulfill({ status: 502, json: { error: "failed" } });
    if (body?.action === "signin") {
      if (body.passcode !== "right") return r.fulfill({ status: 401, json: { error: "passcode" } });
      api.signedIn = true;
    }
    if (!api.signedIn) return r.fulfill({ status: 401, json: { error: "signin" } });
    if (body?.action === "signout") { api.signedIn = false; return r.fulfill({ json: {} }); }
    if (body?.action === "wait") Object.assign(api.state, { wait: body.minutes, waitUntil: body.minutes === null ? null : until });
    if (body?.action === "pause") api.state.pausedUntil = until;
    if (body?.action === "resume") api.state.pausedUntil = null;
    return r.fulfill({ json: api.state });
  });
  return api;
}

test("sign in, wrong passcode, sign out", async ({ page }) => {
  await mockStaff(page, { signedIn: false });
  await page.goto("/staff.html");
  await expect(page.locator("#panel")).toBeHidden();
  await page.getByLabel("密码").fill("nope");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.locator("#msg")).toHaveText("密码不正确，请再试一次。");
  await page.getByLabel("密码").fill("right");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.locator("#status")).toHaveText("正在接单");
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page.getByLabel("密码")).toBeVisible();
});

test("slider: 0 to 90 in steps of 5, saves on release, back to normal", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  const api = await mockStaff(page);
  await page.goto("/staff.html");
  const slider = page.getByRole("slider", { name: "新订单等候时间" });
  await expect(slider).toHaveValue("20");
  await expect(page.locator("#waitSub")).toHaveText("正常（自动）");
  await expect(page.getByRole("button", { name: "恢复正常" })).toBeDisabled();
  await slider.press("ArrowRight");
  await expect(page.locator("#waitOut")).toHaveText("25分钟");
  await slider.press("End");
  await expect(page.locator("#waitOut")).toHaveText("90分钟");
  await slider.press("Home");
  await expect(page.locator("#waitOut")).toHaveText("0分钟");
  await expect(page.locator("#msg")).toHaveText("等候时间已保存");
  expect(api.posts).toEqual([25, 90, 0].map((minutes) => ({ action: "wait", minutes })));
  await expect(page.locator("#waitSub")).toContainText("自动恢复正常");
  await page.getByRole("button", { name: "恢复正常" }).click();
  await expect(page.locator("#waitOut")).toHaveText("20分钟");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("pause and resume", async ({ page }) => {
  await mockStaff(page);
  await page.goto("/staff.html");
  await page.getByRole("button", { name: "暂停接单" }).click();
  await expect(page.locator("#status")).toHaveText("已暂停接单");
  await expect(page.locator("#pauseSub")).toContainText("自动恢复接单");
  await expect(page.locator("#pauseNote")).toHaveText("已下的订单仍需制作。如需取消，请打电话通知顾客，并在 Square 退款。");
  await page.getByRole("button", { name: "恢复接单" }).click();
  await expect(page.locator("#status")).toHaveText("正在接单");
});

test("a failed save says so and keeps the old state", async ({ page }) => {
  const api = await mockStaff(page);
  await page.goto("/staff.html");
  await expect(page.locator("#status")).toHaveText("正在接单");
  api.fail = true;
  await page.getByRole("button", { name: "暂停接单" }).click();
  await expect(page.locator("#msg")).toHaveText("没有保存成功，请再试一次。");
  await expect(page.locator("#status")).toHaveText("正在接单");
  await page.getByRole("slider").press("End");
  await expect(page.locator("#waitOut")).toHaveText("20分钟");
});
