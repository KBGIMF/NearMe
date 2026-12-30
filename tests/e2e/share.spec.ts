import { test, expect } from "@playwright/test";

test("安卓分享桥交付两张截图，核对前不写入收藏", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(window, { NearMe: { save() {} } }),
  );
  await page.route("**/incoming", (route) =>
    route.fulfill({ json: { text: "https://example.org/sample", count: 2 } }),
  );
  await page.route("**/incoming/*", (route) =>
    route.fulfill({ path: "public/example.png", contentType: "image/png" }),
  );
  await page.goto("/#share");
  await expect(page.locator(".mode")).toHaveText("我的地图");
  await expect(page.getByLabel("预览第 2 张")).toBeVisible();
  await page.getByRole("button", { name: "识别截图" }).click();
  await expect(page.locator(".draft")).toHaveCount(4, { timeout: 25000 });
  await expect(page.locator(".card")).toHaveCount(0);
  expect(page.url()).not.toContain("sample");
  await page.reload();
  await expect(page.locator("dialog")).toHaveCount(0);
});

test("分享桥拒绝无效的图片类型", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(window, { NearMe: { save() {} } }),
  );
  await page.route("**/incoming", (route) =>
    route.fulfill({ json: { text: "", count: 1 } }),
  );
  await page.route("**/incoming/0", (route) =>
    route.fulfill({ body: "invalid", contentType: "text/html" }),
  );
  const message = page.waitForEvent("dialog");
  await page.goto("/#share", { waitUntil: "commit" });
  const alert = await message;
  expect(alert.message()).toContain("分享读取失败");
  await alert.accept();
  await expect(page.locator(".card")).toHaveCount(0);
});
