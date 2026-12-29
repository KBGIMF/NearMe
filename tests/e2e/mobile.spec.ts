import { test, expect, type Page } from "@playwright/test";
const tap = async (p: Page, n: string) =>
  p.getByRole("button", { name: n, exact: true }).click({ timeout: 3500 });
async function start(p: Page) {
  p.on("pageerror", (e) => console.error(e.message));
  await p.goto("/");
  await expect(p.locator(".card")).toHaveCount(9);
}
test("OCR 双店截图仅在本地识别", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" || r.url().startsWith("https:"))
      external.push(r.url());
  });
  await start(page);
  await tap(page, "添加收藏");
  await tap(page, "截图");
  await tap(page, "试试双店攻略截图 ↗");
  await tap(page, "识别截图");
  await expect(page.locator(".draft").first()).toBeVisible({ timeout: 18000 });
  const names = await page.getByLabel("地点名称").allTextContents();
  console.log(
    "OCR",
    names.length,
    await page
      .locator(".draft input")
      .evaluateAll((e) => e.map((i) => (i as HTMLInputElement).value)),
  );
  await expect(page.getByLabel("地点名称").first()).toHaveValue("桂花咖啡");
  await expect(page.getByLabel("地点名称").last()).toHaveValue("小巷面馆");
  expect(external).toEqual([]);
});
test("微信文字、选分店、合并、去过与撤销", async ({ page }) => {
  await start(page);
  page.on("dialog", (d) => d.accept());
  await tap(page, "添加收藏");
  await tap(page, "试试湖滨咖啡的示例文字 ↗");
  await tap(page, "提取地点");
  await expect(page.getByLabel("想去的理由")).toHaveValue(
    "下次想去坐靠窗的位置",
  );
  await page.getByLabel("来源", { exact: true }).fill("微信");
  await tap(page, "查找地点");
  await expect(page.locator("dialog .option")).toHaveCount(2);
  await expect(page.getByText("确认并收藏")).toBeDisabled();
  await page.locator("dialog .option").first().click();
  await tap(page, "确认并收藏");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.locator(".content").first().click();
  await expect(page.locator(".sourceRow")).toHaveCount(2);
  await expect(page.locator("dialog")).toContainText("不提供真实导航");
  await tap(page, "去过了");
  await tap(page, "关闭");
  await page.reload();
  await expect(page.locator(".content").last()).not.toContainText("白屿美术馆");
  await page.locator(".content").filter({ hasText: "桂花咖啡" }).click();
  await tap(page, "撤销去过");
  await tap(page, "关闭");
  await expect(page.locator(".content").first()).toContainText("桂花咖啡");
});
test("个人空间、拒绝定位、无密钥自有坐标与备份恢复", async ({ page }) => {
  await start(page);
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (_: unknown, reject: () => void) => reject(),
      },
    }),
  );
  await tap(page, "设置");
  await tap(page, "切换到我的地图");
  await page.reload();
  await page.locator(".mapLocation").click();
  await tap(page, "使用当前位置");
  await expect(page.getByText(/无法获取精确位置/)).toBeVisible();
  await page.getByLabel("经度").fill("120");
  await page.getByLabel("纬度").fill("30");
  await tap(page, "使用这个位置");
  await tap(page, "添加收藏");
  await tap(page, "手动");
  await tap(page, "填写地点");
  await page.getByLabel("地点名称").fill("试验地点");
  await page.getByLabel("城市").fill("杭州");
  await tap(page, "手动确认坐标");
  await tap(page, "输入自有坐标");
  await page.getByLabel("经度").fill("120.001");
  await page.getByLabel("纬度").fill("30");
  await tap(page, "使用这个位置");
  await tap(page, "确认并收藏");
  await expect(page.locator(".content")).toContainText("96 m");
  await page.locator(".content").click();
  await expect(page.getByText("打开高德", { exact: true })).toHaveAttribute(
    "href",
    /coordinate=wgs84/,
  );
  await expect(page.getByText("使用网页版")).toHaveAttribute(
    "href",
    /callnative=0/,
  );
  await tap(page, "关闭");
  await tap(page, "设置");
  const download = page.waitForEvent("download");
  await tap(page, "导出 JSON 备份");
  const path = await (await download).path();
  await tap(page, "清空个人收藏");
  for (let i = 0; i < 2; i++) {
    await tap(page, "设置");
    await page.locator("input[type=file]").setInputFiles(path);
    await expect(page.locator(".card")).toHaveCount(1);
    await expect(page.locator("dialog")).toHaveCount(0);
  }
  await tap(page, "设置");
  await tap(page, "体验示例城市");
  await tap(page, "设置");
  await tap(page, "重置演示");
  await tap(page, "设置");
  await tap(page, "切换到我的地图");
  await tap(page, "我的收藏");
  await expect(page.locator(".content")).toContainText("试验地点");
});
test("无网启动、地图列表联动、半径与小屏", async ({ page, context }) => {
  await start(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".card")).toHaveCount(9);
  await expect(page.locator(".art")).toHaveJSProperty("complete", true);
  expect(
    await page
      .locator(".art")
      .evaluate((el) => (el as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
  await tap(page, "地图 · 白屿美术馆");
  await expect(page.locator(".card.active")).toContainText("白屿");
  await page.locator(".range").click();
  await tap(page, "500 m");
  await expect(page.locator(".card")).toHaveCount(1);
  for (const [width, height] of [
    [320, 568],
    [360, 800],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});
