import { useEffect, useRef, useState } from "react";
import { ImagePlus, Lock, Trash2 } from "lucide-react";
import { recognize } from "./ocr";

type Page = { file: File; top: number; bottom: number };
const makePage = (file: File): Page => ({ file, top: 0, bottom: 0 });
function Preview({ page }: { page: Page }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(page.file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [page.file]);
  return url ? (
    <div className="cropPreview">
      <img
        className="preview"
        src={url}
        style={{ clipPath: "inset(" + page.top + "% 0 " + page.bottom + "%)" }}
        alt="截图预览"
      />
    </div>
  ) : null;
}

async function readPage(
  page: Page,
  parent: AbortSignal,
  progress: (n: number) => void,
) {
  const stop = new AbortController();
  const abort = () => stop.abort();
  parent.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 15000);
  try {
    return await Promise.race([
      recognize(
        page.file,
        page.top,
        page.bottom,
        (n) => {
          if (n < 0) abort();
          else if (!stop.signal.aborted) progress(n);
        },
        stop.signal,
      ),
      new Promise<never>((_, reject) =>
        stop.signal.addEventListener(
          "abort",
          () => reject(Error("取消或超时")),
          { once: true },
        ),
      ),
    ]);
  } finally {
    clearTimeout(timer);
    parent.removeEventListener("abort", abort);
  }
}

export function Screenshots({
  initial = [],
  demo,
  busy,
  setBusy,
  review,
}: {
  initial?: File[];
  demo: boolean;
  busy: string;
  setBusy: (s: string) => void;
  review: (rows: string[], message: string) => void;
}) {
  const [pages, setPages] = useState<Page[]>(() => initial.map(makePage));
  const [current, setCurrent] = useState(0);
  const [error, setError] = useState("");
  const cancel = useRef<AbortController | null>(null);
  useEffect(() => () => cancel.current?.abort(), []);
  const page = pages[current];
  function add(files: File[]) {
    if (!files.length) return;
    if (files.length + pages.length > 6) {
      setError("每批最多 6 张，请减少数量或分批处理。");
      return;
    }
    if (
      files.some(
        (f) =>
          f.size > 12582912 ||
          !["image/jpeg", "image/png", "image/webp"].includes(f.type),
      )
    ) {
      setError("每张请使用 12 MB 内的 JPG、PNG 或 WebP。");
      return;
    }
    setError("");
    setCurrent(pages.length);
    setPages([...pages, ...files.map(makePage)]);
  }
  async function run() {
    const controller = new AbortController();
    cancel.current = controller;
    const rows: string[] = [];
    const failures: number[] = [];
    setError("");
    for (const [i, item] of pages.entries()) {
      setCurrent(i);
      const prefix = "本机识别 " + (i + 1) + " / " + pages.length;
      setBusy(prefix);
      let text = "";
      try {
        text = await readPage(item, controller.signal, (n) =>
          setBusy(prefix + " · " + n + "%"),
        );
      } catch {
        text = "";
      }
      if (controller.signal.aborted) return;
      if (!text.trim()) failures.push(i + 1);
      rows.push(text);
    }
    setBusy("");
    if (failures.length === pages.length) {
      setError("识别失败或超时，请检查模型是否已下载，尝试裁剪或手动填写。");
      return;
    }
    review(
      rows,
      failures.length
        ? "第 " +
            failures.join("、") +
            " 张未能识别。其余结果已保留，可手动补充。"
        : "",
    );
  }
  return (
    <>
      {demo && (
        <button
          className="link"
          disabled={!!busy}
          onClick={async () => {
            try {
              setBusy("加载示例…");
              const r = await fetch(import.meta.env.BASE_URL + "example.png");
              if (!r.ok) throw Error();
              add([
                new File([await r.blob()], "example.png", {
                  type: "image/png",
                }),
              ]);
            } catch {
              setError("示例截图暂不可用");
            } finally {
              setBusy("");
            }
          }}
        >
          试试双店攻略截图 ↗
        </button>
      )}
      <label className="upload">
        <ImagePlus />
        {pages.length ? "继续添加" : "选择攻略截图"} · 最多 6 张
        <input
          type="file"
          multiple
          disabled={!!busy}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            add(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
      </label>
      {page && (
        <>
          <div className="row">
            <div className="summaryList">
              {pages.map((_, i) => (
                <button
                  className={i === current ? "primary" : "soft"}
                  key={i}
                  disabled={!!busy}
                  onClick={() => setCurrent(i)}
                  aria-label={"预览第 " + (i + 1) + " 张"}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <button
              className="danger"
              disabled={!!busy}
              aria-label="移除此图"
              onClick={() => {
                setPages(pages.filter((_, i) => i !== current));
                setCurrent(Math.max(0, current - 1));
                setError("");
              }}
            >
              <Trash2 />
            </button>
          </div>
          <Preview page={page} />
          {(["top", "bottom"] as const).map((side) => (
            <label key={side}>
              裁去{side === "top" ? "顶部" : "底部"} {page[side]}%
              <input
                type="range"
                disabled={!!busy}
                min={0}
                max={45}
                value={page[side]}
                onChange={(e) =>
                  setPages(
                    pages.map((p, i) =>
                      i === current ? { ...p, [side]: +e.target.value } : p,
                    ),
                  )
                }
              />
            </label>
          ))}
        </>
      )}
      <p>
        <Lock size={14} /> 逐张在本机识别，不保存原图。
        {import.meta.env.MODE === "offline"
          ? "识别模型已随应用安装。"
          : "首次下载约 6 MB。"}
        请逐张裁去私人聊天和手机号。
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="primary full" disabled={!page || !!busy} onClick={run}>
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
  );
}
