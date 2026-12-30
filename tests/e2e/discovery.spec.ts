import { test, expect, type Page } from "@playwright/test";
const tap = (p: Page, n: string) =>
  p.getByRole("button", { name: n, exact: true }).click({ timeout: 4500 });
async function personal(p: Page) {
  await p.goto("/");
  await tap(p, "设置");
  await tap(p, "切换到我的地图");
  await tap(p, "添加收藏");
  await tap(p, "手动");
  await tap(p, "填写地点");
  await p.getByLabel("地点名称").fill("路过的咖啡馆");
}
test("OCR 批量处理含损坏的图片，不丢弃有效结果，全部暂存后可恢复", async ({
  page,
}) => {
  const outbound: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" || r.url().startsWith("https:"))
      outbound.push(r.url());
  });
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/");
  await tap(page, "添加收藏");
  await tap(page, "截图");
  await tap(page, "试试双店攻略截图 ↗");
  await expect(page.getByLabel("预览第 1 张")).toBeVisible();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "invalid.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    });
  await tap(page, "试试双店攻略截图 ↗");
  await tap(page, "预览第 1 张");
  await page.locator("input[type=range]").first().fill("2");
  await tap(page, "预览第 3 张");
  await expect(page.locator("input[type=range]").first()).toHaveValue("0");
  await tap(page, "识别截图");
  await expect(page.locator(".draft")).toHaveCount(4, { timeout: 25000 });
  await expect(page.getByText(/第 2 张未能识别/)).toBeVisible();
  await tap(page, "全部暂存待确认（4）");
  await expect(page.locator(".card")).toHaveCount(4);
  await expect(page.locator(".card").last()).toContainText("图 3");
  await page.reload();
  await expect(page.locator(".card")).toHaveCount(9);
  await page.locator(".bottom button").last().click();
  await tap(page, "待确认 4");
  await expect(page.locator(".card")).toHaveCount(4);
  await expect(page.locator(".card")).toHaveText([
    /图 1/, /图 1/, /图 3/, /图 3/,
  ]);
  expect(outbound).toEqual([]);
});
test("现场定位需确认、标签搜索、标签修改与移除", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 30, longitude: 120, accuracy: 8 });
  await personal(page);
  await page.getByLabel("标签", { exact: true }).fill("下雨天，周末，周末");
  await tap(page, "我在店里，用当前位置");
  await expect(page.getByText(/定位精度约 8 米/)).toBeVisible();
  await expect(page.locator(".card")).toHaveCount(0);
  await tap(page, "确认并收藏");
  await expect(page.locator(".card")).toContainText("直线 0 m");
  await page.reload();
  await tap(page, "我的收藏");
  await tap(page, "#周末");
  await expect(page.locator(".card")).toHaveCount(1);
  await page.getByPlaceholder(/搜索名称/).fill("#下雨天");
  await page.locator(".content").first().click();
  await tap(page, "编辑");
  await tap(page, "移除标签 周末");
  await tap(page, "保存修改");
  await expect(page.locator("dialog")).not.toContainText("#周末");
  await expect(page.locator("dialog")).toContainText("#下雨天");
});
test("误差过大不保存，支持重新定位", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 30, longitude: 120, accuracy: 300 });
  await personal(page);
  await tap(page, "我在店里，用当前位置");
  await expect(page.getByRole("alert")).toContainText("100 米");
  await expect(page.getByText("确认并收藏")).toBeDisabled();
  await context.setGeolocation({ latitude: 30, longitude: 120, accuracy: 15 });
  await tap(page, "重新定位");
  await tap(page, "确认并收藏");
  await expect(page.locator(".card")).toHaveCount(1);
});
test("按标签和类别筛选后抽选，换一个不重复，去过后从范围内移除", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".range").click();
  await page.getByText("只看没去过的").click();
  await tap(page, "#周末");
  await tap(page, "2.0 km");
  await expect(page.locator(".card")).toHaveCount(2);
  await tap(page, "帮我选一个");
  const first = await page.locator("dialog h2").innerText();
  await tap(page, "换一个");
  await expect(page.locator("dialog h2")).not.toHaveText(first);
  await tap(page, "去过了");
  await tap(page, "关闭");
  await expect(page.locator(".card")).toHaveCount(1);
  await expect(page.locator(".card")).toContainText(first);
  await tap(page, "咖啡");
  await expect(page.locator(".card")).toHaveCount(
    first.includes("咖啡") ? 1 : 0,
  );
});
