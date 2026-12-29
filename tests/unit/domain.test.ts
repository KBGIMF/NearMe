import { expect, it } from "vitest";
import { parse } from "../../src/parser";
import {
  distance,
  nearby,
  demoPoint,
  why,
  duplicate,
  backup,
  restore,
  merge,
  navigation,
  link,
} from "../../src/domain";
import { seed } from "../../src/demo";
import { search } from "../../src/services";
it("短链接保留，不推测门店", () =>
  expect(parse("https://xhslink.com/a/b")[0]).toMatchObject({
    name: "",
    url: "https://xhslink.com/a/b",
    platform: "小红书",
  }));
it("多店与理由", () =>
  expect(parse("杭州周末攻略\n① 桂花咖啡，靠窗\n② 小巷面馆")).toMatchObject([
    { name: "桂花咖啡", reason: "靠窗", city: "杭州" },
    { name: "小巷面馆", city: "杭州" },
  ]));
it("同名跨城、未知门店", async () => {
  expect(await search("桂花咖啡", "上海", true)).toEqual([]);
  expect(await search("桂花咖啡", "杭州", true)).toHaveLength(2);
  expect(await search("不存在的店", "杭州", true)).toHaveLength(0);
});
it("边界按未取整的距离判断", () => {
  const rows = [1999, 2000, 2001].map((d) => ({
    ...seed()[0],
    point: demoPoint(d, 0),
  }));
  expect(nearby(rows, demoPoint(), 2000)).toEqual(rows.slice(0, 2));
});
it("坐标系与导航", () => {
  const a = { ...demoPoint(), origin: "own" as const, crs: "WGS84" as const };
  expect(distance(a, { ...a, x: 1 })).toBeCloseTo(111194.93, 1);
  expect(distance(a, { ...a, crs: "GCJ02" })).toBe(Infinity);
  expect(navigation(seed()[0])).toBe(null);
  expect(navigation({ ...seed()[0], point: { ...a, crs: "GCJ02" } })).toContain(
    "navigation",
  );
});
it("相邻商户不自动合并，重复来源保留备注", () => {
  const a = seed()[0],
    b = { ...a, id: "b", note: "新增" };
  expect(
    why({
      ...a,
      sources: [...a.sources, { ...a.sources[0], id: "new", reason: "" }],
    }),
  ).toContain("靠窗");
  expect(duplicate(a, { ...b, name: "另一家" })).toBe(false);
  expect(merge({ ...a, note: "原有" }, b)).toMatchObject({
    note: "原有\n新增",
    sources: a.sources,
  });
});
it("备份可重复恢复及严格隔离", () => {
  const places = seed(),
    raw = JSON.stringify(backup(places, "demo"));
  expect(restore(raw, "demo", places).places).toEqual(places);
  expect(() => restore(raw, "personal", [])).toThrow();
  expect(() => restore('{"schemaVersion":2}', "demo", [])).toThrow();
  expect(link.safeParse("javascript:alert(1)").success).toBe(false);
  expect(link.safeParse("https://a:b@example.org").success).toBe(false);
});
it("受限坐标不进入备份", () => {
  const a = seed()[0];
  expect(
    backup(
      [{ ...a, point: { origin: "amap", crs: "GCJ02", x: 120, y: 30 } }],
      "personal",
    ).places[0].point,
  ).toBeNull();
});
