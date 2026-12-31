// server.ts
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import compression from "compression";
import express from "express";
var RAIZ = process.cwd();
var DIST = path.join(RAIZ, "dist");
var PORT = Number(process.env.PORT) || 3e3;
var previa = process.argv.includes("--previa");
var falla = "";
var version = () => {
  try {
    return createHash("sha256").update(fs.readFileSync(path.join(DIST, "index.html"))).digest("hex").slice(0, 12);
  } catch {
    return null;
  }
};
var limpio = (t) => t.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
var espera = () => `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="6"><title>SGX-Rffiti</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:20px;background:#05080f;color:#fff;font:16px/1.5 system-ui"><b style="color:#fdcc0d;font-size:22px">${falla ? "A la app le falta algo" : "Preparando la lata"}</b><span>Esta p\xE1gina se recarga sola.</span>${falla ? `<pre style="white-space:pre-wrap;max-width:90vw;font-size:13px;color:#dbe3ef">${limpio(falla)}</pre>` : ""}`;
var app = express();
app.disable("x-powered-by");
app.use(compression());
app.use((_q, r, sigue) => {
  r.setHeader("X-Content-Type-Options", "nosniff");
  r.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  sigue();
});
app.get("/health", (_q, r) => {
  const v = version();
  r.setHeader("Cache-Control", "no-store");
  r.status(v ? 200 : 503).json({ ok: !!v, app: "sgx-rffiti", version: v });
});
app.use(
  express.static(DIST, {
    index: false,
    // Lo de assets/ lleva su huella en el nombre. Lo demás se pregunta cada vez, y si no cambió contesta 304.
    setHeaders: (r, archivo) => r.setHeader("Cache-Control", path.relative(DIST, archivo).startsWith(`assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache")
  })
);
app.get("*", (q, r) => {
  if (path.extname(q.path) && q.path !== "/index.html") return void r.status(404).type("text").send("No existe");
  if (q.path !== "/") return r.redirect(302, `/${q.url.includes("?") ? q.url.slice(q.url.indexOf("?")) : ""}`);
  r.setHeader("Cache-Control", "no-cache");
  if (falla || !version()) return void r.status(503).type("html").send(espera());
  r.sendFile(path.join(DIST, "index.html"), { cacheControl: false });
});
app.listen(PORT, "0.0.0.0", () => console.log(`SGX-Rffiti en http://localhost:${PORT}`));
function firma() {
  const sale = [];
  const mira = (p) => {
    const s = fs.statSync(p, { throwIfNoEntry: false });
    if (!s) return;
    if (s.isDirectory()) for (const f of fs.readdirSync(p)) mira(path.join(p, f));
    else sale.push(`${p}:${s.mtimeMs}:${s.size}`);
  };
  for (const f of ["src", "public", "herramientas", "index.html", "vite.config.ts", "package.json"]) mira(path.join(RAIZ, f));
  return sale.join("\n");
}
async function vigila() {
  let ultima = "";
  for (; ; ) {
    const f = firma();
    if (f !== ultima) {
      ultima = f;
      try {
        const { build } = await import("vite");
        await build({ root: RAIZ, mode: "development", logLevel: "warn" });
        falla = "";
      } catch (e) {
        falla = e instanceof Error ? e.message : String(e);
        console.error(falla);
      }
    }
    await new Promise((si) => setTimeout(si, 1500));
  }
}
if (previa) {
  fs.rmSync(DIST, { recursive: true, force: true });
  void vigila();
}
