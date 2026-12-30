import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => ({
  ...(mode === "offline"
    ? { envDir: false as const, envPrefix: "NEARME_OFFLINE_" }
    : {}),
  base: mode === "offline" ? "/" : process.env.BASE_PATH || "/",
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": "http://127.0.0.1:4174",
      "/_AMapService": "http://127.0.0.1:4174",
    },
  },
}));
