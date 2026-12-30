import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import { repository } from "../../src/storage";
import { seed } from "../../src/demo";
import { createGateway } from "../../gateway/server.mjs";
it("隔离、持久化和事务", async () => {
  const a = repository("demo"),
    b = repository("personal");
  expect(await a.read()).toHaveLength(12);
  expect(await b.read()).toEqual([]);
  await expect(b.save(seed())).rejects.toThrow();
  const other = repository("demo");
  await other.read();
  const [first, second, third] = seed();
  await a.save([
    { ...first, note: "自己的备注", tags: undefined },
    { ...second, tags: [] },
    { ...third, name: "自定义名称", tags: undefined },
  ]);
  expect(await a.read()).toMatchObject([
    { note: "自己的备注", tags: first.tags },
    { tags: [] },
    { name: "自定义名称", tags: undefined },
  ]);
  await a.save([]);
  a.close();
  await expect(other.save(seed())).rejects.toThrow("stale");
  other.close();
  const c = repository("demo");
  expect(await c.read()).toEqual([]);
  c.close();
  b.close();
});
it("代理仅接收关键词和城市，限定区域并复核响应", async () => {
  let count = 0;
  const app = await createGateway(
    { AMAP_WEB_SERVICE_KEY: "fake" },
    async (url) => {
      count++;
      expect(url.searchParams.get("city_limit")).toBe("true");
      return Response.json({
        status: "1",
        pois: [
          { cityname: "上海市", name: "异地", location: "121,31" },
          { cityname: "杭州市", name: "本地", location: "120,30" },
        ],
      });
    },
  );
  const req = {
    method: "POST",
    url: "/api/places/search",
    payload: { name: "咖啡", city: "杭州" },
  };
  expect((await app.inject(req)).json()).toMatchObject([{ name: "本地" }]);
  expect(
    (
      await app.inject({
        ...req,
        payload: { ...req.payload, image: "private" },
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await app.inject({
        ...req,
        headers: { origin: "https://untrusted.example" },
      })
    ).statusCode,
  ).toBe(403);
  expect(count).toBe(1);
  await app.close();
});
