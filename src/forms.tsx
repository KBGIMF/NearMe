import { useState } from "react";
import { categories, coord, type Candidate, type Point } from "./domain";
type Fields = Pick<Candidate, "name" | "city" | "category" | "address">;
export function PlaceFields({
  data,
  update,
}: {
  data: Fields;
  update: (v: Partial<Fields>) => void;
}) {
  return (
    <>
      <label>
        地点名称
        <input
          maxLength={100}
          placeholder="输入店名或地点"
          value={data.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          城市
          <input
            maxLength={40}
            value={data.city}
            onChange={(e) => update({ city: e.target.value })}
          />
        </label>
        <label>
          类别
          <select
            value={data.category}
            onChange={(e) =>
              update({ category: e.target.value as Fields["category"] })
            }
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        地址
        <input
          maxLength={220}
          value={data.address}
          onChange={(e) => update({ address: e.target.value })}
        />
      </label>
    </>
  );
}
export function Coordinates({ onPoint }: { onPoint: (p: Point) => void }) {
  const [x, setX] = useState(""),
    [y, setY] = useState(""),
    [crs, setCrs] = useState("WGS84");
  const parsed = coord.safeParse({ x: +x, y: +y, crs, origin: "own" });
  return (
    <section>
      <p>使用你有权保存的已核实坐标。只有同坐标系的地点参与距离计算。</p>
      <select
        aria-label="坐标系"
        value={crs}
        onChange={(e) => setCrs(e.target.value)}
      >
        <option value="WGS84">WGS-84 · GPS</option>
        <option value="GCJ02">GCJ-02</option>
      </select>
      <div className="pair">
        <label>
          经度
          <input
            type="number"
            step="any"
            value={x}
            onChange={(e) => setX(e.target.value)}
          />
        </label>
        <label>
          纬度
          <input
            type="number"
            step="any"
            value={y}
            onChange={(e) => setY(e.target.value)}
          />
        </label>
      </div>
      <button
        className="soft full"
        disabled={!x || !y || !parsed.success}
        onClick={() => parsed.success && onPoint(parsed.data)}
      >
        使用这个位置
      </button>
    </section>
  );
}
