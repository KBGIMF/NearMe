import { test, expect } from "@playwright/test";
test("手机定位检查开关、重试、精度与关闭后的迟到回调", async ({ page: p }) => {
  await p.addInitScript(() => {
    let count = 0;
    Object.assign(window, {
      NearMe: {
        locate(id: number) {
          const n = ++count;
          setTimeout(
            () =>
              window.dispatchEvent(
                new CustomEvent("near-position", {
                  detail: {
                    id,
                    result:
                      n === 1
                        ? { error: "disabled" }
                        : {
                            x: 120,
                            y: 30,
                            crs: "WGS84",
                            accuracy: n === 2 ? 7 : 23,
                            origin: "own",
                          },
                  },
                }),
              ),
            n === 3 ? 900 : 30,
          );
        },
        cancel() {},
        settings() {},
        supportsAMap() {
          return true;
        },
      },
    });
  });
  await p.goto("/");
  const locate = p.getByRole("button", { name: "使用当前位置" });
  await p.locator(".mapLocation").click();
  await locate.click();
  await expect(p.getByRole("alert")).toContainText("系统定位已关闭");
  await expect(p.getByText("系统定位设置")).toBeVisible();
  await locate.click();
  await expect(p.locator(".mapLocation")).toContainText("±7 m");
  await p.locator(".controls button").last().click();
  await locate.click();
  await p.getByLabel("关闭", { exact: true }).click();
  await p.waitForTimeout(1100);
  await expect(p.locator(".mapLocation")).toContainText("±7 m");
});
test("外部分享直接进入核对，主动保存后在个人收藏可找回", async ({
  page: p,
}) => {
  await p.addInitScript(() => Object.assign(window, { NearMe: { save() {} } }));
  await p.route("**/incoming", (route) =>
    route.fulfill({
      json: {
        text: "【美团】桂花咖啡（湖滨店） https://i.meituan.com/test",
        count: 0,
      },
    }),
  );
  await p.goto("/#share");
  await expect(p.getByLabel("地点名称")).toHaveValue("桂花咖啡（湖滨店）");
  await expect(p.locator(".card")).toHaveCount(0);
  await p.getByText("先收藏，稍后确认位置").click();
  await expect(p.locator(".card")).toContainText("美团");
  await p.reload();
  await p.locator(".bottom button").last().click();
  await p.locator(".content").first().click();
  await expect(p.locator("dialog a")).toHaveAttribute(
    "href",
    "https://i.meituan.com/test",
  );
});
