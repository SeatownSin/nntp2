/**
 * The local app: the JSON API and the React front end on one port, for the
 * user whose content repository is at `me.dir`. Run with `npm start`.
 */
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer as createVite } from "vite";
import { appPort, config, root } from "../src/config.ts";
import { keepBytesOf } from "../src/own/bytes.ts";
import { handleApi, isOwnOrigin } from "./api.ts";

const port = appPort();

try {
  await keepBytesOf(config.meDir, config.keyFile);
} catch (e) {
  // The page still starts, and says what is wrong with the key or the repository.
  console.error(`could not check ${config.meDir}: ${e instanceof Error ? e.message : String(e)}`);
}

const server = http.createServer();
const vite = await createVite({
  root: path.join(root, "app/web"),
  // A cache for each port: servers for several users started at once would
  // otherwise rebuild one shared cache at the same moment and break it.
  cacheDir: path.join(root, "node_modules", ".vite", `port-${port}`),
  configFile: false,
  plugins: [react()],
  resolve: {
    alias: {
      // The build that Markdown gets for a page uses `document`, which the worker in app/web/quick.ts does not have.
      "decode-named-character-reference": fileURLToPath(import.meta.resolve("decode-named-character-reference")),
    },
  },
  appType: "spa",
  server: {
    middlewareMode: true,
    hmr: { server },
    // Without this, Vite serves every file under the repository, and me/ is there.
    fs: { allow: ["app/web", "src", "node_modules"].map((d) => path.join(root, d)) },
  },
  logLevel: "warn",
});

server.on("request", (req, res) => {
  if (!isOwnOrigin(req, port)) {
    res.writeHead(403, { "content-type": "text/plain" }).end("This app answers only its own page.\n");
    return;
  }
  handleApi(req, res, config)
    .then((handled) => {
      if (!handled) vite.middlewares(req, res);
    })
    .catch((e: unknown) => {
      res.writeHead(500).end(String(e));
    });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`nntp2 app for ${config.meDir}${config.branch === undefined ? "" : ` on branch ${config.branch}`}`);
  console.log(`open http://localhost:${port}`);
});
