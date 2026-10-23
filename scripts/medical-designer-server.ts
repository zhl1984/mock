import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Connect, Plugin } from "vite";

/** Keep React history routes and missing assets inside the medical app namespace. */
export function medicalDesignerPlugin(): Plugin {
  let directory = "";
  const middleware: Connect.NextHandleFunction = async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (
      url.pathname !== "/ct-designer" &&
      !url.pathname.startsWith("/ct-designer/")
    ) {
      next();
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.statusCode = 405;
      res.end();
      return;
    }
    if (url.pathname === "/ct-designer") {
      res.writeHead(302, { Location: `/ct-designer/${url.search}` });
      res.end();
      return;
    }
    try {
      // Resolve and bound decoded paths before allowing the static middleware to serve them.
      const relative = decodeURIComponent(
        url.pathname.slice("/ct-designer/".length),
      );
      const filename = path.resolve(directory, relative);
      if (
        filename !== directory &&
        !filename.startsWith(`${directory}${path.sep}`)
      ) {
        res.statusCode = 403;
        res.end();
        return;
      }
      if (!path.extname(relative) || relative === "index.html") {
        const html = await readFile(path.join(directory, "index.html"));
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(req.method === "HEAD" ? undefined : html);
        return;
      }
      // Missing scripts must return 404, never the management SPA fallback.
      if (!(await stat(filename)).isFile())
        throw new Error("Not a static file");
      next();
    } catch {
      res.statusCode = 404;
      res.end("CT designer resource not found. Run yarn medical:build.");
    }
  };
  return {
    name: "medical-designer-static-routes",
    configResolved(config) {
      directory = path.resolve(config.publicDir, "ct-designer");
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      directory = path.resolve(
        server.config.root,
        server.config.build.outDir,
        "ct-designer",
      );
      server.middlewares.use(middleware);
    },
  };
}
