import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
const page = await b.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
page.on("dialog", (d) => d.accept());
const frames = [];
await mkdir("docs/screenshots", { recursive: true });
async function shot(name) {
  await page.waitForTimeout(400);
  const im = await page.screenshot({
    path: "docs/screenshots/" + name + ".png",
  });
  frames.push(await sharp(im).resize(320, 692).removeAlpha().raw().toBuffer());
}
const tap = (name) =>
  page.getByRole("button", { name, exact: true }).click({ timeout: 4000 });
try {
  await page.goto(process.env.PREVIEW || "http://127.0.0.1:48326");
  await page.locator(".card").first().waitFor();
  await shot("nearby");
  await tap("添加收藏");
  await tap("截图");
  await tap("试试双店攻略截图 ↗");
  await shot("screenshot");
  await tap("识别截图");
  await page.locator(".draft").first().waitFor();
  await shot("review");
  await tap("查找地点");
  await page.locator("dialog .option").first().click();
  await shot("branches");
  await tap("确认并收藏");
  await page.getByText("核对 1 个地点").waitFor();
  await tap("查找地点");
  await page.locator("dialog .option").first().click();
  await tap("确认并收藏");
  await page.locator("dialog").waitFor({ state: "detached" });
  await tap("地图 · 桂花咖啡 · 湖滨店");
  await shot("selection");
  await page.locator(".content").first().click();
  await shot("detail");
  await tap("去过了");
  await page.locator("dialog").evaluate((el) => (el.scrollTop = 0));
  await shot("visited");
  await sharp(Buffer.concat(frames), {
    raw: {
      width: 320,
      height: 692 * frames.length,
      channels: 3,
      pageHeight: 692,
    },
  })
    .gif({ delay: [2600, 2500, 3000, 3200, 2400, 3400, 2900], loop: 0 })
    .toFile("docs/weekend.gif");
} finally {
  await b.close();
}
