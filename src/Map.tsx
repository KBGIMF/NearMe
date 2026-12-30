import { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Minus,
  Plus,
  LocateFixed,
  MapPin,
  ChevronDown,
} from "lucide-react";
import { config, demoPoint, type Place, type Point } from "./domain";
import { icons, colors } from "./visual";
import { spots } from "./demo";
type Props = {
  demo: boolean;
  center: Point | null;
  locationLabel?: string;
  places: Place[];
  selected?: string;
  select: (p: Place) => void;
  change: (p: Point) => void;
  location: () => void;
  pick?: boolean;
};
export function MapView(props: Props) {
  const { demo, center, change, places, selected, select, pick } = props;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState([390, 360]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0, 0]);
  const drag = useRef<number[]>([]);
  const [group, setGroup] = useState<Place[]>([]);
  const visibleGroup = group.filter((member) =>
    places.some((p) => p.id === member.id),
  );
  const point = center || demoPoint();
  const scale =
    zoom * Math.max(0.145, Math.min(size[0] / 2030, size[1] / 1770));
  useEffect(() => {
    const r = new ResizeObserver(([e]) =>
      setSize([e.contentRect.width, e.contentRect.height]),
    );
    r.observe(box.current!);
    return () => r.disconnect();
  }, []);
  function position(p: Point) {
    const geo = point.crs !== "DEMO";
    return [
      (p.x - point.x) *
        scale *
        (geo ? 111320 * Math.cos((point.y * Math.PI) / 180) : 1),
      -(p.y - point.y) * scale * (geo ? 111320 : 1),
    ];
  }
  useEffect(() => {
    setPan([0, 0]);
    setGroup([]);
  }, [center]);
  useEffect(() => {
    const p = places.find((p) => p.id === selected)?.point;
    if (p && p.crs === point.crs) {
      const [x, y] = position(p);
      if (
        Math.abs(x + pan[0]) > size[0] * 0.39 ||
        Math.abs(y + pan[1]) > size[1] * 0.35
      )
        setPan([-x, -y]);
    }
  }, [selected, zoom, size]);
  const clustered: { x: number; y: number; items: Place[] }[] = [];
  for (const p of places) {
    if (!p.point || p.point.crs !== point.crs) continue;
    const [x, y] = position(p.point);
    const hit = clustered.find((a) => Math.hypot(a.x - x, a.y - y) < 44);
    if (hit) hit.items.push(p);
    else clustered.push({ x, y, items: [p] });
  }
  function choose(x: number, y: number) {
    const geo = point.crs !== "DEMO";
    change({
      ...point,
      x:
        point.x +
        x / scale / (geo ? 111320 * Math.cos((point.y * Math.PI) / 180) : 1),
      y: point.y - y / scale / (geo ? 111320 : 1),
    });
  }
  const moved = Math.hypot(...pan) > 8;
  const label = spots.find(
    (a) => a.point.x === point.x && a.point.y === point.y,
  )?.label;
  const [online, setOnline] = useState(false);
  const real = online && !demo && config.js && center?.crs === "GCJ02";
  return (
    <div ref={box} className={"map " + (demo ? "" : "gridMap")}>
      {real ? (
        <OnlineMap
          key={JSON.stringify([center, places.map((p) => [p.id, p.point])])}
          {...props}
          close={() => setOnline(false)}
        />
      ) : (
        <>
          <div
            className="plane"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = [e.clientX, e.clientY, ...pan];
              setGroup([]);
            }}
            onPointerMove={(e) => {
              if (
                !drag.current.length ||
                !e.currentTarget.hasPointerCapture(e.pointerId)
              )
                return;
              const [x, y, u, v] = drag.current;
              setPan([u + e.clientX - x, v + e.clientY - y]);
            }}
            onPointerUp={(e) => {
              const [x, y] = drag.current;
              drag.current = [];
              if (
                pick &&
                center &&
                Math.hypot(x - e.clientX, y - e.clientY) < 6
              ) {
                const rect = e.currentTarget.getBoundingClientRect();
                choose(
                  e.clientX - rect.left - size[0] / 2 - pan[0],
                  e.clientY - rect.top - size[1] / 2 - pan[1],
                );
              }
            }}
          >
            {demo && (
              <img
                draggable={false}
                className="art"
                alt=""
                src={import.meta.env.BASE_URL + "lake.svg"}
                style={{
                  width: 9600 * scale,
                  transform:
                    "translate(calc(-50% + " +
                    (pan[0] - point.x * scale) +
                    "px),calc(-50% + " +
                    (pan[1] + point.y * scale) +
                    "px))",
                }}
              />
            )}
            {!demo && !center && (
              <div className="mapHint">选择参考位置，查看附近收藏</div>
            )}
          </div>
          {center && (
            <div
              className="origin"
              style={{ marginLeft: pan[0], marginTop: pan[1] }}
            />
          )}
          {clustered.map(({ x, y, items }) => {
            const p = items.find((p) => p.id === selected) || items[0],
              Icon = icons[p.category];
            const active = selected === p.id;
            return (
              <button
                key={p.id}
                aria-label={"地图 · " + p.name}
                className={
                  "marker " +
                  (active ? "active " : "") +
                  (p.visited ? "visited" : "")
                }
                style={{
                  marginLeft: x + pan[0],
                  marginTop: y + pan[1],
                  background: active ? "#ed7141" : colors[p.category],
                }}
                onClick={() => {
                  if (items.length > 1) setGroup(items);
                  else select(p);
                }}
              >
                {items.length > 1 ? (
                  items.length
                ) : (
                  <Icon size={18} strokeWidth={2.4} />
                )}
                {active && <strong>{p.name.split(" · ")[0]}</strong>}
              </button>
            );
          })}
          {visibleGroup.length > 0 && (
            <div className="group">
              {visibleGroup.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    select(p);
                    setGroup([]);
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          {moved && <Crosshair className="cross" />}
          {moved && center && (
            <button
              className="research"
              onClick={() => choose(-pan[0], -pan[1])}
            >
              {pick ? "选中十字位置" : "在这里重新搜索"}
            </button>
          )}
          {pick && <MapPin className="pickPin" fill="#f47945" />}
          {!pick && (
            <button className="mapLocation" onClick={props.location}>
              <MapPin size={17} />
              {demo
                ? "杭州 · " + (label || "自选位置")
                : center
                  ? props.locationLabel || "自选位置"
                  : "选择位置"}
              <ChevronDown size={15} />
            </button>
          )}
          {!demo && config.js && center?.crs === "GCJ02" && (
            <button
              className="online"
              onClick={() => {
                if (
                  confirm(
                    "加载高德地图将发送视野中心、可见坐标及网络信息，继续吗？",
                  )
                )
                  setOnline(true);
              }}
            >
              在线地图
            </button>
          )}
          <div className="controls">
            <button
              title="放大"
              onClick={() => setZoom(Math.min(zoom * 1.4, 6))}
            >
              <Plus />
            </button>
            <button
              title="缩小"
              onClick={() => setZoom(Math.max(zoom / 1.4, 0.25))}
            >
              <Minus />
            </button>
            <button
              title={demo || pick ? "回到中心" : "定位与参考位置"}
              onClick={() => {
                if (!demo && !pick) {
                  props.location();
                  return;
                }
                setPan([0, 0]);
                setZoom(1);
              }}
            >
              <LocateFixed />
            </button>
          </div>
          <span className="attribution">
            {demo ? "杭州 · 演示示意图" : "相对位置示意 · 无底图"}　直线距离
          </span>
        </>
      )}
    </div>
  );
}
function OnlineMap({
  center,
  places,
  select,
  change,
  close,
  pick,
}: Props & { close: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ center, places, select });
  latest.current = { center, places, select };
  const [pos, setPos] = useState<Point>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const timeout = setTimeout(() => setFailed(true), 12000);
    function receive(e: MessageEvent) {
      const { center, places, select } = latest.current;
      if (e.source !== frame.current?.contentWindow || !e.data) return;
      if (e.data.loaded) {
        clearTimeout(timeout);
        setFailed(false);
      }
      if (e.data.failed) setFailed(true);
      if (e.data.ready) {
        frame.current?.contentWindow?.postMessage(
          {
            center: [center!.x, center!.y],
            pins: places.map((p) =>
              p.point?.crs === "GCJ02" ? [p.point.x, p.point.y] : null,
            ),
          },
          "*",
        );
      }
      if (Number.isInteger(e.data.index) && places[e.data.index])
        select(places[e.data.index]);
      if (
        Number.isFinite(e.data.x) &&
        Number.isFinite(e.data.y) &&
        Math.abs(e.data.x) <= 180 &&
        Math.abs(e.data.y) <= 90
      )
        setPos({ x: e.data.x, y: e.data.y, origin: "amap", crs: "GCJ02" });
    }
    window.addEventListener("message", receive);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
    };
  }, []);
  return (
    <>
      <iframe
        title="高德在线地图"
        ref={frame}
        sandbox="allow-scripts"
        src={
          import.meta.env.BASE_URL +
          "map.html#" +
          encodeURIComponent(config.js!)
        }
      />
      <button className="mapLocation" onClick={close}>
        {failed ? "加载失败 · 返回示意图" : "返回示意图"}
      </button>
      {pos && (
        <button
          className="research"
          onClick={() => {
            change(pos);
            close();
          }}
        >
          {pick ? "确认点选" : "在这里重新搜索"}
        </button>
      )}
    </>
  );
}
