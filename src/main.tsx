import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Route,
  Shuffle,
  Bookmark,
  Map as MapIcon,
  Plus,
  Settings,
  ChevronDown,
  MapPin,
  LocateFixed,
  Search,
  ArrowUpRight,
  Check,
  Undo2,
  Trash2,
  Pencil,
  Copy,
  Locate,
  Navigation,
  X,
  ChevronRight,
  Compass,
  ListFilter,
  BookOpen,
  Layers,
} from "lucide-react";
import {
  categories,
  last,
  why,
  distance,
  displayDistance,
  nearby,
  drawPlace,
  backupLimit,
  backup,
  restore,
  merge,
  duplicate,
  navigation,
  config,
  type Mode,
  type Place,
  type Point,
} from "./domain";
import { Tags } from "./Tags";
import { repository } from "./storage";
import { spots, seed } from "./demo";
import { icons, colors } from "./visual";
import { MapView } from "./Map";
import { Coordinates, PlaceFields } from "./forms";
import { ImportPlace } from "./Import";
import { locate, convert, host, locationError } from "./services";
import { Walk } from "./Walk";
import { Journal } from "./Journal";
import "./style.css";
import "./trips.css";
const asset = import.meta.env.BASE_URL;
function Photo({ p }: { p: Place }) {
  const I = icons[p.category];
  return (
    <div
      className="photo"
      style={
        p.photo === undefined
          ? { background: colors[p.category] + "21", color: colors[p.category] }
          : {
              backgroundImage: "url(" + asset + "places.webp)",
              backgroundPosition:
                (p.photo % 3) * 50 + "% " + Math.floor(p.photo / 3) * 50 + "%",
            }
      }
    >
      {p.photo === undefined ? <I size={34} /> : <div className="photoCrop" />}
    </div>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogInner">
        <header>
          <b>{title}</b>
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
const date = (s: string) => new Date(s).toLocaleDateString("zh-CN");
type Panel =
  | "walk"
  | "journal"
  | "diary"
  | "settings"
  | "add"
  | "position"
  | "edit"
  | "confirm"
  | "detail"
  | "filter"
  | "";
function App({ mode, switchMode }: { mode: Mode; switchMode: () => void }) {
  const demo = mode === "demo";
  const [repo] = useState(() => repository(mode));
  const [places, setPlaces] = useState<Place[]>([]);
  const [shared, receive] = useState<{ text: string; files: File[] }>();
  const [ready, setReady] = useState(false);
  const [center, setCenter] = useState<Point | null>(
    demo ? spots[0].point : null,
  );
  const [locationLabel, setLocationLabel] = useState("");
  const [all, setAll] = useState(false);
  const [cat, setCat] = useState("全部"),
    [radius, setRadius] = useState(2000);
  const [tag, setTag] = useState("");
  const [unvisited, setUnvisited] = useState(false);
  const [picked, setPicked] = useState(false);
  const tags = [...new Set(places.flatMap((p) => p.tags || []))];
  const activeTag = tags.includes(tag) ? tag : "";
  const [status, setStatus] = useState("全部"),
    [q, setQ] = useState("");
  const [selected, setSelected] = useState(demo ? "d0" : "");
  const [tab, setTab] = useState<Panel>("");
  const [height, setHeight] = useState(45);
  const [message, notify] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine);
  const [edit, setEdit] = useState<Place>();
  const [removed, setRemoved] = useState<Place>();
  const [gps, setGps] = useState<Point>();
  const [storageNote, setStorageNote] = useState("");
  const [warning, setWarning] = useState("");
  const drag = useRef<number[]>([]);
  const selectedPlace = places.find((p) => p.id === selected);
  const filtered = places.filter(
    (p) =>
      (cat === "全部" || cat === p.category) &&
      (!activeTag || p.tags?.includes(activeTag)) &&
      (all || !unvisited || !p.visited) &&
      (!q ||
        [
          p.name,
          p.city,
          p.address,
          p.note,
          ...(p.tags || []).flatMap((t) => [t, "#" + t]),
          ...p.sources.flatMap((s) => [s.reason, s.platform, s.excerpt]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())),
  );
  const list = all
    ? filtered
        .filter(
          (p) =>
            status === "全部" ||
            status === (p.point ? (p.visited ? "去过" : "想去") : "待确认"),
        )
        .sort(
          (a, b) =>
            last(b).at.localeCompare(last(a).at) ||
            (last(a).batchIndex ?? 0) - (last(b).batchIndex ?? 0),
        )
    : nearby(filtered, center, radius);
  const pending = places.filter((p) => !p.point).length;
  const active = list.find((p) => p.id === selected);
  useEffect(() => {
    if (!host || !ready || tab) return;
    function refresh() {
      if (document.visibilityState === "visible")
        repo
          .read()
          .then(setPlaces)
          .catch(() => notify("刷新收藏失败，请重新打开"));
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [repo, tab, ready]);
  const pendingPosition = useRef<AbortController | null>(null);
  useEffect(() => () => pendingPosition.current?.abort(), []);
  const close = () => {
    pendingPosition.current?.abort();
    receive(undefined);
    setTab("");
    setPicked(false);
    setWarning("");
  };
  useEffect(() => {
    repo
      .read()
      .then((data) => {
        setPlaces(data);
        setReady(true);
      })
      .catch(() => setWarning("本地数据库无法打开，请允许站点存储后刷新。"));
    const net = () => setOffline(!navigator.onLine);
    window.addEventListener("offline", net);
    window.addEventListener("online", net);
    return () => {
      repo.close();
      window.removeEventListener("offline", net);
      window.removeEventListener("online", net);
    };
  }, [repo]);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => {
      notify("");
      setRemoved(undefined);
    }, 4500);
    return () => clearTimeout(id);
  }, [message]);
  async function persist(rows: Place[]) {
    try {
      await repo.save(rows);
      setPlaces(rows);
      return true;
    } catch (err) {
      if (err instanceof Error && err.message === "stale") {
        alert("另一个标签页已更新收藏。请刷新后再试。");
        return false;
      }
      alert(
        err instanceof Error && err.message === "超过备份上限"
          ? "本机收藏已达到 48 MB 或 5000 条上限。请先导出备份，再整理旧照片或记录。"
          : "保存失败，请检查空间、坐标来源或字段长度，原数据未变。",
      );
      return false;
    }
  }
  useEffect(() => {
    if (!ready || demo || !native || location.hash !== "#share") return;
    history.replaceState(null, "", "/");
    async function collect() {
      const { text, count } = await (await fetch("/incoming")).json();
      const files: File[] = [];
      for (let i = 0; i < count; i++) {
        const res = await fetch("/incoming/" + i);
        const blob = await res.blob();
        if (
          !res.ok ||
          !blob.size ||
          blob.size > 12582912 ||
          !["image/png", "image/jpeg", "image/webp"].includes(blob.type)
        )
          throw Error();
        files.push(new File([blob], "share-" + i, { type: blob.type }));
      }
      if (!files.length && !text) throw Error();
      receive({ text, files });
      setTab("add");
    }
    collect().catch(() =>
      alert(
        "分享读取失败，请分享文字或最多 6 张 12 MB 以内的 JPG、PNG、WebP 图片。",
      ),
    );
  }, [ready, demo]);
  function library(value: boolean) {
    setAll(value);
    setTag("");
    setUnvisited(false);
    setCat("全部");
    setQ("");
    setStatus("全部");
    setHeight(45);
  }
  async function stash(records: Place[]) {
    if (
      !confirm(
        "将 " +
          records.length +
          " 条文字和链接保存到待确认？不会保存截图，暂不加入地图。",
      )
    )
      return false;
    if (!(await persist([...records, ...places]))) return false;
    library(true);
    setStatus("待确认");
    notify("已暂存 " + records.length + " 个地点");
    return true;
  }
  function pickOne() {
    const choice = drawPlace(list, picked ? selected : undefined);
    if (choice) {
      setPicked(true);
      choose(choice, true);
    }
  }
  async function save(row: Place, useAsCenter = false) {
    const old = places.find((p) => p.id !== row.id && duplicate(row, p));
    if (old) {
      if (
        !confirm("已有「" + old.name + "」，将合并来源并保留旧备注。继续吗？")
      )
        return false;
      try {
        row = merge(old, row);
      } catch {
        alert("来源或备注过长，无法合并");
        return false;
      }
    }
    const rows = places.filter(
      (p) => p.id !== row.id && (tab !== "confirm" || p.id !== selected),
    );
    if (!(await persist([row, ...rows]))) return false;
    setSelected(row.id);
    if (useAsCenter && row.point) {
      setLocationLabel("现场收藏");
      setCenter(row.point);
      library(false);
    } else
      library(!row.point || !center || distance(center, row.point) > radius);
    notify(
      old
        ? "已合并收藏与来源"
        : row.point
          ? "已加入想去的地方"
          : "已存入待确认",
    );
    return true;
  }
  function choose(p: Place, detail = false) {
    setSelected(p.id);
    if (detail) setTab("detail");
    else {
      setHeight(45);
      requestAnimationFrame(() =>
        document
          .getElementById("card-" + p.id)
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
      );
    }
  }
  async function visit(p: Place) {
    const visited = p.visited ? null : new Date().toISOString();
    if (await persist(places.map((a) => (a === p ? { ...a, visited } : a))))
      notify(visited ? "已盖章 · 去过了" : "已恢复为想去");
  }
  async function remove(p: Place) {
    if (
      confirm("删除这个地点、手帐及其来源记录？") &&
      (await persist(places.filter((a) => a !== p)))
    ) {
      close();
      setRemoved(p);
      notify("已删除地点");
    }
  }
  function changeCenter(point: Point) {
    setLocationLabel("");
    setCenter(point);
    setSelected("");
    if (all) library(false);
    else setHeight(45);
    close();
  }
  async function position(assisted = false) {
    pendingPosition.current?.abort();
    const controller = new AbortController();
    pendingPosition.current = controller;
    setWarning("正在获取一次位置…");
    try {
      const { accuracy, ...p } = await locate(
        host?.locate ? 3000 : 1000,
        controller.signal,
        assisted,
      );
      if (controller.signal.aborted) return;
      if (!assisted) setGps(p);
      changeCenter(p);
      setLocationLabel(
        (assisted ? "高德" : "我的位置") + " · ±" + accuracy + " m",
      );
      notify(
        (assisted ? "高德定位" : "已定位") + " · 误差约 " + accuracy + " 米",
      );
    } catch (e) {
      if (!controller.signal.aborted) setWarning(locationError(e));
    }
  }
  async function restoreFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > backupLimit) throw Error();
      const r = restore(await file.text(), mode, places);
      if (
        confirm(
          "新增 " +
            r.added +
            " 个，合并 " +
            r.merged +
            " 个。保留已有字段和备注，继续？",
        ) &&
        (await persist(r.places))
      ) {
        close();
        library(true);
        notify("已导入收藏");
      }
    } catch {
      alert("备份无效、过大、空间不符或版本不支持，现有收藏未变。");
    }
  }
  function download() {
    const blob = new Blob([JSON.stringify(backup(places, mode))], {
      type: "application/json",
    });
    if (native) {
      void blob.text().then((text) => native.save(text));
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download =
      "NearMe-" + mode + "-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const p = selectedPlace;
  const nav = navigationLink(p);
  function add() {
    notify("");
    setRemoved(undefined);
    setTab("add");
  }
  const nearbyButton = (
    <button className={!all ? "on" : ""} onClick={() => library(false)}>
      <MapIcon />
      附近想去
    </button>
  );
  const savedButton = (
    <button className={all ? "on" : ""} onClick={() => library(true)}>
      <Bookmark />
      我的收藏{pending > 0 && <i>{pending}</i>}
    </button>
  );
  const addButton = (
    <button
      className="primary add"
      aria-label="添加收藏"
      disabled={!ready}
      onClick={add}
    >
      <Plus />
      <span>添加收藏</span>
    </button>
  );
  const categoryBar = (
    <div className="chips">
      {activeTag && (
        <button
          className="on"
          aria-label="取消标签筛选"
          onClick={() => setTag("")}
        >
          #{activeTag}
          <X size={14} />
        </button>
      )}
      {!all && unvisited && (
        <button className="on" onClick={() => setUnvisited(false)}>
          未去过
          <X size={14} />
        </button>
      )}
      {["全部", ...categories].map((c, i) => {
        const I = i ? icons[categories[i - 1]] : Layers;
        return (
          <button
            key={c}
            onClick={() => {
              setCat(c);
              setSelected("");
            }}
            className={cat === c ? "on" : ""}
          >
            <I size={15} />
            {c}
          </button>
        );
      })}
    </div>
  );
  const locationPanel = tab === "position";
  const title = {
    walk: "附近散步路线",
    journal: "写探店手帐",
    diary: "我的探店手帐",
    settings: "我的地图与数据",
    add: "新增收藏",
    position: "选择参考位置",
    detail: (picked ? "今天就去这里" : "地点详情") + (demo ? " · 演示" : ""),
    edit: "编辑收藏",
    filter: "筛选附近收藏",
    confirm: "补充地点",
    "": "",
  }[tab];
  return (
    <div className={"app " + (all ? "library" : "")}>
      <header className="top">
        <div className="brand">
          <img src={asset + "pin.svg"} alt="" />
          NearMe<span>随手去</span>
        </div>
        <nav>
          {nearbyButton}
          {savedButton}
        </nav>
        <div className="tools">
          <button className="mode" onClick={() => setTab("settings")}>
            <i />
            {demo ? "演示模式" : "我的地图"}
            <ChevronDown size={14} />
          </button>
          {addButton}
          <button aria-label="设置" onClick={() => setTab("settings")}>
            <Settings size={21} />
          </button>
        </div>
      </header>
      {offline && <div className="offline">离线浏览 · 仅显示本地数据</div>}
      <main style={{ "--sheet": height + "%" } as React.CSSProperties}>
        {!all && (
          <MapView
            demo={demo}
            center={center}
            locationLabel={locationLabel}
            places={list}
            selected={active?.id}
            select={(item) => choose(item)}
            change={changeCenter}
            location={() => setTab("position")}
          />
        )}
        <section className="sheet">
          {!all && (
            <button
              aria-label="调整列表高度"
              className="handle"
              onPointerDown={(e) => {
                drag.current = [e.clientY, height];
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const [start, h] = drag.current;
                if (start)
                  setHeight(
                    Math.max(
                      20,
                      Math.min(
                        88,
                        h +
                          ((start - e.clientY) * 100) /
                            e.currentTarget.parentElement!.parentElement!
                              .clientHeight,
                      ),
                    ),
                  );
              }}
              onPointerUp={(e) => {
                const [start] = drag.current;
                setHeight(
                  Math.abs(e.clientY - start) < 6
                    ? height === 45
                      ? 88
                      : 45
                    : height < 33
                      ? 20
                      : height > 65
                        ? 88
                        : 45,
                );
                drag.current = [];
              }}
            >
              <i />
            </button>
          )}
          <div className="sheetHead">
            <div className="row">
              <h1>
                {all ? "我的收藏" : "附近想去"} <em>{list.length}</em>
              </h1>
              {!all ? (
                <div className="nearTools">
                  <button
                    className="shuffle"
                    aria-label="散步路线"
                    title="散步路线"
                    onClick={() => setTab("walk")}
                  >
                    <Route size={16} />
                    <span>路线</span>
                  </button>
                  {list.some((item) => !item.visited) && (
                    <button
                      className="shuffle"
                      onClick={pickOne}
                      aria-label="帮我选一个"
                      title="从附近未去过的收藏中挑选"
                    >
                      <Shuffle size={16} />
                      <span>帮我选</span>
                    </button>
                  )}
                  <button className="range" onClick={() => setTab("filter")}>
                    <ListFilter size={16} />
                    {displayDistance(radius)} 内<ChevronDown size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <button className="link" onClick={() => setTab("diary")}>
                    <BookOpen size={16} />
                    手帐
                  </button>
                  <button className="link" onClick={() => setTab("settings")}>
                    数据管理 <ChevronRight size={16} />
                  </button>
                </>
              )}
            </div>
            {all && (
              <>
                <div className="search">
                  <Search />
                  <input
                    placeholder="搜索名称、城市、标签、来源或收藏理由"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
                {tags.length > 0 && (
                  <div className="tagList tagFilter">
                    {tags.map((t) => (
                      <button
                        key={t}
                        aria-pressed={activeTag === t}
                        onClick={() => setTag(activeTag === t ? "" : t)}
                      >
                        #{t}
                      </button>
                    ))}
                  </div>
                )}
                <div className="tabs">
                  {["全部", "想去", "待确认", "去过"].map((s) => (
                    <button
                      key={s}
                      className={s === status ? "on" : ""}
                      onClick={() => setStatus(s)}
                    >
                      {s}
                      {s === "待确认" && pending ? " " + pending : ""}
                    </button>
                  ))}
                </div>
              </>
            )}
            {categoryBar}
          </div>
          <div className="cards" key={cat + status + all}>
            {!ready ? (
              <p>{warning || "正在打开本地收藏…"}</p>
            ) : (
              list.map((item) => {
                const src = last(item),
                  I = icons[item.category];
                return (
                  <article
                    key={item.id}
                    id={"card-" + item.id}
                    className={
                      "card " + (!all && active === item ? "active" : "")
                    }
                  >
                    <button
                      className="content"
                      onClick={() => choose(item, true)}
                    >
                      <Photo p={item} />
                      <div className="info">
                        <strong>{item.name}</strong>
                        <div className="meta">
                          <span style={{ color: colors[item.category] }}>
                            <I size={13} />
                            {item.category}
                          </span>{" "}
                          ·{" "}
                          {item.point
                            ? all
                              ? item.city
                              : "直线 " +
                                displayDistance(distance(item.point, center))
                            : "待确认"}
                          {item.visited ? " · 去过" : ""}
                        </div>
                        <div className="reason">
                          <b>“</b>
                          {why(item)}
                        </div>
                        {all && item.tags?.length ? (
                          <div className="cardTags">
                            {item.tags.map((t) => "#" + t).join("　")}
                          </div>
                        ) : null}
                        <small>
                          <i
                            className={"source s" + src.platform.slice(0, 3)}
                          />
                          {src.platform}　·　{date(src.at)}
                        </small>
                      </div>
                    </button>
                    <button
                      className="showMap"
                      title={all ? "查看详情" : "在地图上查看"}
                      onClick={() => choose(item, all)}
                    >
                      {all ? <ArrowUpRight /> : <Locate />}
                    </button>
                  </article>
                );
              })
            )}
            {ready && !list.length && (
              <div className="empty">
                <Compass size={36} />
                <h3>
                  {all
                    ? places.length
                      ? "没有符合条件的收藏"
                      : "这里还没有收藏"
                    : !center
                      ? "从选择位置开始"
                      : "附近没有匹配的收藏"}
                </h3>
                {!all && (
                  <p>
                    {center &&
                    places.some((p) => p.point && p.point.crs !== center.crs)
                      ? center.crs === "GCJ02"
                        ? "部分收藏使用 GPS 坐标。点左上角切换到系统定位。"
                        : "部分收藏使用高德坐标。请在左上角选择同坐标系的参考点。"
                      : !center
                        ? "只在你点按后定位，也可以手动设置中心。"
                        : "待确认或坐标系不同的地点只在「我的收藏」显示。"}
                  </p>
                )}
                {(activeTag ||
                  unvisited ||
                  q ||
                  status !== "全部" ||
                  cat !== "全部") && (
                  <button className="link" onClick={() => library(all)}>
                    清除筛选条件
                  </button>
                )}
                {!all &&
                  (!center ? (
                    <button className="soft" onClick={() => setTab("position")}>
                      选择位置
                    </button>
                  ) : (
                    radius < 10000 && (
                      <button
                        className="soft"
                        onClick={() => setRadius(radius < 5000 ? 5000 : 10000)}
                      >
                        扩大到 {radius < 5000 ? 5 : 10} km
                      </button>
                    )
                  ))}
                <button className="link" onClick={add}>
                  ＋ 添加收藏
                </button>
              </div>
            )}
          </div>
          {!all && (
            <div className="footnote">
              <BookOpen size={16} />
              {demo
                ? "示例城市 · 虚构地点仅供体验"
                : "仅保存在此设备 · 记得导出备份"}
            </div>
          )}
        </section>
      </main>
      <nav className="bottom">
        {nearbyButton}
        {addButton}
        {savedButton}
      </nav>
      {tab && (
        <Modal
          key={tab}
          title={title}
          close={() => {
            if (
              !["add", "confirm"].includes(tab) ||
              confirm("放弃未保存的导入内容？")
            )
              close();
          }}
        >
          {(tab === "add" || tab === "confirm") && (
            <ImportPlace
              shared={shared}
              demo={demo}
              save={save}
              stash={stash}
              close={close}
              edit={tab === "confirm" ? p : undefined}
            />
          )}
          {tab === "walk" && <Walk start={center} places={list} />}
          {(tab === "journal" || tab === "diary") && (
            <Journal
              places={places}
              place={tab === "journal" ? p : undefined}
              open={(item) => {
                setSelected(item.id);
                setTab("journal");
              }}
              save={(row) =>
                persist(places.map((item) => (item.id === row.id ? row : item)))
              }
            />
          )}
          {tab === "filter" && (
            <div className="flow">
              <label className="onlyNew">
                <input
                  type="checkbox"
                  checked={unvisited}
                  onChange={(e) => setUnvisited(e.target.checked)}
                />
                只看没去过的
              </label>
              {tags.length > 0 && (
                <>
                  <h3>按标签找</h3>
                  <div className="tagList">
                    {["", ...tags].map((t) => (
                      <button
                        key={t}
                        aria-pressed={activeTag === t}
                        onClick={() => setTag(activeTag === t ? "" : t)}
                      >
                        {t ? "#" + t : "不限标签"}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <h3>直线距离</h3>
              <p>点击距离返回地图，未去过的地点排在前面。</p>
              {[500, 1000, 2000, 5000, 10000].map((r) => (
                <button
                  className={"option " + (r === radius ? "on" : "")}
                  key={r}
                  onClick={() => {
                    setRadius(r);
                    close();
                  }}
                >
                  {displayDistance(r)}
                  {r === radius && <Check />}
                </button>
              ))}
            </div>
          )}
          {locationPanel && (
            <div className="flow">
              {demo ? (
                <>
                  <p>切换模拟位置体验附近收藏，无需定位权限。</p>
                  {spots.map((s) => (
                    <button
                      className="option"
                      key={s.label}
                      onClick={() => changeCenter(s.point)}
                    >
                      <MapPin />
                      {s.label}
                    </button>
                  ))}
                  <button className="link" onClick={switchMode}>
                    进入我的地图，使用真实位置
                  </button>
                </>
              ) : (
                <>
                  <p>系统定位仅获取一次位置（WGS-84），不保存轨迹。</p>
                  <button
                    className="primary full"
                    disabled={warning.startsWith("正在")}
                    onClick={() => position()}
                  >
                    <LocateFixed />
                    使用当前位置
                  </button>
                  {host?.supportsAMap?.() && (
                    <button
                      className="soft full"
                      disabled={warning.startsWith("正在")}
                      onClick={() => position(true)}
                    >
                      高德辅助定位 · GCJ-02
                    </button>
                  )}
                  {host?.supportsAMap?.() && (
                    <small>
                      现场收藏用系统定位。高德定位只用于查看 GCJ-02
                      收藏，需要联网。
                    </small>
                  )}
                  {gps && config.online && (
                    <button
                      className="option"
                      onClick={async () => {
                        if (
                          confirm(
                            "将本次 GPS 精确坐标发送给代理和高德转换为 GCJ-02？",
                          )
                        )
                          try {
                            changeCenter(await convert(gps));
                          } catch {
                            setWarning("转换失败，保留原有中心");
                          }
                      }}
                    >
                      转换上次定位到高德坐标
                    </button>
                  )}
                  {warning && <p role="alert">{warning}</p>}
                  {host?.settings && warning && !warning.startsWith("正在") && (
                    <div className="row">
                      <button
                        className="link"
                        onClick={() => host?.settings?.(false)}
                      >
                        位置权限设置
                      </button>
                      <button
                        className="link"
                        onClick={() => host?.settings?.(true)}
                      >
                        系统定位设置
                      </button>
                    </div>
                  )}
                  <Coordinates onPoint={changeCenter} />
                  {places.some((p) => p.point) && <h3>以收藏为中心</h3>}
                  {places
                    .filter((p) => p.point)
                    .map((p) => (
                      <button
                        className="option"
                        key={p.id}
                        onClick={() => changeCenter(p.point!)}
                      >
                        {p.name} · {p.city}
                      </button>
                    ))}
                </>
              )}
            </div>
          )}
          {tab === "settings" && (
            <div className="flow">
              <h2>{demo ? "正在体验示例城市" : "我的地图"}</h2>
              <p>
                {demo
                  ? "这里的 12 个初始地点、配图与地图均为虚构示例。演示与个人收藏分开保存。"
                  : "个人收藏仅存于此浏览器。清理站点或设备回收空间可能导致丢失，建议定期导出。"}
              </p>
              <button className="primary full" onClick={switchMode}>
                {demo ? "切换到我的地图" : "体验示例城市"}
              </button>
              <h3>本机数据 · {places.length} 个地点</h3>
              <button className="option" onClick={download}>
                导出 JSON 备份 <ArrowUpRight />
              </button>
              <label className="option">
                导入 JSON 备份
                <input
                  hidden
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    restoreFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <p>
                备份为明文，可能包含私人备注、手帐照片和位置。只能恢复到相同空间，导入时合并重复记录。受限坐标不会导出。
              </p>
              {!demo && (
                <>
                  <button
                    className="option"
                    onClick={async () => {
                      try {
                        setStorageNote(
                          (await navigator.storage?.persist())
                            ? "已获持久存储授权，仍请定期备份。"
                            : "浏览器未授予持久存储，请定期导出备份。",
                        );
                      } catch {
                        setStorageNote("此浏览器不支持，请定期导出备份。");
                      }
                    }}
                  >
                    申请持久存储
                  </button>
                  <small>{storageNote}</small>
                </>
              )}
              <h3>隐私与地图</h3>
              <p>
                截图仅在本机识别，原图不入库。
                {demo
                  ? "演示不调用在线地图。"
                  : config.online
                    ? "查找时将城市与关键词发送给部署服务和高德。"
                    : "未配置地图检索，可使用自有坐标。"}{" "}
                在线地图会接收视野位置并读取网络信息。导航会把目的地交给外部地图。
              </p>
              <button
                className="danger"
                disabled={!ready}
                onClick={async () => {
                  if (
                    confirm(
                      demo
                        ? "重置所有演示收藏？"
                        : "清空此浏览器内的个人收藏？未备份的数据无法找回。",
                    ) &&
                    (await persist(demo ? seed() : []))
                  ) {
                    setRemoved(undefined);
                    setLocationLabel("");
                    setCenter(demo ? spots[0].point : null);
                    setGps(undefined);
                    setSelected(demo ? "d0" : "");
                    library(false);
                    close();
                    notify(demo ? "演示已重置" : "已清空");
                  }
                }}
              >
                {demo ? "重置演示" : "清空个人收藏"}
              </button>
            </div>
          )}
          {tab === "detail" && p && (
            <div className="detail">
              <Photo p={p} />
              <div className="flow">
                <div className="row">
                  <h2>{p.name}</h2>
                  {p.visited && (
                    <strong className="stamp">
                      去过了
                      <br />
                      {date(p.visited)}
                    </strong>
                  )}
                </div>
                <p>
                  {p.category} · {p.city || "城市未知"} ·{" "}
                  {!p.point
                    ? "待确认"
                    : isFinite(distance(p.point, center))
                      ? "直线 " + displayDistance(distance(p.point, center))
                      : "请设同坐标系中心"}
                  {!demo && p.point ? " · " + p.point.crs : ""}
                </p>
                {p.tags?.length ? (
                  <div className="tagList">
                    {p.tags.map((t) => (
                      <button
                        key={t}
                        title="查看同标签收藏"
                        onClick={() => {
                          library(all);
                          setTag(t);
                          close();
                        }}
                      >
                        #{t}
                      </button>
                    ))}
                  </div>
                ) : null}
                {picked && (
                  <div className="pickNote">
                    <span>从当前范围内未去过的收藏中抽选</span>
                    {list.some(
                      (item) => !item.visited && item.id !== selected,
                    ) && (
                      <button
                        className="link"
                        onClick={() => {
                          pickOne();
                          document.querySelector("dialog")?.scrollTo(0, 0);
                        }}
                      >
                        <Shuffle />
                        换一个
                      </button>
                    )}
                  </div>
                )}
                <blockquote>
                  <strong>当时为什么想去？</strong>
                  <div>“{why(p)}”</div>
                  <small>
                    上次保存于 {date(last(p).at)} · {last(p).platform}
                  </small>
                </blockquote>
                <button
                  className="option"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        [p.city, p.address || p.name].join(" "),
                      );
                      alert("地址已复制");
                    } catch {
                      prompt("长按复制", p.city + p.address);
                    }
                  }}
                >
                  <MapPin />
                  {p.address || "暂无地址，复制地点名称"}
                  <Copy />
                </button>
                <button className="option" onClick={() => setTab("journal")}>
                  <BookOpen />
                  探店手帐 · {p.journal?.length || 0} 篇<ChevronRight />
                </button>
                <h3>收藏来源 · {p.sources.length}</h3>
                {p.sources.map((s) => (
                  <div className="sourceRow" key={s.id}>
                    <b>{s.platform}</b> · {date(s.at)}
                    <p>
                      {s.excerpt} {s.reason}
                    </p>
                    {s.url && (
                      <a target="_blank" rel="noreferrer noopener" href={s.url}>
                        原始链接 · {new URL(s.url).hostname} ↗
                      </a>
                    )}
                  </div>
                ))}
                <div className="row">
                  <button
                    className="link"
                    onClick={() => {
                      setEdit(p);
                      setTab("edit");
                    }}
                  >
                    <Pencil />
                    编辑
                  </button>
                  <button className="link" onClick={() => setTab("confirm")}>
                    重新选址
                  </button>
                  <button className="danger" onClick={() => remove(p)}>
                    <Trash2 />
                    删除
                  </button>
                </div>
                {!demo && p.point && (
                  <button
                    className="link"
                    onClick={() => changeCenter(p.point!)}
                  >
                    以这个收藏为中心查看附近
                  </button>
                )}
                {demo ? (
                  <p>虚构演示地点，不提供真实导航。</p>
                ) : (
                  nav && (
                    <p>
                      打开高德将发送目的地。未能打开时可
                      <a
                        href={nav.replace("callnative=1", "callnative=0")}
                        target="_blank"
                        rel="noreferrer"
                      >
                        使用网页版
                      </a>
                      或复制地址。WGS-84 点需在标注页选择导航。
                    </p>
                  )
                )}
                <div className="actions">
                  <button className="soft" onClick={() => visit(p)}>
                    {p.visited ? (
                      <>
                        <Undo2 />
                        撤销去过
                      </>
                    ) : (
                      <>
                        <Check />
                        去过了
                      </>
                    )}
                  </button>
                  {!p.point ? (
                    <button
                      className="primary"
                      onClick={() => setTab("confirm")}
                    >
                      确认地点
                    </button>
                  ) : nav ? (
                    <a
                      className="primary"
                      href={nav}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Navigation />
                      打开高德
                    </a>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => {
                        library(false);
                        close();
                        changeCenter(p.point!);
                        setSelected(p.id);
                      }}
                    >
                      以此为中心
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
          {tab === "edit" && edit && p && (
            <div className="flow">
              <PlaceFields
                data={edit}
                update={(v) => setEdit({ ...edit, ...v })}
              />
              <Tags
                value={edit.tags}
                onChange={(tags) => setEdit({ ...edit, tags })}
              />
              <label>
                收藏备注
                <textarea
                  maxLength={1500}
                  value={edit.note}
                  onChange={(e) => setEdit({ ...edit, note: e.target.value })}
                />
              </label>
              <p>变更名称、城市或地址后需要重新确认位置。原始来源会保留。</p>
              <button
                className="primary full"
                disabled={!edit.name.trim()}
                onClick={async () => {
                  const changed =
                    edit.city !== p.city ||
                    edit.address !== p.address ||
                    edit.name !== p.name;
                  if (
                    await persist(
                      places.map((r) =>
                        r === p
                          ? { ...edit, point: changed ? null : p.point }
                          : r,
                      ),
                    )
                  ) {
                    setTab("detail");
                    setPicked(false);
                    if (changed) library(true);
                  }
                }}
              >
                保存修改
              </button>
            </div>
          )}
        </Modal>
      )}
      {message && !tab && (
        <div className="toast">
          {message}
          {removed && (
            <button
              onClick={async () => {
                if (await persist([...places, removed])) {
                  setRemoved(undefined);
                  notify("已撤销删除");
                }
              }}
            >
              撤销
            </button>
          )}
        </div>
      )}
    </div>
  );
}
function navigationLink(p?: Place) {
  return p ? navigation(p) : null;
}
const native = (
  window as Window & { NearMe?: { save: (text: string) => void } }
).NearMe;
function Root() {
  const [mode, update] = useState<Mode>(() => {
    try {
      if (
        native &&
        (location.hash === "#share" || !localStorage.getItem("near-mode"))
      )
        return "personal";
      return localStorage.getItem("near-mode") === "personal"
        ? "personal"
        : "demo";
    } catch {
      return "demo";
    }
  });
  function toggle() {
    const value = mode === "demo" ? "personal" : "demo";
    try {
      localStorage.setItem("near-mode", value);
    } catch {
      alert("浏览器已禁止站点存储，请检查设置。");
    }
    update(value);
  }
  return <App key={mode} mode={mode} switchMode={toggle} />;
}
createRoot(document.getElementById("root")!).render(<Root />);
if (!native && import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register(asset + "sw.js");
