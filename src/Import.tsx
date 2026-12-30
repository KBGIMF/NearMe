import { useEffect, useState, useRef } from "react";
import {
  ImagePlus,
  LocateFixed,
  ClipboardPaste,
  PenLine,
  Plus,
  ChevronRight,
  Trash2,
  MapPin,
} from "lucide-react";
import {
  categories,
  config,
  coord,
  link,
  uid,
  demoPoint,
  type Point,
  type Place,
  type Candidate,
} from "./domain";
import { parse, blank, parseScreenshots, type Draft } from "./parser";
import { Screenshots } from "./Screenshots";
import { Tags } from "./Tags";
import { locate, search, locationError, host } from "./services";
import { MapView } from "./Map";
import { PlaceFields, Coordinates } from "./forms";
const example = "杭州湖滨那家桂花咖啡，下次想去坐靠窗的位置";
export function ImportPlace({
  demo,
  save,
  stash,
  close,
  edit,
  shared,
}: {
  demo: boolean;
  stash: (rows: Place[]) => Promise<boolean>;
  save: (p: Place, useAsCenter?: boolean) => Promise<boolean>;
  close: () => void;
  edit?: Place;
  shared?: { text: string; files: File[] };
}) {
  const [tab, setTab] = useState(edit ? 2 : shared?.files.length ? 1 : 0);
  const [text, setText] = useState(shared?.text || "");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [incoming] = useState(() =>
    shared?.text && !shared.files.length ? parse(shared.text) : null,
  );
  const [drafts, setDrafts] = useState<Draft[]>(
    incoming ??
      (edit
        ? [
            {
              ...blank(),
              name: edit.name,
              address: edit.address,
              city: edit.city,
              category: edit.category,
              reason: edit.note,
              tags: edit.tags,
              platform: "补充信息",
            },
          ]
        : []),
  );
  const [stage, setStage] = useState<"input" | "review" | "match">(
    edit || incoming ? "review" : "input",
  );
  const [results, setResults] = useState<Candidate[]>([]);
  const [chosen, setChosen] = useState<Candidate>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ocrPages, setOcrPages] = useState<string[]>([]);
  const [accuracy, setAccuracy] = useState<number>();
  const [ocrNote, setOcrNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [manual, setManual] = useState(false);
  const [pos, setPos] = useState<Point | null>(null);
  useEffect(() => {
    document.querySelector("dialog")?.scrollTo(0, 0);
  }, [stage]);
  const d = drafts[0];
  function review(rows: Draft[]) {
    setDrafts(rows);
    setStage("review");
    setError("");
  }
  function reviewImages(pages: string[], note: string) {
    setOcrPages(pages);
    const prior = text.match(/https?:\/\/[^\s，。；！、<>”]+/i)?.[0];
    setOcrNote(
      note +
        (prior && pages.length > 1 && !note.includes("多图未自动关联")
          ? " 多图未自动关联粘贴的链接，请逐条核对来源。"
          : ""),
    );
    review(parseScreenshots(pages, prior));
  }
  async function useHere() {
    setBusy("正在定位…");
    setError("");
    setChosen(undefined);
    setPos(null);
    setAccuracy(undefined);
    setManual(false);
    try {
      controller.current = new AbortController();
      const { accuracy, ...pt } = await locate(100, controller.current.signal);
      setAccuracy(accuracy);
      setPos(pt);
    } catch (e) {
      setError("未能获取位置。" + locationError(e));
    } finally {
      setBusy("");
    }
  }
  function change(i: number, item: Draft) {
    setDrafts(drafts.map((a, j) => (j === i ? item : a)));
  }
  async function find() {
    if (
      !d.name.trim() ||
      !d.city.trim() ||
      (d.url && !link.safeParse(d.url).success)
    ) {
      setError("请填写地点名称、城市并检查链接。城市不确定时可以先暂存。");
      return;
    }
    setBusy("查找中…");
    setError("");
    setManual(false);
    setAccuracy(undefined);
    setChosen(undefined);
    setPos(null);
    setResults([]);
    try {
      const list = await search(d.name.trim(), d.city.trim(), demo);
      setResults(list);
      setStage("match");
    } catch {
      setStage("match");
      setError("未能完成检索，请修改关键词、手动选点或暂存。");
    } finally {
      setBusy("");
    }
  }
  function makePlace(d: Draft, p?: Candidate): Place {
    const origin = p?.point?.origin;
    const sessionOnly = origin === "amap" && !config.store;
    const source = {
      id: uid(),
      at: new Date().toISOString(),
      reason: d.reason.trim(),
      url: d.url,
      platform: d.platform || "手动",
      excerpt: d.name.trim(),
    };
    const row: Place = {
      id: edit?.id || uid(),
      name: (!sessionOnly && p?.name) || d.name.trim() || "待补充地点",
      city: d.city.trim(),
      category: d.category === "其他" ? p?.category || "其他" : d.category,
      address: (!sessionOnly && p?.address) || d.address,
      point: sessionOnly ? null : p?.point || null,
      sources: [...(edit?.sources || []), source],
      note: d.reason || edit?.note || "",
      journal: edit?.journal,
      visited: edit?.visited || null,
      photo: demo ? p?.photo : undefined,
      tags: d.tags ?? (demo ? p?.tags : undefined),
    };
    return row;
  }
  async function commit(p?: Candidate, batch = false) {
    const rows = batch ? drafts : [d];
    if (saving || busy) return;
    if (rows.some((row) => !row.name.trim() && !row.url)) {
      setError("请为每条记录填写地点名称或链接。");
      return;
    }
    if (rows.some((row) => row.url && !link.safeParse(row.url).success)) {
      setError("链接无效，请检查或移除");
      return;
    }
    setSaving(true);
    try {
      if (batch) {
        const at = new Date().toISOString();
        const records = rows.map((row, batchIndex) => {
          const place = makePlace(row);
          Object.assign(place.sources[0], { at, batchIndex });
          return place;
        });
        if (await stash(records)) close();
        return;
      }
      if (!(await save(makePlace(d, p), !!p?.point && accuracy !== undefined)))
        return;
      if (drafts.length === 1) {
        close();
        return;
      }
    } finally {
      setSaving(false);
    }
    setDrafts(drafts.slice(1));
    setOcrPages([]);
    setText("");
    setOcrNote("");
    setStage("review");
    setError("");
  }
  const mapCenter =
    pos || chosen?.point || results[0]?.point || (demo ? demoPoint() : null);
  const mapPlaces = results.map((v, i) => ({
    ...v,
    id: String(i),
    visited: null,
    note: "",
    sources: [],
  }));
  const restricted = chosen?.point?.origin === "amap" && !config.store;
  return (
    <div className="flow">
      {demo && (
        <div className="notice">
          演示空间 · 请用示例素材，个人内容请切换到「我的地图」
        </div>
      )}
      {stage === "input" && (
        <>
          <h2>把想去的地方留下来</h2>
          <div className="tabs">
            {[ClipboardPaste, ImagePlus, PenLine].map((I, i) => (
              <button
                key={i}
                className={tab === i ? "on" : ""}
                disabled={!!busy}
                onClick={() => {
                  setTab(i);
                  setError("");
                }}
              >
                <I size={17} />
                {["粘贴内容", "截图", "手动"][i]}
              </button>
            ))}
          </div>
          {tab === 0 && (
            <>
              {host && (
                <button
                  className="soft full"
                  onClick={async () => {
                    try {
                      const value = host?.paste
                        ? host.paste()
                        : await navigator.clipboard.readText();
                      if (!value.trim() || value.length > 12000) throw Error();
                      setText(value);
                      review(parse(value));
                    } catch {
                      setError("无法读取剪贴板，请长按输入框粘贴。");
                    }
                  }}
                >
                  粘贴并提取地点
                </button>
              )}
              <textarea
                aria-label="分享内容"
                rows={6}
                placeholder="粘贴小红书、抖音、微信分享文字或链接…"
                maxLength={12000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              {demo && (
                <button className="link" onClick={() => setText(example)}>
                  试试湖滨咖啡的示例文字 ↗
                </button>
              )}
              <p>
                可直接切换到截图补充原链接。只解析提供的文字。仅有链接时，保留原链接并手动补充地点。
              </p>
              <button
                className="primary full"
                disabled={!text.trim()}
                onClick={() => review(parse(text))}
              >
                提取地点 <ChevronRight />
              </button>
            </>
          )}
          {tab === 1 && (
            <Screenshots
              initial={shared?.files}
              demo={demo}
              busy={busy}
              setBusy={setBusy}
              review={reviewImages}
            />
          )}
          {tab === 2 && (
            <>
              <p>填写名称与城市后选择分店，也可以暂存，稍后补充。</p>
              <button
                className="primary full"
                onClick={() => review([blank()])}
              >
                填写地点
              </button>
            </>
          )}
        </>
      )}
      {stage === "review" && (
        <>
          {incoming && (
            <p className="pickNote">
              来自
              {drafts[0].platform === "粘贴"
                ? "系统分享"
                : drafts[0].platform}{" "}
              ·{" "}
              {drafts[0].name
                ? "核对后可直接暂存"
                : "只有链接，可补充店名或直接暂存"}
            </p>
          )}
          <h2>{edit ? "重新确认地点" : "核对 " + drafts.length + " 个地点"}</h2>
          {incoming && drafts.length === 1 && (
            <button
              className="primary full"
              disabled={saving || !!busy || (!d.name.trim() && !d.url)}
              onClick={() => commit()}
            >
              先收藏，稍后确认位置
            </button>
          )}
          {drafts.length > 1 && (
            <div className="summaryList">
              {drafts.map((item, i) => (
                <button
                  className="soft"
                  key={i}
                  onClick={() =>
                    document
                      .querySelectorAll(".draft")
                      [i].scrollIntoView({ block: "center" })
                  }
                >
                  {i + 1} · {item.name || "待补充"}
                </button>
              ))}
            </div>
          )}
          {tab === 1 && ocrNote && <p className="notice">{ocrNote}</p>}
          {tab === 1 &&
            ocrPages.map(
              (page, i) =>
                page && (
                  <details key={i}>
                    <summary>查看识别原文 · 图 {i + 1}</summary>
                    <textarea
                      rows={5}
                      value={page}
                      onChange={(e) =>
                        setOcrPages(
                          ocrPages.map((t, j) =>
                            j === i ? e.target.value : t,
                          ),
                        )
                      }
                    />
                    <button
                      className="link"
                      onClick={() => {
                        if (
                          confirm("重新生成全部草稿，会覆盖手动修改。继续吗？")
                        )
                          reviewImages(ocrPages, ocrNote);
                      }}
                    >
                      重新拆分并替换草稿
                    </button>
                  </details>
                ),
            )}
          {tab === 0 && text && (
            <details>
              <summary>查看分享原文</summary>
              <textarea
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button className="link" onClick={() => review(parse(text))}>
                重新拆分并替换草稿
              </button>
            </details>
          )}
          {drafts.length > 1 && (
            <button
              className="soft full"
              disabled={saving || !!busy}
              onClick={() => commit(undefined, true)}
            >
              全部暂存待确认（{drafts.length}）
            </button>
          )}
          {drafts.map((item, i) => (
            <section key={i} className="draft">
              <div className="row">
                <b>地点 {i + 1}</b>
                {drafts.length > 1 && (
                  <button
                    aria-label="跳过"
                    onClick={() => setDrafts(drafts.filter((_, j) => j !== i))}
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
              <PlaceFields
                data={item}
                update={(v) => change(i, { ...item, ...v })}
              />
              <label>
                想去的理由
                <textarea
                  rows={2}
                  value={item.reason}
                  maxLength={600}
                  onChange={(e) =>
                    change(i, { ...item, reason: e.target.value })
                  }
                />
              </label>
              <Tags
                value={item.tags}
                onChange={(tags) => change(i, { ...item, tags })}
              />
              <label>
                来源
                <input
                  maxLength={60}
                  value={item.platform}
                  onChange={(e) =>
                    change(i, { ...item, platform: e.target.value })
                  }
                />
              </label>
              <label>
                原链接（可选）
                <input
                  value={item.url}
                  maxLength={2048}
                  onChange={(e) =>
                    change(i, { ...item, url: e.target.value.trim() })
                  }
                />
              </label>
            </section>
          ))}
          {!edit && (
            <div className="row">
              <button className="link" onClick={() => setStage("input")}>
                返回素材
              </button>
              <button
                className="link"
                onClick={() => setDrafts([...drafts, blank(d.platform)])}
              >
                <Plus size={16} />
                再加一个
              </button>
            </div>
          )}
          {!edit && drafts.length > 1 && (
            <button
              className="link"
              onClick={() => {
                const [first, second, ...others] = drafts;
                setDrafts([
                  {
                    ...first,
                    tags: [
                      ...new Set([
                        ...(first.tags || []),
                        ...(second.tags || []),
                      ]),
                    ],
                    name: [first.name, second.name].join(" ").slice(0, 100),
                    address: first.address || second.address,
                    reason: [first.reason, second.reason]
                      .filter(Boolean)
                      .join("，")
                      .slice(0, 600),
                  },
                  ...others,
                ]);
              }}
            >
              合并前两行识别内容
            </button>
          )}
          <p>
            {drafts.length > 1 ? "按顺序逐个确认，当前处理第一个。" : ""}
            {!demo && config.online
              ? "查找仅发送第一个地点的名称和城市到部署服务及高德。请先移除私人信息。"
              : "当前仅在本机处理。"}
          </p>
          {!demo && (
            <button
              className="soft full"
              disabled={saving || !!busy || !d.name.trim()}
              onClick={() => {
                setResults([]);
                setStage("match");
                useHere();
              }}
            >
              <LocateFixed />
              我在店里，用当前位置
            </button>
          )}
          {!demo && (
            <small>仅获取一次定位，核对后才会把坐标保存到这条收藏。</small>
          )}
          <div className="actions">
            <button
              className="soft"
              disabled={saving || !!busy}
              onClick={() => commit()}
            >
              暂存待确认
            </button>
            <button
              className="primary"
              disabled={saving || !!busy}
              onClick={find}
            >
              {busy || (!demo && !config.online ? "手动确认坐标" : "查找地点")}
            </button>
          </div>
        </>
      )}
      {stage === "match" && (
        <>
          <h2>确认「{d.name}」的位置</h2>
          <p>
            {d.city && d.city + " · "}
            {busy ||
              (accuracy !== undefined
                ? "定位精度约 " + accuracy + " 米，请确认你就在此地。"
                : results.length
                  ? "找到 " + results.length + " 家，请核对分店与地址"
                  : demo || config.online
                    ? "未匹配到门店，请改关键词或手动选点"
                    : "未配置在线检索。可填入自有坐标，或暂存待确认。")}
          </p>
          {mapCenter && (
            <div className="smallmap">
              <MapView
                demo={demo}
                pick
                center={mapCenter}
                change={(p) => {
                  setManual(true);
                  setAccuracy(undefined);
                  setChosen(undefined);
                  setPos(p);
                }}
                places={mapPlaces}
                selected={chosen ? String(results.indexOf(chosen)) : undefined}
                select={(p) => {
                  setChosen(results[+p.id]);
                  setManual(false);
                  setPos(null);
                }}
                location={() => {}}
              />
            </div>
          )}
          {results.map((p, i) => (
            <button
              className={"option " + (p === chosen ? "on" : "")}
              key={i}
              onClick={() => {
                setChosen(p);
                setPos(null);
                setManual(false);
              }}
            >
              <MapPin size={19} />
              <span>
                {p.name}
                <small>
                  {p.city} · {p.address}
                </small>
              </span>
            </button>
          ))}
          {!demo &&
            !busy &&
            (accuracy !== undefined || error.startsWith("未能获取")) && (
              <button className="link" onClick={useHere}>
                重新定位
              </button>
            )}
          {!demo && !busy && (
            <button
              className="link"
              onClick={() => {
                setAccuracy(undefined);
                setError("");
                setManual(true);
                setChosen(undefined);
                setPos(null);
              }}
            >
              输入自有坐标
            </button>
          )}
          {manual && !pos && <Coordinates onPoint={setPos} />}
          {pos && (
            <p>
              已点选 {pos.crs} · {pos.x.toFixed(5)}, {pos.y.toFixed(5)}
              ，请核实位置。
            </p>
          )}
          {mapCenter && (
            <p>点击标记选择分店，点地图可自选位置。示意图无精确路网。</p>
          )}
          {(restricted || (pos?.origin === "amap" && !config.store)) && (
            <p className="notice">
              未开放高德数据持久化。只会保存你输入的文字到待确认，候选与坐标将丢弃。
            </p>
          )}
          <div className="row">
            <button
              className="link"
              disabled={!!busy || saving}
              onClick={() => {
                setError("");
                setStage("review");
              }}
            >
              修改关键词
            </button>
            <button
              className="link"
              disabled={!!busy || saving}
              onClick={() => commit()}
            >
              暂存待确认
            </button>
          </div>
          <button
            className="primary full"
            disabled={
              saving ||
              !!busy ||
              (!chosen && !pos) ||
              (!!pos && !coord.safeParse(pos).success)
            }
            onClick={() =>
              commit(
                chosen || {
                  ...d,
                  point: pos,
                  category: categories.find((v) => v === d.category) || "其他",
                },
              )
            }
          >
            {restricted || (pos?.origin === "amap" && !config.store)
              ? "仅保存个人文字"
              : "确认并收藏"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {error.startsWith("未能获取") && host?.settings && (
        <button
          className="link"
          onClick={() => host?.settings?.(error.includes("系统定位已关闭"))}
        >
          检查定位设置
        </button>
      )}
    </div>
  );
}
