import { config, coord, type Point, type Candidate } from "./domain";
import { seed } from "./demo";
import { classify } from "./parser";
type Fix = Point & { accuracy: number };
type Host = {
  paste: () => string;
  locate: (id: number, max: number, online: boolean) => void;
  cancel: (id: number) => void;
  settings: (system: boolean) => void;
  supportsAMap: () => boolean;
};
export const host = (
  globalThis as typeof globalThis & { NearMe?: Partial<Host> }
).NearMe;
let serial = 0;
const messages: Record<string, string> = {
  denied: "未获位置权限。请允许使用应用时访问位置，并打开精确位置。",
  disabled: "系统定位已关闭，请打开手机的位置服务后重试。",
  approximate: "目前仅允许大致位置，请在应用权限中开启精确位置。",
  timeout: "定位超时，请靠近窗边或移至室外再试。",
  unavailable: "无法获取精确位置，请检查系统定位服务和网络后重试。",
  key: "高德鉴权失败，请核对 Android Key、包名和签名 SHA-1。",
  sdk: "高德暂时无法定位，请检查网络或使用系统定位。",
  crs: "未取得高德坐标，请使用系统定位。",
  cancelled: "定位已取消。",
};
export function locationError(e: unknown) {
  return e instanceof Error ? e.message : messages.unavailable;
}
export function locate(
  maxError = 1000,
  signal?: AbortSignal,
  assisted = false,
): Promise<Fix> {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    let done = false;
    const timer = setTimeout(() => fail("timeout"), 60000);
    function cleanup() {
      done = true;
      clearTimeout(timer);
      window.removeEventListener("near-position", receive);
      signal?.removeEventListener("abort", cancel);
      host?.cancel?.(id);
    }
    function fail(code: string) {
      if (done) return;
      cleanup();
      reject(new Error(messages[code] || messages.unavailable));
    }
    function cancel() {
      fail("cancelled");
    }
    function finish(data: Fix) {
      if (done) return;
      const parsed = coord.safeParse(data);
      if (
        !parsed.success ||
        !Number.isFinite(data.accuracy) ||
        data.accuracy < 0 ||
        (assisted
          ? data.origin !== "amap" || data.crs !== "GCJ02"
          : data.origin !== "own" || data.crs !== "WGS84")
      )
        return fail("unavailable");
      cleanup();
      if (data.accuracy > maxError)
        return reject(
          new Error(
            "当前误差约 " +
              Math.ceil(data.accuracy) +
              " 米，需要 " +
              maxError +
              " 米以内。请开启精确位置或移到开阔处重试。",
          ),
        );
      resolve({ ...parsed.data, accuracy: Math.ceil(data.accuracy) });
    }
    function receive(event: Event) {
      const detail = (event as CustomEvent).detail;
      if (detail?.id !== id) return;
      if (detail.result?.error) fail(detail.result.error);
      else finish(detail.result);
    }
    if (signal?.aborted) return cancel();
    signal?.addEventListener("abort", cancel, { once: true });
    if (host?.locate) {
      window.addEventListener("near-position", receive);
      try {
        host.locate(id, maxError, assisted);
      } catch {
        fail("unavailable");
      }
      return;
    }
    if (!navigator.geolocation) return fail("unavailable");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) =>
        finish({
          x: c.longitude,
          y: c.latitude,
          accuracy: c.accuracy,
          crs: "WGS84",
          origin: "own",
        }),
      (e) =>
        fail(
          e?.code === 1 ? "denied" : e?.code === 3 ? "timeout" : "unavailable",
        ),
      { timeout: 25000, maximumAge: 0, enableHighAccuracy: true },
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
