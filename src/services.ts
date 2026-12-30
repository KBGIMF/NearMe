import { config, coord, type Point, type Candidate } from "./domain";
import { seed } from "./demo";
import { classify } from "./parser";
export function locate(maxError = 1000): Promise<Point & { accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject();
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (
          !Number.isFinite(c.accuracy) ||
          c.accuracy < 0 ||
          c.accuracy > maxError ||
          !Number.isFinite(c.latitude) ||
          !Number.isFinite(c.longitude)
        )
          return reject();
        resolve({
          accuracy: Math.ceil(c.accuracy),
          x: c.longitude,
          y: c.latitude,
          crs: "WGS84",
          origin: "own",
        });
      },
      reject,
      { timeout: 9000, maximumAge: 0, enableHighAccuracy: true },
    );
  });
}
async function api(path: string, data: unknown) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });
  if (!r.ok || !r.headers.get("content-type")?.includes("application/json"))
    throw Error("地图服务暂不可用，请检查代理、密钥或额度。可先暂存。");
  return r.json();
}
export async function convert(p: Point) {
  if (p.crs !== "WGS84") return p;
  return coord.parse(await api("geo/convert", { x: p.x, y: p.y }));
}
export async function search(
  name: string,
  city: string,
  demo: boolean,
): Promise<Candidate[]> {
  const clean = (s: string) => s.replace(/[ ·]/g, "");
  if (demo)
    return seed().filter(
      (p) =>
        city.replace(/市$/, "") === p.city &&
        clean(p.name).includes(clean(name)),
    );
  if (!config.online) return [];
  const result: {
    name: string;
    address: string;
    city: string;
    point: Point;
  }[] = await api("places/search", { name, city });
  return result.map((p) => ({
    ...p,
    point: coord.parse(p.point),
    category: classify(p.name),
  }));
}
