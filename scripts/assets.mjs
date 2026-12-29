import { mkdir, copyFile } from "node:fs/promises";
import sharp from "sharp";
await mkdir("public/ocr", { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz",
  ...["", "-simd", "-relaxedsimd"].map(
    (cpu) => "tesseract.js-core/tesseract-core" + cpu + "-lstm.wasm.js",
  ),
]) {
  await copyFile("node_modules/" + file, "public/ocr/" + file.split("/").pop());
}
for (const n of [192, 512])
  await sharp("public/pin.svg", { density: 800 })
    .resize(n)
    .png()
    .toFile("public/icon-" + n + ".png");
