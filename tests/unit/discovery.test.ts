import { it, expect } from "vitest";
import {
  demoPoint,
  backup,
  restore,
  drawPlace,
  merge,
  nearby,
  splitTags,
} from "../../src/domain";
import { parseScreenshots } from "../../src/parser";
import { seed } from "../../src/demo";

it("多张图的城市、来源和链接独立", () => {
  const rows = parseScreenshots(
    ["杭州周末攻略\n桂花咖啡", "", "小巷面馆"],
    "https://example.org",
  );
  expect(rows).toMatchObject([
    { name: "桂花咖啡", city: "杭州", platform: "截图 · 图 1", url: "" },
    { name: "小巷面馆", city: "", platform: "截图 · 图 3", url: "" },
  ]);
  expect(parseScreenshots(["小巷面馆"], "https://example.org")[0].url).toBe(
    "https://example.org",
  );
});
it("合并与回导标签去重，旧版无标签记录可用", () => {
  const [a] = seed();
  const tags = splitTags(" #周末，周末、雨天, 约会");
  expect(tags).toEqual(["周末", "雨天", "约会"]);
  const combined = merge(a, { ...a, tags });
  expect(combined.tags).toEqual(["适合独处", "周末", "雨天", "约会"]);
  const json = JSON.stringify(backup([combined], "demo"));
  expect(restore(json, "demo", [combined]).places[0].tags).toEqual(
    combined.tags,
  );
  expect(
    restore(
      JSON.stringify(backup([{ ...a, tags: undefined }], "demo")),
      "demo",
      [],
    ).places[0].tags,
  ).toBeUndefined();
});
it("附近抽选只用当前未访问候选，有其他选择时不连续重复", () => {
  const [a, b, c] = seed();
  expect(
    drawPlace([
      { ...a, visited: new Date().toISOString() },
      { ...b, point: null },
    ]),
  ).toBeUndefined();
  expect(drawPlace(nearby([a, b, c], demoPoint(), 530), a.id)?.id).toBe(b.id);
  expect(drawPlace([a], a.id)?.id).toBe(a.id);
});
