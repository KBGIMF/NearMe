import { it, expect } from "vitest";
import { plan } from "../../src/Walk";
import { seed } from "../../src/demo";
import { backup, restore, demoPoint } from "../../src/domain";
it("按时间选最多站数和最短顺序，排除异系和未知坐标", () => {
  const rows = [350, 70, 210].map((x, i) => ({
    ...seed()[i],
    point: demoPoint(x),
  }));
  const all = [
    ...rows,
    { ...rows[0], point: null },
    { ...rows[1], point: { ...demoPoint(), crs: "GCJ02" as const } },
  ];
  expect(plan(null, all, 100, 5).stops).toEqual([]);
  expect(plan(demoPoint(), all, 13, 5).stops).toEqual([rows[1], rows[2]]);
  expect(plan(demoPoint(), all, 20, 5)).toEqual({
    stops: [rows[1], rows[2], rows[0]],
    total: 20,
    length: 350,
  });
});
it("手帐重复恢复不增加副本，拒绝非照片", () => {
  const p = {
    ...seed()[0],
    journal: [{ id: "v1", date: "2026-01-01", memo: "很好" }],
  };
  const raw = JSON.stringify(backup([p], "demo"));
  expect(restore(raw, "demo", [p]).places[0].journal).toEqual(p.journal);
  expect(() =>
    restore(
      raw.replace('"memo"', '"image":"data:text/html,1","memo"'),
      "demo",
      [],
    ),
  ).toThrow();
});
