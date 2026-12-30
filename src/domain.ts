import { z } from "zod";
export const categories = [
  "咖啡",
  "美食",
  "展览",
  "拍照",
  "书店",
  "其他",
] as const;
export type Category = (typeof categories)[number];
export type Mode = "demo" | "personal";
export const uid = () => crypto.randomUUID();
const text = z.string().max(240);
const id = z
  .string()
  .min(1)
  .max(90)
  .regex(/^[\w-]+$/);
export const link = z
  .url({ protocol: /^https?$/ })
  .max(2048)
  .refine(
    (s) => URL.canParse(s) && !new URL(s).username && !new URL(s).password,
  );
export const coord = z
  .object({
    x: z.number(),
    y: z.number(),
    crs: z.enum(["DEMO", "WGS84", "GCJ02"]),
    origin: z.enum(["demo", "own", "amap"]),
  })
  .refine((p) =>
    p.crs === "DEMO"
      ? p.origin === "demo" && Math.max(Math.abs(p.x), Math.abs(p.y)) <= 50000
      : p.origin !== "demo" &&
        Math.abs(p.x) <= 180 &&
        Math.abs(p.y) <= 90 &&
        (p.origin !== "amap" || p.crs === "GCJ02"),
  );
export type Point = z.infer<typeof coord>;
export const demoPoint = (x = 0, y = 0): Point => ({
  x,
  y,
  crs: "DEMO",
  origin: "demo",
});
const source = z.object({
  id,
  platform: text,
  reason: z.string().max(1500),
  url: z.union([link, z.literal("")]),
  excerpt: z.string().max(1500),
  at: z.iso.datetime(),
  batchIndex: z.number().int().nonnegative().optional(),
});
export type Source = z.infer<typeof source>;
export function splitTags(text: string) {
  return [
    ...new Set(
      text
        .split(/[，,、\n]+/)
        .map((t) => t.trim().replace(/^#+/, "").trim())
        .filter(Boolean),
    ),
  ];
}
export const backupLimit = 48000000;
const visit = z.object({
  id,
  date: z.iso.date(),
  memo: z.string().max(1500),
  image: z
    .string()
    .max(750000)
    .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/)
    .optional(),
});
export type Visit = z.infer<typeof visit>;
export const record = z.object({
  id,
  name: text.min(1),
  city: text,
  address: text,
  category: z.enum(categories),
  point: coord.nullable(),
  tags: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(18)
        .regex(/^[^，,、\n]+$/),
    )
    .max(48)
    .transform((tags) => [...new Set(tags)])
    .optional(),
  note: z.string().max(1500),
  sources: z.array(source).min(1).max(300),
  journal: z
    .array(visit)
    .max(500)
    .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length)
    .optional(),
  visited: z.iso.datetime().nullable(),
  photo: z.number().int().min(0).max(8).optional(),
});
export type Place = z.infer<typeof record>;
export type Candidate = Pick<
  Place,
  "name" | "city" | "address" | "point" | "category" | "photo" | "tags"
>;
export const last = (p: Place) => p.sources[p.sources.length - 1];
export const why = (p: Place) =>
  p.note ||
  p.sources
    .slice()
    .reverse()
    .find((s) => s.reason)?.reason ||
  "还没有写下想去的理由";
export const config = {
  store: import.meta.env.VITE_AMAP_STORAGE === "allowed",
  export: import.meta.env.VITE_AMAP_EXPORT === "allowed",
  online: import.meta.env.VITE_AMAP_SEARCH === "true",
  js: import.meta.env.VITE_AMAP_JS_KEY as string | undefined,
};
export function distance(a?: Point | null, b?: Point | null) {
  if (!a || !b || a.crs !== b.crs) return Infinity;
  if (a.crs === "DEMO") return Math.hypot(a.x - b.x, a.y - b.y);
  const rad = Math.PI / 180,
    lat = (b.y - a.y) * rad,
    lon = (b.x - a.x) * rad;
  const h =
    Math.sin(lat / 2) ** 2 +
    Math.cos(a.y * rad) * Math.cos(b.y * rad) * Math.sin(lon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const displayDistance = (d: number) =>
  !isFinite(d)
    ? "距离未知"
    : d < 1000
      ? Math.round(d) + " m"
      : (d / 1000).toFixed(1) + " km";
export function nearby(places: Place[], center: Point | null, radius: number) {
  return places
    .filter((p) => distance(p.point, center) <= radius)
    .sort(
      (a, b) =>
        Number(!!a.visited) - Number(!!b.visited) ||
        distance(a.point, center) - distance(b.point, center),
    );
}
export function drawPlace(list: Place[], previous?: string) {
  const options = list.filter((p) => p.point && !p.visited);
  const pool =
    options.length > 1 ? options.filter((p) => p.id !== previous) : options;
  return pool[Math.floor(Math.random() * pool.length)];
}
export function duplicate(a: Place, b: Place) {
  return (
    a.id === b.id ||
    !!(
      a.city &&
      a.name === b.name &&
      a.city === b.city &&
      a.address &&
      a.address === b.address &&
      (!a.point || !b.point || distance(a.point, b.point) < 60)
    )
  );
}
export function merge(a: Place, b: Place): Place {
  const ids = new Set(a.sources.map((s) => s.id));
  const sources = [
    ...a.sources,
    ...b.sources.filter((s) => !ids.has(s.id)),
  ].sort((x, y) => x.at.localeCompare(y.at));
  const note = [...new Set([...a.note.split("\n"), ...b.note.split("\n")])]
    .filter(Boolean)
    .join("\n");
  return record.parse({
    ...a,
    point: a.point ?? b.point,
    visited: [a.visited, b.visited].filter(Boolean).sort().at(-1) ?? null,
    journal:
      a.journal || b.journal
        ? [
            ...new Map(
              [...(b.journal || []), ...(a.journal || [])].map((v) => [
                v.id,
                v,
              ]),
            ).values(),
          ]
        : undefined,
    tags:
      a.tags || b.tags
        ? [...new Set([...(a.tags || []), ...(b.tags || [])])]
        : undefined,
    sources,
    note,
  });
}
export function withoutProvider(p: Place): Place {
  return {
    ...p,
    name: last(p).excerpt || "待补充地点",
    address: "",
    point: null,
  };
}
export function backup(places: Place[], mode: Mode) {
  return {
    schemaVersion: 1,
    mode,
    exportedAt: new Date().toISOString(),
    places: places.map((p) =>
      p.point?.origin === "amap" && !config.export ? withoutProvider(p) : p,
    ),
  };
}
export function restore(raw: string, mode: Mode, current: Place[]) {
  if (raw.length > backupLimit) throw Error();
  const data = z
    .object({
      schemaVersion: z.literal(1),
      mode: z.literal(mode),
      places: z.array(record).max(5000),
    })
    .parse(JSON.parse(raw));
  const places = [...current];
  let merged = 0;
  for (const p of data.places) {
    if (
      p.point &&
      ((mode === "demo") !== (p.point.crs === "DEMO") ||
        (p.point.origin === "amap" && (!config.store || !config.export)))
    )
      throw Error();
    if (mode === "personal") delete p.photo;
    const i = places.findIndex((q) => duplicate(q, p));
    if (i < 0) places.push(p);
    else {
      places[i] = merge(places[i], p);
      merged++;
    }
  }
  return { places, merged, added: data.places.length - merged };
}
export function navigation(p: Place) {
  if (!p.point || p.point.crs === "DEMO") return null;
  const { x, y, crs } = p.point;
  const url = new URL(
    "https://uri.amap.com/" + (crs === "GCJ02" ? "navigation" : "marker"),
  );
  url.searchParams.set("src", "NearMe");
  url.searchParams.set("callnative", "1");
  if (crs === "GCJ02") url.searchParams.set("to", x + "," + y);
  else {
    url.searchParams.set("coordinate", "wgs84");
    url.searchParams.set("position", x + "," + y);
  }
  return url.href;
}
