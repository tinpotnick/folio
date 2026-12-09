import { cpSync } from "node:fs";
import path from "node:path";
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
 * Dev: never let a webview cache the app's own transformed modules.
 * `src/*.ts` is transformed against the CURRENT dep optimizer hash, so
 * a cached copy from before a re-optimization keeps importing dep
 * chunk files that no longer exist - WebKitGTK (the desktop app's dev
 * webview) served one such copy from its disk cache for hours after
 * the server had moved on, and every diagram showed "Diagram error:
 * Importing a module script failed". Vite marks the deps themselves
 * immutable, which is safe: their URLs carry a content hash, so a
 * changed dep is a changed URL. The app's own files carry no hash, so
 * they must not be stored.
 */
function freshDevModules(): Plugin {
  return {
    name: "fresh-dev-modules",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0] ?? "";
        if (
          path === "/" ||
          path.endsWith(".html") ||
          path.startsWith("/src/") ||
          // The dep optimizer's own output too: its entry files are
          // re-written on every re-optimization and the chunk files
          // they name are DELETED when it runs again, so a webview
          // holding the old ones asks for files that no longer exist -
          // mermaid's per-type chunks are the classic casualty
          // ("Diagram error: Importing a module script failed" for
          // state, pie, ER and gantt while the flowchart still draws,
          // because its chunk was already in memory). Vite marks deps
          // `no-cache`; a webview that answers from disk after the
          // graph moved on does not revalidate the way we need.
          path.startsWith("/node_modules/.vite/")
        ) {
          res.setHeader("Cache-Control", "no-store");
        }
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
