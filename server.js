// server.ts
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import compression from "compression";
import express2 from "express";

// servidor/puente.ts
import express from "express";
import { WebSocketServer } from "ws";
var MAX = { salas: 400, latas: 12, mensaje: 4e6, cola: 60 };
var GRACIA = 9e3;
var ID = /^[\w-]{6,64}$/;
function creaPuente(gracia = GRACIA) {
  const salas = /* @__PURE__ */ new Map();
  const manda = (p, m) => {
    const t = typeof m === "string" ? m : JSON.stringify(m);
    if (p.di) p.di(t);
    else if (p.espera.length < MAX.cola) p.espera.push(t);
  };
  const conecta = (p, di, cuelga) => {
    const antes = p.cuelga;
    p.di = di;
    p.cuelga = cuelga;
    antes();
    if (p.adios) clearTimeout(p.adios);
    p.adios = null;
    di('{"t":"ok"}');
    p.espera.splice(0).forEach(di);
  };
  const fuera = (id, sala, p) => {
    if (p.adios) clearTimeout(p.adios);
    p.di = null;
    if (p.papel === "pantalla") {
      if (salas.get(id) !== sala) return;
      salas.delete(id);
      for (const l of sala.latas.values()) {
        manda(l, { t: "fin" });
        l.cuelga();
      }
    } else if (sala.latas.get(p.yo) === p) {
      sala.latas.delete(p.yo);
      manda(sala.pantalla, { t: "sale", de: p.yo });
    }
  };
  function entra(q, di, cuelga) {
    const s = (k) => typeof q[k] === "string" ? q[k] : "";
    const [id, yo, llave, papel] = [s("sala"), s("yo"), s("llave"), s("papel")];
    if (!ID.test(id) || !ID.test(yo)) return { no: "mal" };
    const nueva = (meta) => ({ yo, papel, meta, di: null, cuelga: () => void 0, espera: [], adios: null });
    let sala = salas.get(id);
    let p;
    if (papel === "pantalla") {
      if (!ID.test(llave) || sala && sala.llave !== llave) return { no: "mal" };
      if (!sala) {
        if (salas.size >= MAX.salas) return { no: "lleno" };
        sala = { llave, pantalla: nueva(null), latas: /* @__PURE__ */ new Map() };
        salas.set(id, sala);
      }
      p = sala.pantalla;
    } else {
      if (!sala) return { no: "nosala" };
      const ya = sala.latas.get(yo);
      if (!ya && sala.latas.size >= MAX.latas) return { no: "lleno" };
      let meta = null;
      try {
        meta = JSON.parse(s("meta").slice(0, 400) || "null");
      } catch {
      }
      p = ya ?? nueva(meta);
      if (!ya) {
        sala.latas.set(yo, p);
        manda(sala.pantalla, { t: "entra", de: yo, meta });
      }
    }
    conecta(p, di, cuelga);
    const suya = sala;
    return {
      cae() {
        if (p.di !== di) return;
        p.di = null;
        p.cuelga = () => void 0;
        p.adios = setTimeout(() => fuera(id, suya, p), gracia);
      }
    };
  }
  function oye(q, texto) {
    const sala = salas.get(String(q.sala ?? ""));
    const yo = String(q.yo ?? "");
    if (!sala || texto.length > MAX.mensaje) return false;
    const pantalla = q.papel === "pantalla";
    if (pantalla && sala.llave !== q.llave) return false;
    const lata = pantalla ? null : sala.latas.get(yo);
    if (!pantalla && !lata) return false;
    for (const linea of texto.split("\n")) {
      if (!linea) continue;
      let m;
      try {
        m = JSON.parse(linea);
      } catch {
        continue;
      }
      if (lata) {
        if (m.t === "m") manda(sala.pantalla, { t: "m", de: yo, m: m.m });
        else if (m.t === "adios") fuera(String(q.sala), sala, lata);
      } else if (m.t === "adios") fuera(String(q.sala), sala, sala.pantalla);
      else {
        const l = sala.latas.get(String(m.a ?? ""));
        if (!l) continue;
        if (m.t === "m") manda(l, { t: "m", m: m.m });
        else if (m.t === "cierra") {
          manda(l, { t: "fin" });
          l.cuelga();
          fuera(String(q.sala), sala, l);
        }
      }
    }
    return true;
  }
  return { entra, oye, salas };
}
function ponPuente(app2, server) {
  const puente = creaPuente();
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX.mensaje });
  server.on("upgrade", (req, socket, head) => {
    const u = new URL(req.url ?? "/", "http://x");
    if (u.pathname !== "/puente") return void socket.destroy();
    wss.handleUpgrade(req, socket, head, (w) => {
      const q = Object.fromEntries(u.searchParams);
      const e = puente.entra(q, (t) => w.readyState === w.OPEN && w.send(t), () => w.close());
      if ("no" in e) {
        w.send(JSON.stringify({ t: e.no }));
        return w.close();
      }
      w.vivo = true;
      w.on("pong", () => w.vivo = true);
      w.on("message", (d) => puente.oye(q, d.toString()));
      w.on("close", () => e.cae());
      w.on("error", () => w.close());
    });
  });
  setInterval(() => {
    for (const w of wss.clients) {
      if (!w.vivo) w.terminate();
      w.vivo = false;
      w.ping();
    }
  }, 2e4).unref();
  const abierto = (r) => r.set({ "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" });
  app2.get("/puente/oye", (q, r) => {
    abierto(r).set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no", "Content-Encoding": "identity" });
    r.flushHeaders();
    r.write(`:${" ".repeat(2048)}

`);
    const e = puente.entra(q.query, (t) => void r.write(`data: ${t}

`), () => r.end());
    if ("no" in e) return void r.end(`data: ${JSON.stringify({ t: e.no })}

`);
    const late = setInterval(() => r.write(": sigue\n\n"), 12e3);
    q.on("close", () => {
      clearInterval(late);
      e.cae();
    });
  });
  app2.post("/puente/di", express.text({ type: "*/*", limit: MAX.mensaje }), (q, r) => {
    const ok = puente.oye(q.query, typeof q.body === "string" ? q.body : "");
    abierto(r).status(ok ? 204 : 410).end();
  });
}

// server.ts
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
var app = express2();
app.disable("x-powered-by");
app.use(compression({ filter: (q, r) => !q.path.startsWith("/puente") && compression.filter(q, r) }));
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
  express2.static(DIST, {
    index: false,
    // Lo de assets/ lleva su huella en el nombre. Lo demás se pregunta cada vez, y si no cambió contesta 304.
    setHeaders: (r, archivo) => r.setHeader("Cache-Control", path.relative(DIST, archivo).startsWith(`assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache")
  })
);
var servidor = createServer(app);
ponPuente(app, servidor);
app.get("*", (q, r) => {
  if (path.extname(q.path) && q.path !== "/index.html") return void r.status(404).type("text").send("No existe");
  if (q.path !== "/") return r.redirect(302, `/${q.url.includes("?") ? q.url.slice(q.url.indexOf("?")) : ""}`);
  r.setHeader("Cache-Control", "no-cache");
  if (falla || !version()) return void r.status(503).type("html").send(espera());
  r.sendFile(path.join(DIST, "index.html"), { cacheControl: false });
});
servidor.listen(PORT, "0.0.0.0", () => console.log(`SGX-Rffiti en http://localhost:${PORT}`));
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
