import { it, expect } from "vitest";
import { parse } from "../../src/parser";

it("美团分享保留分店名、地址、城市和链接", () => {
  expect(
    parse(
      "【美团】桂花咖啡（湖滨店）\n地址：杭州市湖滨路8号\nhttps://i.meituan.com/test",
    ),
  ).toMatchObject([
    {
      name: "桂花咖啡（湖滨店）",
      platform: "美团",
      city: "杭州",
      address: "杭州市湖滨路8号",
      url: "https://i.meituan.com/test",
    },
  ]);
});
it("小红书标题与口令分行，只生成一份草稿", () => {
  expect(
    parse(
      "小红书\n杭州青山书店 - 小茶 | 小红书\nhttps://xhslink.com/a/test，复制链接打开小红书",
    ),
  ).toMatchObject([
    {
      name: "青山书店",
      platform: "小红书",
      city: "杭州",
      url: "https://xhslink.com/a/test",
    },
  ]);
});
it("只有短链也能识别来源，保留用户待补充的店名", () => {
  expect(parse("https://m.dianping.com/shop/1")).toMatchObject([
    { platform: "大众点评", name: "", url: "https://m.dianping.com/shop/1" },
  ]);
});
