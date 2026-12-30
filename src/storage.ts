import Dexie from "dexie";
import {
  backupLimit,
  config,
  record,
  withoutProvider,
  type Place,
  type Mode,
} from "./domain";
import { seed, withDemoTags } from "./demo";
export function repository(mode: Mode) {
  let revision = 0;
  const db = new Dexie("near-me-" + mode);
  db.version(1).stores({ places: "id", meta: "key" });
  const places = db.table<Place>("places"),
    meta = db.table("meta");
  return {
    async read() {
      return db.transaction("rw", places, meta, async () => {
        if (!(await meta.get("ready"))) {
          if (mode === "demo") await places.bulkPut(seed());
          await meta.put({ key: "ready" });
        }
        revision = (await meta.get("revision"))?.value ?? 0;
        const rows = await places.toArray();
        if (mode === "demo") return withDemoTags(rows);
        return rows.map((p) =>
          p.point?.origin === "amap" && !config.store ? withoutProvider(p) : p,
        );
      });
    },
    async save(data: Place[]) {
      const rows = data.map((p) => record.parse(p));
      if (
        rows.some(
          (p) =>
            p.point &&
            ((p.point.crs === "DEMO") !== (mode === "demo") ||
              (p.point.origin === "amap" && !config.store)),
        )
      )
        throw Error("地点来源不匹配");
      if (
        rows.length > 5000 ||
        new Blob([JSON.stringify(rows)]).size > backupLimit - 1024
      )
        throw Error("超过备份上限");
      const next = revision + 1;
      await db.transaction("rw", places, meta, async () => {
        if (((await meta.get("revision"))?.value ?? 0) !== revision)
          throw Error("stale");
        await places.clear();
        await places.bulkPut(rows);
        await meta.put({ key: "revision", value: next });
      });
      revision = next;
    },
    close: () => db.close(),
  };
}
