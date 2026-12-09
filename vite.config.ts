import { cpSync } from "node:fs";
import path from "node:path";
import type { ServerResponse } from "node:http";
import { defineConfig, type Plugin, type ViteDevServer } from "vite";
import { createReadStream, statSync } from "node:fs";

/** The host page fetches the demo content (`/demo/...` - the boot
 * document, examples, help, data) at runtime: vite serves it from
 * the repo root in dev, but a build must carry it into dist/ or a
 * packaged desktop app boots with an empty document. */
function copyDemo(): Plugin {
  return {
    name: "copy-demo",
    apply: "build",
    closeBundle() {
      cpSync(
        path.resolve(__dirname, "demo"),
        path.resolve(__dirname, "dist/demo"),
        {
          recursive: true,
        },
      );
    },
  };
}

/** The Python runtime (ADR-0030) is static files served under
 * `/pyodide/` - the page computes that URL from its own base, so
 * the root, a subfolder (GitHub Pages, /folio/) and the desktop
 * app all find it. A build copies the package's dist; dev serves
 * it straight from node_modules. Nothing is fetched at run time
 * from anywhere else (ADR-0005). */
const pyodideDist = path.resolve(__dirname, "node_modules/pyodide");

/** Dev: serve `/pyodide/*` straight from node_modules. Its own plugin,
 * `apply: "serve"` - it shared one with the build copy under
 * `apply: "build"`, so the dev server never served the runtime: every
 * `/pyodide/` request fell through to index.html and Python never
 * started (`npm run dev`, the desktop app's tauri dev, the e2e). */
function servePyodide(): Plugin {
  const MIME: Record<string, string> = {
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".wasm": "application/wasm",
    ".json": "application/json",
    ".a": "application/octet-stream",
    ".data": "application/octet-stream",
  };
  return {
    name: "serve-pyodide",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "";
        if (!url.startsWith("/pyodide/")) {
          next();
          return;
        }
        const rel = url.slice("/pyodide/".length).split("?")[0] ?? "";
        const file = path.join(pyodideDist, rel);
        if (
          !file.startsWith(pyodideDist + path.sep) ||
          !statSync(file, { throwIfNoEntry: false })?.isFile()
        ) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader(
          "content-type",
          MIME[path.extname(file)] ?? "application/octet-stream",
        );
        createReadStream(file).pipe(res);
      });
    },
  };
}

/**
 * Dev: never let a webview STORE anything the dev server serves.
 * A dev webview that answers from its DISK CACHE after the graph moved
 * on is the whole problem: `src/*.ts` is transformed against the
 * CURRENT dep optimizer hash, so a copy from before a re-optimization
 * keeps importing dep chunk files that no longer exist, and the dep
 * optimizer DELETES the chunk files its old entry named - mermaid's
 * per-type chunks are the classic casualty ("Diagram error: Importing
 * a module script failed" for state, pie, ER and gantt while the
 * flowchart still draws, because its chunk is already in memory).
 *
 * So nothing the dev server serves may be STORED: every response says
 * `no-store`, not just the app's own files. It started narrower (the
 * HTML entry and `src/*`, then the optimizer's output) and each gap
 * was one more report: a webview kept four generations of `mermaid.js`
 * - one URL, changed contents - and every one but the newest named
 * chunks that were gone. A second of parsing per request is a fair
 * price for a webview that cannot be stale (`just clear-webview-cache`
 * still exists for the cache a FIX cannot reach: one already on disk).
 */
function freshDevModules(): Plugin {
  return {
    name: "fresh-dev-modules",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      server.middlewares.use((_req, res, next) => {
        // At the WRITE, not before the response: Vite's own static
        // middleware sets `no-cache` for `/src/*` and `immutable` for
        // the deps AFTER any header a pre-middleware sets, so setting
        // it earlier is silently overwritten - the first version of
        // this plugin did exactly that and changed nothing.
        const response = res as ServerResponse;
        const writeHead = response.writeHead.bind(response);
        response.writeHead = ((...args: Parameters<typeof writeHead>) => {
          if (!response.headersSent)
            response.setHeader("Cache-Control", "no-store");
          return writeHead(...args);
        }) as typeof response.writeHead;
        next();
      });
    },
  };
}

/** Build: copy the runtime to dist/pyodide, beside the page. */
function copyPyodide(): Plugin {
  return {
    name: "copy-pyodide",
    apply: "build",
    closeBundle() {
      cpSync(pyodideDist, path.resolve(__dirname, "dist/pyodide"), {
        recursive: true,
      });
    },
  };
}

export default defineConfig({
  // Relative asset URLs: one build serves from "/", a subfolder
  // (GitHub Pages, /folio/) and the desktop app alike.
  base: "./",
  resolve: {
    alias: {
      "@folio": path.resolve(__dirname, "./src"),
    },
  },
  // The compute worker (ADR-0030) lazy-imports pyodide, so its
  // chunk splits: workers must build as ES modules, not IIFE.
  worker: { format: "es" },
  // Pyodide loads its own files at run time; pre-bundling it is what
  // its docs say not to do - and a cold dev server found it late (in
  // the compute worker), re-optimized and RELOADED the page, so the
  // first compute test on a fresh CI runner timed out.
  optimizeDeps: {
    exclude: [
      "pyodide",
      // The grammar engine (ADR-0033) resolves its .wasm relative to
      // import.meta.url; pre-bundling rewrites that URL into the deps
      // dir, where the dev server cannot serve the wasm. Served raw,
      // the relative URL hits node_modules with the right MIME type.
      "harper.js",
    ],
    // Imported only by the JSCAD worker, so the startup scan missed
    // it: the first 3D model on a cold server re-optimized and
    // RELOADED every open page - a flaky smoke test in CI.
    // Mermaid must stay IN: served raw, WebKitGTK refuses its
    // `export *` chains ("Importing binding name 'default' cannot be
    // resolved by star export entries") and no diagram renders at all.
    include: ["@jscad/modeling"],
  },
  build: {
    emptyOutDir: true,
    rollupOptions: {
      input: "index.html",
      output: {
        format: "es",
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
    outDir: path.resolve(__dirname, "dist"),
  },
  plugins: [copyDemo(), servePyodide(), copyPyodide(), freshDevModules()],
});
