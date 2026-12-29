import { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  Lock,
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
import { parse, blank, type Draft } from "./parser";
import { recognize } from "./ocr";
import { search } from "./services";
import { MapView } from "./Map";
import { PlaceFields, Coordinates } from "./forms";
const example = "杭州湖滨那家桂花咖啡，下次想去坐靠窗的位置";
export function ImportPlace({
  demo,
  save,
  close,
  edit,
}: {
  demo: boolean;
  save: (p: Place) => Promise<boolean>;
  close: () => void;
  edit?: Place;
}) {
  const [tab, setTab] = useState(edit ? 2 : 0);
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>(
    edit
      ? [
          {
            ...blank(),
            name: edit.name,
            address: edit.address,
            city: edit.city,
            category: edit.category,
            reason: edit.note,
            platform: "补充信息",
          },
        ]
      : [],
  );
  const [stage, setStage] = useState<"input" | "review" | "match">(
    edit ? "review" : "input",
  );
  const [results, setResults] = useState<Candidate[]>([]);
  const [chosen, setChosen] = useState<Candidate>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [image, setImage] = useState<File>();
  const [preview, setPreview] = useState("");
  const [crop, setCrop] = useState([0, 0]);
  const [manual, setManual] = useState(false);
  const [pos, setPos] = useState<Point | null>(null);
  const cancel = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => {
      URL.revokeObjectURL(url);
      cancel.current?.abort();
    };
  }, [image]);
  useEffect(() => {
    document.querySelector("dialog")?.scrollTo(0, 0);
  }, [stage]);
  const d = drafts[0];
  function review(rows: Draft[]) {
    setDrafts(rows);
    setStage("review");
    setError("");
  }
  async function ocr() {
    if (!image) return;
    const ctrl = new AbortController();
    cancel.current = ctrl;
    setBusy("正在加载本地模型…");
    setError("");
    const timeout = setTimeout(() => {
      ctrl.abort();
      setError("识别超过 15 秒，请裁剪后重试或手动添加。");
      setBusy("");
    }, 15000);
    try {
      const value = await recognize(
        image,
        crop[0],
        crop[1],
        (p) => {
          if (p < 0) {
            ctrl.abort();
            setBusy("");
            setError("模型加载失败，请联网加载一次或改用手动输入。");
          } else if (!ctrl.signal.aborted) setBusy("本机识别 " + p + "%");
        },
        ctrl.signal,
      );
      if (ctrl.signal.aborted) return;
      if (!value) throw Error();
      const prior = text.match(/https?:\/\/[^\s，。；！、<>”]+/i)?.[0];
      setText(value);
      review(
        parse(value, true).map((row) => (prior ? { ...row, url: prior } : row)),
      );
    } catch {
      if (!ctrl.signal.aborted)
        setError("无法识别，请检查图片及离线模型，或手动填写。");
    } finally {
      clearTimeout(timeout);
      if (!ctrl.signal.aborted) setBusy("");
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
  async function commit(p?: Candidate) {
    if (!d.name.trim() && !d.url) {
      setError("请至少填入地点名称或原链接");
      return;
    }
    if (d.url && !link.safeParse(d.url).success) {
      setError("链接无效，请检查或移除");
      return;
    }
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
      visited: edit?.visited || null,
      photo: demo ? p?.photo : undefined,
    };
    if (!(await save(row))) return;
    if (drafts.length === 1) {
      close();
      return;
    }
    setDrafts(drafts.slice(1));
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
            <>
              {demo && (
                <button
                  className="link"
                  disabled={!!busy}
                  onClick={async () => {
                    try {
                      const r = await fetch(
                        import.meta.env.BASE_URL + "example.png",
                      );
                      if (!r.ok) throw Error();
                      setImage(
                        new File([await r.blob()], "example.png", {
                          type: "image/png",
                        }),
                      );
                      setCrop([0, 0]);
                    } catch {
                      setError("示例截图暂不可用");
                    }
                  }}
                >
                  试试双店攻略截图 ↗
                </button>
              )}
              <label className="upload">
                <ImagePlus />
                选择攻略截图
                <input
                  type="file"
                  disabled={!!busy}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (
                      f.size > 12582912 ||
                      !["image/jpeg", "image/png", "image/webp"].includes(
                        f.type,
                      )
                    ) {
                      setError("请使用 12 MB 内的 JPG、PNG 或 WebP");
                      return;
                    }
                    setError("");
                    setCrop([0, 0]);
                    setImage(f);
                  }}
                />
              </label>
              {preview && (
                <>
                  <img
                    className="preview"
                    src={preview}
                    style={{
                      clipPath: "inset(" + crop[0] + "% 0 " + crop[1] + "%)",
                    }}
                    alt="截图预览"
                  />
                  {crop.map((v, i) => (
                    <label key={i}>
                      裁去{i ? "底部" : "顶部"} {v}%
                      <input
                        type="range"
                        min={0}
                        max={45}
                        value={v}
                        onChange={(e) =>
                          setCrop(
                            crop.map((n, j) => (j === i ? +e.target.value : n)),
                          )
                        }
                      />
                    </label>
                  ))}
                </>
              )}
              <p>
                <Lock size={14} /> 本机识别，不保存原图。首次需下载约 6 MB
                模型与引擎。请先裁去私人聊天和手机号。
              </p>
              <button
                className="primary full"
                disabled={!image || !!busy}
                onClick={ocr}
              >
                {busy || "识别截图"}
              </button>
              {busy && (
                <button
                  onClick={() => {
                    cancel.current?.abort();
                    setBusy("");
                  }}
                >
                  停止识别
                </button>
              )}
            </>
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
          <h2>{edit ? "重新确认地点" : "核对 " + drafts.length + " 个地点"}</h2>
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
          {text && (
            <details>
              <summary>查看{tab === 1 ? "识别" : "分享"}原文</summary>
              <textarea
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button
                className="link"
                onClick={() => review(parse(text, tab === 1))}
              >
                重新拆分并替换草稿
              </button>
            </details>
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
          <div className="actions">
            <button className="soft" disabled={!!busy} onClick={() => commit()}>
              暂存待确认
            </button>
            <button className="primary" disabled={!!busy} onClick={find}>
              {busy || (!demo && !config.online ? "手动确认坐标" : "查找地点")}
            </button>
          </div>
        </>
      )}
      {stage === "match" && (
        <>
          <h2>确认「{d.name}」的位置</h2>
          <p>
            {d.city} ·{" "}
            {results.length
              ? "找到 " + results.length + " 家，请核对分店与地址"
              : demo || config.online
                ? "未匹配到门店，请改关键词或手动选点"
                : "未配置在线检索。可填入自有坐标，或暂存待确认。"}
          </p>
          {mapCenter && (
            <div className="smallmap">
              <MapView
                demo={demo}
                pick
                center={mapCenter}
                change={(p) => {
                  setManual(true);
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
          {!demo && (
            <button
              className="link"
              onClick={() => {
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
              onClick={() => {
                setError("");
                setStage("review");
              }}
            >
              修改关键词
            </button>
            <button className="link" onClick={() => commit()}>
              暂存待确认
            </button>
          </div>
          <button
            className="primary full"
            disabled={
              (!chosen && !pos) || (!!pos && !coord.safeParse(pos).success)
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
    </div>
  );
}
