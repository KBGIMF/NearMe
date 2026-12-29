import Fastify from "fastify";
import limit from "@fastify/rate-limit";
import { z } from "zod";
import { pathToFileURL } from "node:url";
export async function createGateway(env = process.env, request = fetch) {
  const app = Fastify({ logger: false, bodyLimit: 4096 });
  await app.register(limit, { max: 30, timeWindow: "1 minute" });
  app.addHook("onRequest", async (req, res) => {
    res.header("Cache-Control", "no-store");
    if (
      req.headers["sec-fetch-site"] === "cross-site" ||
      (req.headers.origin &&
        req.headers.origin !== (env.APP_ORIGIN || "http://127.0.0.1:5173"))
    )
      return res.code(403).send({ error: "origin" });
  });
  app.setErrorHandler((err, req, res) =>
    res
      .code(err instanceof z.ZodError ? 400 : err.statusCode || 502)
      .send({ error: "request failed" }),
  );
  app.get("/health", async () => ({ ok: true }));
  const point = (str) => {
    const parts = str.split(",");
    const [x, y] = parts.map(Number);
    if (
      parts.length !== 2 ||
      !parts.every(Boolean) ||
      !(Math.abs(x) <= 180 && Math.abs(y) <= 90)
    )
      throw Error();
    return { x, y, crs: "GCJ02", origin: "amap" };
  };
  async function amap(path, params) {
    if (!env.AMAP_WEB_SERVICE_KEY) throw Error();
    const uri = new URL(path, "https://restapi.amap.com");
    uri.search = new URLSearchParams({
      ...params,
      key: env.AMAP_WEB_SERVICE_KEY,
    });
    const r = await request(uri, {
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    const body = await r.json();
    if (!r.ok || body.status !== "1") throw Error();
    return body;
  }
  app.post("/api/places/search", async (req) => {
    const { name, city } = z
      .strictObject({
        name: z.string().trim().min(1).max(100),
        city: z.string().trim().min(1).max(40),
      })
      .parse(req.body);
    const r = await amap("/v5/place/text", {
      keywords: name,
      region: city,
      city_limit: "true",
      page_size: "10",
    });
    return r.pois
      .filter(
        (p) =>
          p.cityname?.replace(/市$/, "") === city.replace(/市$/, "") &&
          p.location,
      )
      .map((p) => ({
        name: p.name,
        address: [p.adname, p.address]
          .filter((s) => typeof s === "string")
          .join(""),
        city: p.cityname,
        point: point(p.location),
      }));
  });
  app.post("/api/geo/convert", async (req) => {
    const { x, y } = z
      .strictObject({
        x: z.number().min(-180).max(180),
        y: z.number().min(-90).max(90),
      })
      .parse(req.body);
    return point(
      (
        await amap("/v3/assistant/coordinate/convert", {
          locations: x.toFixed(6) + "," + y.toFixed(6),
          coordsys: "gps",
        })
      ).locations,
    );
  });
  app.get("/_AMapService/*", async (req, res) => {
    const path = req.params["*"];
    if (
      !env.AMAP_JS_SECURITY_CODE ||
      !env.VITE_AMAP_JS_KEY ||
      req.query.key !== env.VITE_AMAP_JS_KEY ||
      !/^v[345]\/[a-zA-Z0-9/_-]+$/.test(path)
    )
      return res.code(403).send({});
    const url = new URL("https://restapi.amap.com/" + path);
    url.search = new URLSearchParams({
      ...req.query,
      jscode: env.AMAP_JS_SECURITY_CODE,
    });
    const r = await request(url, {
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    return res
      .code(r.status)
      .type("application/json")
      .send(await r.text());
  });
  return app;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const app = await createGateway();
  await app.listen({
    port: 4174,
    host: process.env.GATEWAY_HOST || "127.0.0.1",
  });
}
