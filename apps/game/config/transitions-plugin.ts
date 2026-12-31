import { createReadStream, copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

export function transitionsStaticPlugin(transitionsDir: string, outDir: string): Plugin {
  const serveFile = (req: { url?: string; headers: Record<string, string | string[] | undefined> }, res: {
    statusCode: number;
    setHeader: (k: string, v: string | number) => void;
    end: (body?: string) => void;
  }, next: () => void) => {
    const rawUrl = (req.url ?? "").split("?")[0] ?? "";
    const clean = decodeURIComponent(rawUrl).replace(/^\/+/, "");
    const publicRoot = path.dirname(transitionsDir);
    let filePath: string | null = null;
    if (clean.startsWith("transitions/")) {
      const rel = clean.slice("transitions/".length);
      if (rel.includes("..")) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }
      filePath = path.join(transitionsDir, rel);
    } else if (clean.startsWith("stage/") || clean.startsWith("voice/") || clean === "app-icon.jpg") {
      if (clean.includes("..")) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }
      filePath = path.join(publicRoot, clean);
    } else {
      return next();
    }
    if (!filePath || !existsSync(filePath)) return next();
    const stat = statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === ".mp4"
        ? "video/mp4"
        : ext === ".mp3"
          ? "audio/mpeg"
          : ext === ".json"
            ? "application/json; charset=utf-8"
            : ext === ".jpg" || ext === ".jpeg"
              ? "image/jpeg"
              : ext === ".png"
                ? "image/png"
                : "text/plain; charset=utf-8";
    res.setHeader("Content-Type", mime);
    res.setHeader("Accept-Ranges", "bytes");
    const range = req.headers.range;
    const rangeVal = Array.isArray(range) ? range[0] : range;
    if (rangeVal) {
      const m = /bytes=(\d*)-(\d*)/.exec(rangeVal);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Number(m[2]) : stat.size - 1;
        if (start >= stat.size || end >= stat.size || start > end) {
          res.statusCode = 416;
          res.setHeader("Content-Range", `bytes */${stat.size}`);
          res.end();
          return;
        }
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
        res.setHeader("Content-Length", end - start + 1);
        createReadStream(filePath, { start, end }).pipe(res as unknown as NodeJS.WritableStream);
        return;
      }
    }
    res.statusCode = 200;
    res.setHeader("Content-Length", stat.size);
    createReadStream(filePath).pipe(res as unknown as NodeJS.WritableStream);
  };

  return {
    name: "lifegame-transitions-static",
    configureServer(server) {
      server.middlewares.use(serveFile);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveFile);
    },
    closeBundle() {
      const publicRoot = path.dirname(transitionsDir);
      if (existsSync(transitionsDir)) {
        const dest = path.join(outDir, "transitions");
        mkdirSync(dest, { recursive: true });
        for (const file of readdirSync(transitionsDir)) {
          copyFileSync(path.join(transitionsDir, file), path.join(dest, file));
        }
      }
      const stageDir = path.join(publicRoot, "stage");
      if (existsSync(stageDir)) {
        const stageDest = path.join(outDir, "stage");
        mkdirSync(stageDest, { recursive: true });
        for (const file of readdirSync(stageDir)) {
          copyFileSync(path.join(stageDir, file), path.join(stageDest, file));
        }
      }
      const voiceDir = path.join(publicRoot, "voice");
      if (existsSync(voiceDir)) {
        const voiceDest = path.join(outDir, "voice");
        mkdirSync(voiceDest, { recursive: true });
        for (const file of readdirSync(voiceDir)) {
          copyFileSync(path.join(voiceDir, file), path.join(voiceDest, file));
        }
      }
      const iconSrc = path.join(publicRoot, "app-icon.jpg");
      if (existsSync(iconSrc)) {
        mkdirSync(outDir, { recursive: true });
        copyFileSync(iconSrc, path.join(outDir, "app-icon.jpg"));
      }
    },
  };
}
