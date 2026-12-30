export async function recognize(
  file: File,
  top: number,
  bottom: number,
  progress: (v: number) => void,
  signal: AbortSignal,
) {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  signal.throwIfAborted();
  const root = new URL(import.meta.env.BASE_URL + "ocr/", location.href).href;
  const worker = await createWorker("chi_sim", OEM.LSTM_ONLY, {
    workerPath: root + "worker.min.js",
    corePath: root,
    langPath: root.slice(0, -1),
    workerBlobURL: false,
    cacheMethod: "none",
    errorHandler: () => {
      progress(-1);
    },
    logger: (m) => {
      if (m.status === "recognizing text")
        progress(Math.round(m.progress * 100));
    },
  });
  const stop = () => {
    void worker.terminate();
  };
  signal.addEventListener("abort", stop);
  try {
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    const bitmap = await createImageBitmap(file);
    try {
      signal.throwIfAborted();
      const { width: w, height: h } = bitmap;
      if (w * h > 32000000 || h > 60000) throw Error("图片过大");
      const canvas = document.createElement("canvas");
      const scale = Math.min(1.5, 1250 / w);
      const page = Math.floor(1800 / scale);
      const end = Math.round(h * (1 - bottom / 100));
      const lines: string[] = [];
      for (
        let y = Math.round((h * top) / 100);
        y < end;
        y += Math.floor(page * 0.93)
      ) {
        const height = Math.min(page, end - y);
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(height * scale);
        const c = canvas.getContext("2d")!;
        c.fillStyle = "white";
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.drawImage(bitmap, 0, y, w, height, 0, 0, canvas.width, canvas.height);
        const result = await worker.recognize(
          canvas,
          {},
          { text: true, blocks: true },
        );
        const rows =
          result.data.blocks?.flatMap((b) =>
            b.paragraphs.flatMap((p) => p.lines.map((l) => l.text)),
          ) ?? result.data.text.split("\n");
        for (const row of rows)
          if (row.trim() && !lines.includes(row.trim())) lines.push(row.trim());
        if (y + height >= end) break;
      }
      return lines.join("\n");
    } finally {
      bitmap.close();
    }
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
