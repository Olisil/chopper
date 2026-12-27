import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";

// "0.1.0" shows as "0.1"; a patch number shows only when it is not 0 (as in the other Nassau apps).
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const version = pkg.version.replace(/\.0$/, "");

/**
 * Local stand-in for src/worker.ts: `npm run dev` answers <base>api/* with the same handler the
 * Webflow Cloud worker uses, on an in-memory store and with sign-in skipped (user "dev").
 */
function devApi(): Plugin {
  return {
    name: "chopper-dev-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !/\/api\//.test(req.url)) return next();
        try {
          const mod = await server.ssrLoadModule("/src/server/dev.ts");
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const body = chunks.length ? Buffer.concat(chunks).toString("utf8") : undefined;
          const request = new Request(new URL(req.url, "http://localhost"), { method: req.method, headers: req.headers as Record<string, string>, body: body && req.method !== "GET" ? body : undefined });
          const response: Response = await mod.devHandle(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await response.text());
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}

// No `base` here on purpose: Webflow Cloud sets it at build time from the mount path.
export default defineConfig({
  plugins: [devApi()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  // Two pages: the planner, and Nassau VR (vr/), the menu for VR headsets. Only for the browser build:
  // Webflow Cloud's builder also builds the worker as its own environment, which has no HTML pages.
  environments: { client: { build: { rollupOptions: { input: { main: "index.html", vr: "vr/index.html" } } } } },
});
