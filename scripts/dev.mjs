import { createServer } from "vite";
import { createGateway } from "../gateway/server.mjs";

const gateway = await createGateway();
const target = await gateway.listen({ host: "127.0.0.1", port: 0 });
try {
  const server = await createServer({
    server: {
      host: "127.0.0.1",
      strictPort: true,
      proxy: { "/api": target, "/_AMapService": target },
    },
  });
  await server.listen();
  server.printUrls();
  server.httpServer.once("close", () => gateway.close());
} catch (err) {
  await gateway.close();
  throw err;
}
