// The static server of the built site and the list of its pages. The render check and the start loads use them.
import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { createGzip } from "node:zlib";

/** A page of the built site. */
export interface Page {
  /** The HTML file, relative to `dist/`, with forward slashes. */
  readonly file: string;
  /** The path of the page under the base, for example "results/". */
  readonly path: string;
  /** A name for the screenshot files, for example "results". */
  readonly slug: string;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

/** The base of the build, as vite.config.ts makes it from SITE_BASE: "/" or "/packing/". */
export function siteBase(env: string | undefined): string {
  return env ? `${env.replace(/\/$/, "")}/` : "/";
}

/** The pages of the build: each HTML file under `dist/`, sorted. A new page needs no edit of this script. */
export async function findPages(dist: string): Promise<Page[]> {
  const files: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && entry.name.endsWith(".html")) files.push(relative(dist, full).split(sep).join("/"));
    }
  };
  await walk(dist);
  return files.sort().map((file) => {
    const path = file === "index.html" ? "" : file.endsWith("/index.html") ? file.slice(0, -"index.html".length) : file;
    const slug = path === "" ? "index" : path.replace(/\/$/, "").replace(/\.html$/, "").replace(/[^a-zA-Z0-9-]+/g, "_");
    return { file, path, slug };
  });
}

/** A static server of `dist/` under `base`. A path out of `dist/` or a missing file gets 404. */
export function serve(dist: string, base: string): Promise<Server> {
  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? "/", "http://localhost");
      let pathname: string;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        res.writeHead(400).end("bad path");
        return;
      }
      if (!pathname.startsWith(base)) {
        res.writeHead(404).end("not under the base");
        return;
      }
      let file = resolve(dist, `.${sep}${pathname.slice(base.length)}`);
      if (file !== dist && !file.startsWith(dist + sep)) {
        res.writeHead(404).end("not in dist");
        return;
      }
      try {
        if ((await stat(file)).isDirectory()) file = join(file, "index.html");
        await stat(file);
      } catch {
        res.writeHead(404).end("not found");
        return;
      }
      const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
      // The host of the site sends each text file with gzip, so the check does so too. Thus a slow line gets the bytes that the weight counts.
      const zip = /^text\/|json|xml/.test(type) && /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
      res.writeHead(200, { "content-type": type, ...(zip ? { "content-encoding": "gzip" } : {}) });
      const body = createReadStream(file);
      if (zip) body.pipe(createGzip({ level: 9 })).pipe(res);
      else body.pipe(res);
    })();
  });
  return new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => done(server));
  });
}
