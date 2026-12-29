import { createGateway } from "./server.mjs";
import assert from "node:assert/strict";
if (!process.env.AMAP_WEB_SERVICE_KEY) {
  console.error("未配置地图服务 Key，未进行实测");
  process.exit(2);
}
const app = await createGateway();
const r = await app.inject({
  method: "POST",
  url: "/api/places/search",
  payload: { name: "浙江省博物馆", city: "杭州" },
});
assert.equal(r.statusCode, 200);
assert.ok(
  r.json().some((p) => p.city.includes("杭州") && p.point.crs === "GCJ02"),
);
await app.close();
console.log("杭州公开地标搜索通过");
