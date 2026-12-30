import { useMemo, useState } from "react";
import {
  distance,
  displayDistance,
  navigation,
  type Point,
  type Place,
} from "./domain";

export function plan(
  start: Point | null,
  places: Place[],
  minutes: number,
  stay: number,
) {
  const pool = places
    .filter((p) => Number.isFinite(distance(start, p.point)))
    .slice(0, 12);
  const legs = pool.map((p) => pool.map((q) => distance(p.point, q.point)));
  let best: number[] = [],
    length = Infinity;
  function search(path: number[], meters: number) {
    if (
      path.length > best.length ||
      (path.length === best.length && meters < length)
    ) {
      best = path;
      length = meters;
    }
    if (path.length === 4) return;
    const prev = path.at(-1);
    pool.forEach((p, i) => {
      if (path.includes(i)) return;
      const next =
        meters +
        (prev === undefined ? distance(start, p.point) : legs[prev][i]);
      if (next / 70 + stay * (path.length + 1) <= minutes)
        search([...path, i], next);
    });
  }
  search([], 0);
  return {
    stops: best.map((i) => pool[i]),
    length,
    total: Math.ceil(length / 70) + stay * best.length,
  };
}
export function Walk({
  start,
  places,
}: {
  start: Point | null;
  places: Place[];
}) {
  const [minutes, time] = useState(90),
    [stay, pause] = useState(15);
  const [skip, omit] = useState<string[]>([]),
    [done, mark] = useState<string[]>([]);
  const { stops, length, total } = useMemo(
    () =>
      plan(
        start,
        places.filter((p) => !skip.includes(p.id)),
        minutes,
        stay,
      ),
    [places, start, minutes, stay, skip],
  );
  return (
    <div className="flow">
      <div className="row">
        <label>
          可用时间
          <select value={minutes} onChange={(e) => time(+e.target.value)}>
            {[30, 60, 90, 120, 180, 240].map((n) => (
              <option key={n} value={n}>
                {n} 分钟
              </option>
            ))}
          </select>
        </label>
        <label>
          每站停留
          <select value={stay} onChange={(e) => pause(+e.target.value)}>
            {[5, 15, 30, 45, 60].map((n) => (
              <option key={n} value={n}>
                {n} 分钟
              </option>
            ))}
          </select>
        </label>
      </div>
      <blockquote>
        <strong>
          {stops.length
            ? stops.length +
              " 站 · 约 " +
              total +
              " 分钟 · 直线 " +
              displayDistance(length)
            : "时间内暂无合适地点"}
        </strong>
        <p>
          从地图参考点出发，按直线每分钟 70
          米估算，不含绕路、排队和返程。请以实际路况为准。
        </p>
      </blockquote>
      {stops.map((p, i) => {
        const nav = navigation(p);
        return (
          <div className="leg" key={p.id}>
            <b>{i + 1}</b>
            <div>
              <strong>{p.name}</strong>
              <p>
                上一段直线{" "}
                {displayDistance(
                  distance(i ? stops[i - 1].point : start, p.point),
                )}{" "}
                · {p.address || p.category}
              </p>
              <div className="row">
                <button
                  className="link"
                  aria-pressed={done.includes(p.id)}
                  onClick={() =>
                    mark(
                      done.includes(p.id)
                        ? done.filter((x) => x !== p.id)
                        : [...done, p.id],
                    )
                  }
                >
                  {done.includes(p.id) ? "✓ 已完成" : "完成此站"}
                </button>
                {nav && (
                  <a href={nav} target="_blank" rel="noreferrer">
                    打开高德 ↗
                  </a>
                )}
                <button onClick={() => omit([...skip, p.id])}>跳过</button>
              </div>
            </div>
          </div>
        );
      })}
      {!!skip.length && (
        <button className="soft" onClick={() => omit([])}>
          恢复跳过的地点
        </button>
      )}
      <small>
        按当前附近列表前 12 个可选地点计算，优先多逛，再选最短顺序，最多 4
        站。完成标记仅本次有效。
        {start?.crs === "DEMO"
          ? "演示地点不提供导航。"
          : "打开高德会发送目的地。"}
      </small>
    </div>
  );
}
