import { useState } from "react";
import { uid, type Place, type Visit } from "./domain";
function today() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
async function thumbnail(file: File) {
  if (
    file.size > 12582912 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error();
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 960 / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.76);
    if (url.length > 750000) throw Error();
    return url;
  } finally {
    img.close();
  }
}
export function Journal({
  places,
  place,
  open,
  save,
}: {
  places: Place[];
  place?: Place;
  open: (p: Place) => void;
  save: (p: Place) => Promise<boolean>;
}) {
  const fresh = (): Visit => ({ id: uid(), date: today(), memo: "" });
  const [entry, set] = useState(fresh),
    [busy, wait] = useState(false);
  const rows = (place ? [place] : places)
    .flatMap((p) => (p.journal || []).map((v) => ({ p, v })))
    .sort((a, b) => b.v.date.localeCompare(a.v.date));
  async function update(remove?: string) {
    if (!place) return;
    const journal = (place.journal || []).filter(
      (v) => v.id !== (remove || entry.id),
    );
    if (!remove) journal.push(entry);
    journal.sort((a, b) => b.date.localeCompare(a.date));
    wait(true);
    if (
      (await save({
        ...place,
        journal,
        visited: remove
          ? place.visited
          : new Date(journal[0].date + "T12:00:00").toISOString(),
      })) &&
      (!remove || entry.id === remove)
    )
      set(fresh());
    wait(false);
  }
  return (
    <div className="flow">
      {place && (
        <>
          <h2>{place.name}</h2>
          <label>
            到店日期
            <input
              type="date"
              max={today()}
              value={entry.date}
              onChange={(e) => set({ ...entry, date: e.target.value })}
            />
          </label>
          <textarea
            placeholder="写下这次探店的心得"
            maxLength={1500}
            value={entry.memo}
            onChange={(e) => set({ ...entry, memo: e.target.value })}
          />
          {entry.image ? (
            <>
              <img className="memory" src={entry.image} alt="照片预览" />
              <button
                disabled={busy}
                onClick={() => set({ ...entry, image: undefined })}
              >
                移除照片
              </button>
            </>
          ) : (
            <label className="upload">
              添加到店照片
              <input
                type="file"
                disabled={busy}
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (!f) return;
                  wait(true);
                  try {
                    const image = await thumbnail(f);
                    set((v) => ({ ...v, image }));
                  } catch {
                    alert("请换一张 12 MB 内的 JPG、PNG 或 WebP 小图");
                  } finally {
                    wait(false);
                  }
                }}
              />
            </label>
          )}
          <small>
            仅在本机保存压缩图，明文备份包含照片。保存会标为去过，删除手帐保留盖章。
          </small>
          <button
            className="primary full"
            disabled={
              busy ||
              !entry.date ||
              entry.date > today() ||
              (!entry.image && !entry.memo.trim())
            }
            onClick={() => update()}
          >
            {rows.some((r) => r.v.id === entry.id)
              ? "保存手帐修改"
              : "保存手帐"}
          </button>
        </>
      )}
      {!rows.length && !place && (
        <p>还没有手帐。打开任意收藏详情，写下第一次探店的感受。</p>
      )}
      {rows.map(({ p, v }) => (
        <section className="memoryCard" key={p.id + ":" + v.id}>
          <small>{v.date}</small>
          {!place && (
            <button className="link" onClick={() => open(p)}>
              {p.name} ↗
            </button>
          )}
          {v.image && (
            <img
              className="memory"
              src={v.image}
              alt="到店照片"
              loading="lazy"
            />
          )}
          <p>{v.memo}</p>
          {place && (
            <div className="row">
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  set(v);
                  document.querySelector("dialog")?.scrollTo(0, 0);
                }}
              >
                编辑手帐
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={() => {
                  if (confirm("删除这篇手帐及照片？")) update(v.id);
                }}
              >
                删除手帐
              </button>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
