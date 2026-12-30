import { test, expect } from "@playwright/test";
test("散步跳站、照片手帐持久化与删除", async ({ page: p }) => {
  const tap = (name: string) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.goto("/");
  await tap("散步路线");
  await expect(p.locator(".leg")).toHaveCount(4);
  const first = await p.locator(".leg strong").first().innerText();
  await tap("跳过");
  await expect(p.locator(".leg").filter({ hasText: first })).toHaveCount(0);
  await tap("关闭");
  await p.locator(".content").first().click();
  await tap("探店手帐 · 0 篇");
  await p.getByPlaceholder(/写下这次/).fill("桂花飘香");
  await p.locator("input[type=file]").setInputFiles("public/example.png");
  await expect(p.locator(".memory")).toHaveAttribute(
    "src",
    /^data:image\/jpeg/,
  );
  await tap("保存手帐");
  await expect(p.locator(".memoryCard")).toContainText("桂花飘香");
  await p.reload();
  await tap("我的收藏");
  await tap("手帐");
  await expect(p.locator(".memory")).toBeVisible();
  await p.locator(".memoryCard button").click();
  await tap("编辑手帐");
  await p.getByPlaceholder(/写下这次/).fill("下次再来");
  await tap("保存手帐修改");
  await expect(p.locator(".memoryCard")).toContainText("下次再来");
  p.once("dialog", (d) => d.accept());
  await tap("删除手帐");
  await expect(p.locator(".memoryCard")).toHaveCount(0);
});
