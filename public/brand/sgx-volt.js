/* SGX Volt 3.2 · Spatialgineers LLC
   <sgx-volt mode="oscuro|claro" energy="0.5" semilla="0" fondo>TEXTO</sgx-volt>
   mode     oscuro = letra blanca · claro = letra azul        letra="blanco|azul|amarillo" la cambia
   semilla  un número: cambia el rayo de todas las letras     energy   0 a 1, qué tan cargada está la palabra
   fondo    pinta el patrón de rayos de la marca (sin él, el fondo queda transparente)       peso="fina" usa la cinta del logo del Summit
   quieto   lo mismo sin movimiento, dibujado una sola vez en un canvas común
   JS       el.text = 'HOLA' · el.strike() · el.strike(2) · el.semilla = 7 · el.semillas = [0, 1, 0] · el.ver('frente', false) · evento 'letra'
   Sin dependencias. */
(() => {
'use strict';
// ---------------------------------------------------------------- letras
// Cada letra es una cinta de un solo ancho que se dobla sobre la retícula del logo: 2 de ancho, 5 de alto, la barra sube 1 por cada 2.
// p: puntos por donde pasa · a/b: el extremo muere en otra cinta (0 tallo, 1 barra) o es un brazo de un cruce (2, con hacia dónde salen los brazos vecinos) · c: anillo · w: cinta más fina · z: qué tramo va encima
const SK = {"S":[2,[{"p":[2,5,2,6,0,5,0,2.5,2,3.5,2,1,0,0,0,1]}]],"P":[2,[{"p":[1,0.5,0,0,0,5,2,6,2,3.5,0,2.5],"b":[0,0,1]}]],"A":[2,[{"p":[1,0.5,0,0,0,5,2,6,2,-0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]}]],"T":[2,[{"p":[0,6,0,5,2,6,2,5]},{"p":[1,5.5,1,0.5,2,1],"a":[1,5,-1]}]],"I":[2,[{"p":[0,6,0,5,2,6,2,5]},{"p":[0,1,0,0,2,1,2,0]},{"p":[1,5.5,1,0.5],"a":[1,5,-1],"b":[1,0,1]}]],"L":[2,[{"p":[0,6.5,0,0,2,1,2,0]}]],"G":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,3.5,1.2,3.1]}]],"N":[2,[{"p":[0.8,0.4,0,0,0,5,0.5,5.25,1.5,0.75,2,1,2,6,1.2,5.6],"z":[0,1,2,4,5,6,3]}]],"E":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,0]},{"p":[0,2.5,2,3.5],"a":[0,0,1]}]],"R":[2,[{"p":[0,2,1.5,2.75,2,2.25,2,-0.5],"a":[0,0,1]},{"p":[0.8,0.4,0,0,0,5,2,6,2,3.5,0,2.5],"b":[0,0,1]}]],"U":[2,[{"p":[0.5,5.25,0,5,0,0,1.5,0.75,1.5,5.75,2,6,2,-0.5]}]],"M":[3.75,[{"p":[0.8,0.4,0,0,0,5,1,5.5,1.542,3.041,2.253,3.396,2.754,5.502,3.75,6,3.75,0,3.25,-0.25]}]],"B":[2,[{"p":[0,2,1.5,2.75,2,2.25,2,1,0,0,0,5,2,6,2,3.5,0,2.5],"a":[0,0,1],"b":[0,0,1],"z":[0,1,2,3,4,5,6,7]}]],"C":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,0]}]],"D":[2,[{"p":[0,0,0,5,1.5,5.75,2,5.25,2,1],"c":1}]],"F":[2,[{"p":[2,5,2,6,0,5,0,0,1,0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1]}]],"H":[2,[{"p":[0,6.5,0,0,0.8,0.4]},{"p":[1.2,5.6,2,6,2,-0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]}]],"J":[2,[{"p":[1.2,5.6,2,6,2,1,0,0,0,1]}]],"K":[2,[{"p":[0,6.5,0,0,0.8,0.4]},{"p":[0,2,1.5,2.75,2,2.25,2,-0.5],"a":[0,0,1]},{"p":[1.2,5.6,2,6,2,5,0.667,2.333],"b":[1,2,1,4.25]}]],"O":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1}]],"Q":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1},{"p":[1.5,2,2,1.5,2,-0.5]}]],"W":[3.75,[{"p":[2.95,5.6,3.75,6,3.75,1,2.75,0.5,2.208,2.959,1.497,2.604,0.996,0.498,0,0,0,6,0.5,6.25]}]],"V":[2,[{"p":[0.5,5.25,0,5,0,0,0.333,0.167,2,3.5,2,6,1.2,5.6]}]],"X":[2,[{"p":[0.5,5.25,0,5,0,2.5,1,3],"b":[2,-1,-2,1,2]},{"p":[1,3,2,3.5,2,-0.5],"a":[2,1,2,-1,-2]},{"p":[1.2,5.6,2,6,2,5,1,3],"b":[2,-2,-1,2,1]},{"p":[1,3,0,1,0,0,1,0.5],"a":[2,2,1,-2,-1]}]],"Y":[2,[{"p":[0.5,5.25,0,5,0,2.5,1,3],"b":[2,0,-1,1,2]},{"p":[1.2,5.6,2,6,2,5,1,3],"b":[2,-2,-1,0,-1]},{"p":[1,3,1,0.5,2,1],"a":[2,1,2,-2,-1]}]],"Z":[2,[{"p":[0,6,0,5,2,6,2,5,0,1,0,0,2,1,2,0]}]],"0":[2,[{"p":[0,0.75,0,5,1.5,5.75,2,5.25,2,1,0.5,0.25],"c":1}]],"1":[2,[{"p":[0.2,5.1,1,5.5,1,0.5],"b":[1,0,1]},{"p":[0,1,0,0,2,1,2,0]}]],"2":[2,[{"p":[0,6,0,5,2,6,2,3.5,0,2.5,0,0,2,1,2,0]}]],"3":[2,[{"p":[0,1,0,0,2,1,2,6,0,5,0,6]},{"p":[2,3.5,0,2.5],"a":[0,2,-1]}]],"4":[2,[{"p":[2,6.5,2,-0.5]},{"p":[0,6.5,0,2.5,2,3.5],"b":[0,2,-1]}]],"5":[2,[{"p":[2,6,0,5,0,2.5,2,3.5,2,1,0,0,0,1]}]],"6":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,3.5,0,2.5],"b":[0,0,1]}]],"7":[2,[{"p":[0,6,0,5,2,6,2,5,0,1,0,-0.5]}]],"8":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]}]],"9":[2,[{"p":[0,1,0,0,2,1,2,6,0,5,0,2.5,2,3.5],"b":[0,2,-1]}]],".":[0,[{"p":[0,-0.5,0,0.55]}]],":":[0,[{"p":[0,-0.5,0,0.55]},{"p":[0,2.7,0,3.75]}]],"…":[3.2,[{"p":[0,-0.5,0,0.55]},{"p":[1.6,-0.5,1.6,0.55]},{"p":[3.2,-0.5,3.2,0.55]}]],"•":[0,[{"p":[0,2.5,0,3.55]}]],"·":[0,[{"p":[0,2.5,0,3.55]}]],"!":[0,[{"p":[0,6.5,0,1.65]},{"p":[0,-0.5,0,0.55]}]],"?":[2,[{"p":[0,6,0,5,2,6,2,3.5,1,3,1,1.65]},{"p":[1,-0.5,1,0.55]}]],"¡":[0,[{"p":[0,-0.5,0,4.35]},{"p":[0,6.5,0,5.45]}]],"¿":[2,[{"p":[2,0,2,1,0,0,0,2.5,1,3,1,4.35]},{"p":[1,6.5,1,5.45]}]],",":[0.5,[{"p":[0.5,0.55,0.5,-0.4,0,-0.65]}]],";":[0.5,[{"p":[0.5,0.55,0.5,-0.4,0,-0.65]},{"p":[0.5,2.7,0.5,3.75]}]],"'":[0.5,[{"p":[0.5,6.5,0.5,5.45,0,5.2]}]],"\"":[2.1,[{"p":[0.5,6.5,0.5,5.45,0,5.2]},{"p":[2.1,6.5,2.1,5.45,1.6,5.2]}]],"-":[1.5,[{"p":[0,2.62,1.5,3.37]}]],"–":[2,[{"p":[0,2.5,2,3.5]}]],"—":[4,[{"p":[0,2,4,4]}]],"_":[2,[{"p":[0,-1.7,2,-0.7]}]],"+":[2,[{"p":[0,2.5,2,3.5]},{"p":[1,3,1,4.95],"a":[1,2.5,1]},{"p":[1,3,1,1.05],"a":[1,2.5,-1]}]],"=":[2,[{"p":[0,1.72,2,2.72]},{"p":[0,3.28,2,4.28]}]],"/":[2,[{"p":[2,6.5,2,5,0,1,0,-0.5]}]],"\\":[1.556,[{"p":[0,6.4,1.556,-0.6]}]],"|":[0,[{"p":[0,-1,0,7]}]],"(":[1,[{"p":[1,5.5,0,5,0,0.75,0.5,0.25,1.1,0.55]}]],")":[1,[{"p":[0,0.5,1,1,1,5.25,0.5,5.75,-0.1,5.45]}]],"[":[1,[{"p":[1,5.5,0,5,0,0,1,0.5]}]],"]":[1,[{"p":[0,0.5,1,1,1,6,0,5.5]}]],"°":[0.9,[{"p":[0,4.7,0,5.7,0.9,6.15,0.9,5.15],"c":1,"w":0.5}]],"*":[1.6,[{"p":[0.8,3.95,0.8,6.05],"w":0.5},{"p":[0,4.6,1.6,5.4],"w":0.5},{"p":[0.8,5,0.28,5.52],"w":0.5},{"p":[0.8,5,1.32,4.48],"w":0.5}]],"#":[2.2,[{"p":[0.55,-0.3,0.55,5.6],"w":0.62},{"p":[1.65,0.2,1.65,6.1],"w":0.62},{"p":[-0.25,1.3,2.45,2.65],"w":0.62},{"p":[-0.25,3.2,2.45,4.55],"w":0.62}]],"%":[2.7,[{"p":[2.7,6.4,2.7,5.74,0,0.34,0,-0.32],"w":0.62},{"p":[0,4.1,0,5.3,0.85,5.725,0.85,4.525],"c":1,"w":0.62},{"p":[1.85,0.35,1.85,1.55,2.7,1.975,2.7,0.775],"c":1,"w":0.62}]],"&":[2,[{"p":[1,3,2,3.5,2,-0.5],"a":[2,1,2,-1,-2]},{"p":[1,3,0,2.5,0,5,2,6,2,5,1,3],"a":[2,-1,-2,1,2],"b":[2,-2,-1,2,1]},{"p":[1,3,0,1,0,0,2,1],"a":[2,2,1,-2,-1],"b":[0,2,-1]}]],"@":[3.4,[{"p":[3.2,1.6,0,0,0,4.6,3.4,6.3,3.4,2.9,1.15,1.775,1.15,3.8,2.3,4.375,2.3,2.35],"w":0.62}]],"$":[2,[{"p":[1,5.5,1,7.3],"a":[1,5,1]},{"p":[1,0.5,1,-1.3],"a":[1,0,-1]},{"p":[2,5,2,6,0,5,0,2.5,2,3.5,2,1,0,0,0,1]}]],"€":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,0]},{"p":[-0.75,1.72,1.5,2.85],"w":0.55},{"p":[-0.75,2.75,1.5,3.875],"w":0.55}]],"<":[1.35,[{"p":[1.35,5.2,0,2.5,1.35,1.15]}]],">":[1.35,[{"p":[0,0.8,1.35,3.5,0,4.85]}]],"^":[1.06,[{"p":[0,4.9,0.53,5.96,1.06,5.43],"w":0.55}]],"~":[2.3,[{"p":[0,2.6,0.9,3.05,1.4,2.55,2.3,3],"w":0.8}]],"Á":[2,[{"p":[1,0.5,0,0,0,5,2,6,2,-0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]}],[1.12,7.42,2.35]],"À":[2,[{"p":[1,0.5,0,0,0,5,2,6,2,-0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]},{"p":[0.72,7.5,1.25,6.97],"w":0.34}]],"Ä":[2,[{"p":[1,0.5,0,0,0,5,2,6,2,-0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]},{"p":[0.35,6.45,0.35,7.15],"w":0.72},{"p":[1.65,7.1,1.65,7.8],"w":0.72}]],"Â":[2,[{"p":[1,0.5,0,0,0,5,2,6,2,-0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]},{"p":[0.5,6.72,1,7.72,1.5,7.22],"w":0.46}]],"Ã":[2,[{"p":[1,0.5,0,0,0,5,2,6,2,-0.5]},{"p":[0,2.5,2,3.5],"a":[0,0,1],"b":[0,2,-1]},{"p":[0.1,6.95,0.75,7.275,1.15,6.875,1.9,7.25],"w":0.6}]],"É":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,0]},{"p":[0,2.5,2,3.5],"a":[0,0,1]}],[1.12,7.42,2.35]],"È":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,0]},{"p":[0,2.5,2,3.5],"a":[0,0,1]},{"p":[0.72,7.5,1.25,6.97],"w":0.34}]],"Ë":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,0]},{"p":[0,2.5,2,3.5],"a":[0,0,1]},{"p":[0.35,6.45,0.35,7.15],"w":0.72},{"p":[1.65,7.1,1.65,7.8],"w":0.72}]],"Ê":[2,[{"p":[2,5,2,6,0,5,0,0,2,1,2,0]},{"p":[0,2.5,2,3.5],"a":[0,0,1]},{"p":[0.5,6.72,1,7.72,1.5,7.22],"w":0.46}]],"Í":[2,[{"p":[0,6,0,5,2,6,2,5]},{"p":[0,1,0,0,2,1,2,0]},{"p":[1,5.5,1,0.5],"a":[1,5,-1],"b":[1,0,1]}],[1.12,7.62,2.35]],"Ì":[2,[{"p":[0,6,0,5,2,6,2,5]},{"p":[0,1,0,0,2,1,2,0]},{"p":[1,5.5,1,0.5],"a":[1,5,-1],"b":[1,0,1]},{"p":[0.72,7.5,1.25,6.97],"w":0.34}]],"Ï":[2,[{"p":[0,6,0,5,2,6,2,5]},{"p":[0,1,0,0,2,1,2,0]},{"p":[1,5.5,1,0.5],"a":[1,5,-1],"b":[1,0,1]},{"p":[0.35,6.45,0.35,7.15],"w":0.72},{"p":[1.65,7.1,1.65,7.8],"w":0.72}]],"Î":[2,[{"p":[0,6,0,5,2,6,2,5]},{"p":[0,1,0,0,2,1,2,0]},{"p":[1,5.5,1,0.5],"a":[1,5,-1],"b":[1,0,1]},{"p":[0.5,6.72,1,7.72,1.5,7.22],"w":0.46}]],"Ó":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1}],[1.12,7.42,2.35]],"Ò":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1},{"p":[0.72,7.5,1.25,6.97],"w":0.34}]],"Ö":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1},{"p":[0.35,6.45,0.35,7.15],"w":0.72},{"p":[1.65,7.1,1.65,7.8],"w":0.72}]],"Ô":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1},{"p":[0.5,6.72,1,7.72,1.5,7.22],"w":0.46}]],"Õ":[2,[{"p":[0,0,0,5,2,6,2,1],"c":1},{"p":[0.1,6.95,0.75,7.275,1.15,6.875,1.9,7.25],"w":0.6}]],"Ú":[2,[{"p":[0.5,5.25,0,5,0,0,1.5,0.75,1.5,5.75,2,6,2,-0.5]}],[1.12,7.42,2.35]],"Ù":[2,[{"p":[0.5,5.25,0,5,0,0,1.5,0.75,1.5,5.75,2,6,2,-0.5]},{"p":[0.72,7.5,1.25,6.97],"w":0.34}]],"Ü":[2,[{"p":[0.5,5.25,0,5,0,0,1.5,0.75,1.5,5.75,2,6,2,-0.5]},{"p":[0.35,6.45,0.35,7.15],"w":0.72},{"p":[1.65,7.1,1.65,7.8],"w":0.72}]],"Û":[2,[{"p":[0.5,5.25,0,5,0,0,1.5,0.75,1.5,5.75,2,6,2,-0.5]},{"p":[0.5,6.72,1,7.72,1.5,7.22],"w":0.46}]],"Ñ":[2,[{"p":[0.8,0.4,0,0,0,5,0.5,5.25,1.5,0.75,2,1,2,6,1.2,5.6],"z":[0,1,2,4,5,6,3]},{"p":[0.1,6.95,0.75,7.275,1.15,6.875,1.9,7.25],"w":0.6}]],"Ç":[2,[{"p":[1,0.5,1,-1.15,0.45,-1.425],"a":[1,0,-1],"w":0.62},{"p":[2,5,2,6,0,5,0,0,2,1,2,0]}]]};
const ANCHO = 1.0545, FINA = .769, PASO = 1.5, ESPACIO = 2.2;       // la separación del logo siempre es 1.5
const cruce = (p, d, q, e) => { const n = d[0]*e[1] - d[1]*e[0]; if (Math.abs(n) < 1e-9) return null; const t = ((q[0]-p[0])*e[1] - (q[1]-p[1])*e[0]) / n; return [p[0]+d[0]*t, p[1]+d[1]*t]; };
const dirDe = (a, b) => { const x = b[0]-a[0], y = b[1]-a[1], l = Math.hypot(x, y) || 1; return [x/l, y/l]; };

/** Dobla una cinta. avance 0..1 = cuánto se ha desenrollado. Devuelve tramos con dos caras cada uno. */
function doblar(r, base, avance) {
  const h = (r.w || base) / 2; let P = [], cerrada = !!r.c, b = r.b;
  for (let i = 0; i < r.p.length; i += 2) P.push([r.p[i], r.p[i+1]]);
  if (avance < 1) {
    if (cerrada) { P.push(P[0]); cerrada = false; }
    const l = P.slice(1).map((q, i) => Math.hypot(q[0]-P[i][0], q[1]-P[i][1])); let falta = l.reduce((s, x) => s + x, 0) * avance; const Q = [P[0]];
    for (let i = 0; i < l.length; i++) { if (falta >= l[i]) { Q.push(P[i+1]); falta -= l[i]; } else { if (falta > .04) Q.push([P[i][0] + (P[i+1][0]-P[i][0])*falta/l[i], P[i][1] + (P[i+1][1]-P[i][1])*falta/l[i]]); break; } }
    P = Q; b = null; if (P.length < 2) return [];
  }
  const n = P.length, ns = cerrada ? n : n - 1, D = [], I = [], R = [];
  for (let i = 0; i < ns; i++) D.push(dirDe(P[i], P[(i+1) % n]));
  const borde = (i, s) => [[P[i][0] - D[i][1]*h*s, P[i][1] + D[i][0]*h*s], D[i]];
  const anfitriona = t => t[0] ? [[0, t[1] + t[2]*base/2*Math.sqrt(1.25)], [2, 1]] : [[t[1] + t[2]*base/2, 0], [0, 1]];
  for (let i = 0; i < n; i++) for (const [s, o] of [[1, I], [-1, R]]) {
    if (cerrada || (i > 0 && i < n-1)) { const a = borde((i-1+ns) % ns, s), c = borde(i % ns, s); o.push(cruce(a[0], a[1], c[0], c[1]) || c[0]); }
    else { const k = i ? ns-1 : 0, t = i ? b : r.a, q = [P[i][0] - D[k][1]*h*s, P[i][1] + D[k][0]*h*s];
      if (t && t[0] === 2) { const f = i ? -1 : 1, e = s*f > 0 ? 1 : 3, v = dirDe([0, 0], [t[e], t[e+1]]), x = D[k][0]*f, y = D[k][1]*f, m = h / Math.abs(x*v[1] - y*v[0]); o.push([P[i][0] + (x+v[0])*m, P[i][1] + (y+v[1])*m]); }
      else {
        let e = t ? cruce(q, D[k], ...anfitriona(t)) || q : q;
        if (t && t[3]) { const z = cruce(q, D[k], [t[3] + base/2*Math.SQRT2, 0], [1, -1]), av = m => ((m[0]-q[0])*D[k][0] + (m[1]-q[1])*D[k][1]) * (i ? 1 : -1); if (av(z) > av(e)) e = z; }   // la pata de la R: barra o quiebre, lo que toque de verdad
        o.push(e);
      } }
  }
  const out = [], orden = r.z ? r.z.filter(i => i < ns) : [...Array(ns).keys()];
  for (const i of orden) {
    const j = (i+1) % n, d = D[i];
    out.push({ a: P[i], b: P[j], d, i0: I[i], i1: I[j], r0: R[i], r1: R[j], corteA: !cerrada && i === 0 && !r.a, corteB: !cerrada && i === ns-1 && !b });
  }
  return out;
}

// ---------------------------------------------------------------- el rayo base
// Un solo rayo para todo el alfabeto. Su tronco sigue el eje en zigzag del rayo SGX, quebrado por punto medio en dos ejes, como en La Garra del Highbot.
// La letra es la semilla: decide por dónde entra, cuánto se dobla, cuántas ramas echa, cuál hilo es azul y cuál amarillo, y de qué puntas salta.
// Un hilo: p puntos [x,y,z] · w ancho · i brillo · c 0 amarillo, 1 azul blancuzco · s0/s1 en qué momento de la descarga pasa · n 0 tronco, 1 rama, 2 ramita, 3 abrazo, 4 salto, 5 punta
const azar = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const norma = (x, y, z = 0) => { const l = Math.hypot(x, y, z) || 1; return [x/l, y/l, z/l]; };

/** De A a B, quebrado: desplazamiento de punto medio en los dos ejes perpendiculares, proporcional al largo. */
function quiebra(A, B, nivel, amp, r, arco) {
  const n = 1 << nivel, u = new Float64Array(n+1), v = new Float64Array(n+1), D = [B[0]-A[0], B[1]-A[1], B[2]-A[2]], L = Math.hypot(...D) || 1e-6, d = [D[0]/L, D[1]/L, D[2]/L];
  for (let paso = n, a = amp; paso > 1; paso >>= 1, a *= .56) { const h = paso >> 1; for (let i = h; i < n; i += paso) { u[i] = (u[i-h] + u[i+h]) / 2 + (r()*2 - 1) * a; v[i] = (v[i-h] + v[i+h]) / 2 + (r()*2 - 1) * a; } }
  const p = norma(-d[1], d[0]), q = [d[1]*p[2] - d[2]*p[1], d[2]*p[0] - d[0]*p[2], d[0]*p[1] - d[1]*p[0]], P = [];
  for (let i = 0; i <= n; i++) { const t = i/n, s = Math.sin(Math.PI*t), a = arco || [0, 0, 0]; P.push([0, 1, 2].map(k => A[k] + D[k]*t + (p[k]*u[i] + q[k]*v[i]*.8)*L + a[k]*s)); }
  return P;
}

/** Las puntas de la letra: extremos sueltos y esquinas, con la dirección hacia afuera. */
function puntas(c) {
  const E = [];
  for (const t of SK[c][1]) {
    const P = []; for (let i = 0; i < t.p.length; i += 2) P.push([t.p[i], t.p[i+1]]); const n = P.length;
    P.forEach((p, i) => {
      const orilla = !t.c && (i === 0 || i === n-1);
      if (orilla) { if (i === 0 ? t.a : t.b) return; const q = P[i ? n-2 : 1]; E.push({ p, d: norma(p[0]-q[0], p[1]-q[1]), suelta: 1 }); }
      else { const a = P[(i-1+n) % n], b = P[(i+1) % n], e = norma(p[0]-a[0], p[1]-a[1]), f = norma(p[0]-b[0], p[1]-b[1]); E.push({ p, d: norma(e[0]+f[0], e[1]+f[1]), suelta: 0 }); }
    });
  }
  return E;
}

const EJE = [[.813, .03], [.216, .618], [.783, .382], [.187, .97]];
const raiz = c => { const b = c.normalize('NFD')[0]; return SK[b] ? b : c; };   // la Á lleva el rayo de la A, la Ñ el de la N
function rayoDe(c, semilla = 0) {
  c = raiz(c);
  const r = azar(Math.imul(c.codePointAt(0) + 274, 0x9E3779B1) + Math.imul(semilla | 0, 0x85EBCA6B) | 0), W = SK[c][0], cx = W/2, cy = 3, H = [];
  const de = (a, b) => a + (b-a)*r(), signo = () => r() < .5 ? -1 : 1, pon = (p, o) => { H.push({ p, ...o, g: G }); return p; }; let G = 0;
  const ramas = (P, n, o) => {
    for (let k = 0; k < n; k++) {
      const f = o.de + (o.a - o.de) * (k + r()) / n, j = Math.round(f * (P.length-1)), A = P[j], a = P[Math.max(0, j-3)], b = P[Math.min(P.length-1, j+3)], d = norma(b[0]-a[0], b[1]-a[1]);
      let g = signo() * de(.45, 1.1), x = d[0]*Math.cos(g) - d[1]*Math.sin(g), y = d[0]*Math.sin(g) + d[1]*Math.cos(g);
      if (x*(A[0]-cx) + y*(A[1]-cy)*.6 < 0 && r() < .72) { g = -g; x = d[0]*Math.cos(g) - d[1]*Math.sin(g); y = d[0]*Math.sin(g) + d[1]*Math.cos(g); }
      const L = de(...o.largo) * (1 - .35*f), Q = quiebra(A, [A[0]+x*L, A[1]+y*L, A[2]+de(-.35, .35)*L], L > 1.5 ? 4 : 3, de(.11, .18), r), s = o.s0 + (o.s1-o.s0)*f;
      pon(Q, { w: o.w, i: o.i, c: o.c, s0: s, s1: s + .05*L, n: o.n });
      if (o.n < 2 && L > 1.2) ramas(Q, r() < .55 ? 1 : 2, { ...o, de: .25, a: .8, largo: [L*.28, L*.55], w: o.w*.62, i: o.i*.72, s0: s, s1: s + .05*L, n: 2 });
    }
  };
  // 1 · el tronco, detrás de la letra
  const azul = r() < .62 ? 1 : 0, an = de(5.4, 7.6), al = de(9.8, 11.2), do_ = de(.15, 1), cae = de(-.7, .9), z = de(-2.7, -2), m = r() < .25 ? -1 : 1;
  const K = EJE.map(([x, y], k) => [cx + m*((x-.5)*an + cae*(.5-y)*2) + de(-.4, .4), cy + (.5 - (k === 1 ? .5 + .118*do_ : k === 2 ? .5 - .118*do_ : y))*al + de(-.3, .3), z + de(-.4, .4)]);
  let T = []; for (let k = 0; k < 3; k++) { const Q = quiebra(K[k], K[k+1], k === 1 ? 4 : 5, de(.08, .13), r); T = T.concat(k ? Q.slice(1) : Q); }
  pon(T, { w: 1, i: 1, c: azul, s0: 0, s1: .7, n: 0 });
  ramas(T, 5 + (r()*3 | 0), { de: .06, a: .94, largo: [1.5, 4.1], w: .58, i: .66, c: azul, s0: 0, s1: .7, n: 1 });
  G = 1;
  // 2 · el abrazo: de un codo al otro del tronco, pasando por delante
  { const [A, B] = r() < .5 ? [K[1], K[2]] : [K[2], K[1]], zm = (A[2]+B[2])/2, Q = quiebra(A, B, 5, de(.09, .14), r, [0, signo()*de(.2, 1.9), 1.05 - zm]);
    pon(Q, { w: .72, i: .95, c: 1-azul, s0: .3, s1: .62, n: 3 }); ramas(Q, 2 + (r()*2 | 0), { de: .12, a: .88, largo: [.8, 1.9], w: .42, i: .6, c: 1-azul, s0: .3, s1: .62, n: 1 }); }
  // 3 · los saltos entre puntas y las descargas que se escapan por los extremos
  const E = puntas(c); for (let i = E.length-1; i > 0; i--) { const j = r()*(i+1) | 0; [E[i], E[j]] = [E[j], E[i]]; } E.sort((a, b) => b.suelta - a.suelta);
  const fuera = (e, k, zz) => [e.p[0]+e.d[0]*k, e.p[1]+e.d[1]*k, zz];
  G = 2; if (E.length > 1) { const A = E[0], B = E.slice(1).sort((a, b) => Math.abs(Math.hypot(a.p[0]-A.p[0], a.p[1]-A.p[1]) - 3.6) - Math.abs(Math.hypot(b.p[0]-A.p[0], b.p[1]-A.p[1]) - 3.6))[0], l = Math.hypot(A.p[0]-B.p[0], A.p[1]-B.p[1]), g = signo()*de(.25, .5)*l, d = norma(-(B.p[1]-A.p[1]), B.p[0]-A.p[0]);
    const Q = quiebra(fuera(A, .35, .2), fuera(B, .35, .2), 4, de(.1, .16), r, [d[0]*g, d[1]*g, de(.5, 1.1)]); pon(Q, { w: .5, i: .8, c: azul, s0: .55, s1: .85, n: 4 }); ramas(Q, 2, { de: .2, a: .85, largo: [.6, 1.3], w: .32, i: .5, c: azul, s0: .55, s1: .85, n: 1 }); }
  E.slice(0, 3).forEach((e, k) => { G = 3 + k; const n = k ? 2 : 3; for (let j = 0; j < n; j++) { const g = (j - (n-1)/2) * de(.45, .8) + de(-.25, .25), x = e.d[0]*Math.cos(g) - e.d[1]*Math.sin(g), y = e.d[0]*Math.sin(g) + e.d[1]*Math.cos(g), L = de(.9, 2.1), A = fuera(e, .3, -.1), Q = quiebra(A, [A[0]+x*L, A[1]+y*L, de(-.6, .7)], 3, de(.14, .2), r);
    pon(Q, { w: .46, i: .8, c: k === 1 ? azul : 1-azul, s0: .6, s1: .8, n: 5 }); if (L > 1.3) ramas(Q, 1, { de: .3, a: .7, largo: [.4, .8], w: .28, i: .5, c: k === 1 ? azul : 1-azul, s0: .6, s1: .8, n: 2 }); } });
  return H;
}
// ---------------------------------------------------------------- luz del logo
// medida en el wordmark: la cara que mira hacia afuera va a color pleno, la que mira al centro baja, y todas se oscurecen del lomo al borde
function luz(n, cy, lado) {
  if (Math.abs(n[1]) > .6) { const v = n[1] * (cy - 3) / 3.2; if (v > .45) return [1, .99]; const r = .86 + .12*v; return [r, r - .085]; }
  const v = n[0] * lado; if (v > .93) return [1, 1]; const r = .835 - .025*n[0] + .1*v; return [r, r - .06];
}
const RAMPAS = [
  [[0,'#2b3442'],[.3,'#4a5668'],[.66,'#aab5c4'],[.8,'#cfd7e2'],[.9,'#eaeef4'],[1,'#ffffff']],            // blanco
  [[0,'#0a1424'],[.3,'#14243d'],[.66,'#20375a'],[.8,'#274266'],[1,'#32527b']],                            // azul
  [[0,'#4a2f00'],[.3,'#7a5200'],[.66,'#dea005'],[.8,'#efb507'],[1,'#fdcc0d']],                            // amarillo
  [[0,'#ad7703'],[.07,'#ba8204'],[.18,'#ce9204'],[.30,'#dd9f05'],[.42,'#e7a906'],[.53,'#f0b408'],[.65,'#f6be09'],[.77,'#fac40b'],[.88,'#fbc90c'],[1,'#fdcc0d']],  // pliegue largo del rayo
  [[0,'#b17b04'],[.09,'#c78c04'],[.17,'#d69905'],[.26,'#de9f05'],[.34,'#e5a606'],[.42,'#eaac06'],[.5,'#eeb107'],[.58,'#f2b608'],[.66,'#f5bb09'],[.74,'#f8c00a'],[.82,'#fac50b'],[.9,'#fbca0c'],[1,'#fdcc0d']],
];
const FILA = { blanco: 0, azul: 1, amarillo: 2 };

// ---------------------------------------------------------------- rayo oficial (SGX Bolt), con los lomos de la insignia
const u = (x, y) => [(x - 1023) / 1925, (1024.5 - y) / 1925];
const T = u(1665, 62), L = u(121, 1265), N2 = u(763, 1266), B = u(382, 1987), D_ = u(1925, 784), N1 = u(1284, 782), R1 = u(706, 1024), R2 = u(1342, 1024);
const RAYO = [T, L, N2, B, D_, N1], ALTO = .085, CANTO = .05;
const mallaRayo = (() => {
  const v = [], g = (p, o, ang, l) => { const a = ang * Math.PI / 180, s = 1925; return ((p[0]-o[0])*Math.cos(a) - (p[1]-o[1])*Math.sin(a)) * s / l; };
  const pon = (p, z, gr, fila, nx = 0, ny = 0) => v.push(p[0], p[1], z, gr, fila, nx, ny);
  for (let i = 0; i < 6; i++) { const a = RAYO[i], b = RAYO[(i+1) % 6], d = dirDe(a, b), n = [-d[1], d[0]]; for (const [p, z] of [[a,0],[b,0],[b,-CANTO],[a,0],[b,-CANTO],[a,-CANTO]]) pon(p, z, 0, -1, n[0], n[1]); }
  const cara = (ps, f, fila) => { for (let i = 1; i < ps.length - 1; i++) for (const p of [ps[0], ps[i], ps[i+1]]) pon(p, p === R1 || p === R2 ? ALTO : 0, f(p), fila); };
  cara([N1, R1, R2, D_], p => g(p, N1, 66, 270), 4); cara([N2, R2, R1, L], p => g(p, N2, 246, 270), 4);
  cara([T, R1, N1], p => g(p, N1, 244, 330), 3); cara([B, R2, N2], p => g(p, N2, 64, 330), 3);
  cara([T, L, R1], () => 1, 3); cara([D_, R2, B], () => 1, 3);
  return new Float32Array(v);
})();

// ---------------------------------------------------------------- el mismo dibujo, quieto
// En un canvas 2D común: sirve donde no hay WebGL y no depende de fonts de color, que Safari a veces deja invisibles.
// El canvas ya viene en unidades de la retícula, con la y hacia arriba.
const tono = (L, fila) => { const r = RAMPAS[fila]; for (let i = 1; i < r.length; i++) if (L <= r[i][0]) { const [a, x] = r[i-1], [b, y] = r[i], k = (L - a) / (b - a); return '#' + [1, 3, 5].map(j => Math.round(parseInt(x.substr(j, 2), 16) * (1 - k) + parseInt(y.substr(j, 2), 16) * k).toString(16).padStart(2, '0')).join(''); } return r.at(-1)[1]; };
const TINTAS = [['#ffb90c', '#ffd23a', '#fff9dc'], ['#5fa8ff', '#a4d0ff', '#f3f9ff']];   // halo, cuerpo y núcleo: amarillo y azul blancuzco
const escalera = (R, T) => { let antes = 0; return R.map((r, i) => { const t = T((r + (R[i+1] || 0)) / 2), a = 1 - (1 - t) / (1 - antes); antes = t; return [r, a]; }); };
const BRILLO = escalera([.62, .52, .435, .365, .305, .25, .20, .155, .115, .08, .05], d => .60 * Math.exp(-Math.pow(d / .165, 1.15))), FILO = escalera([.17, .135, .105, .075, .045], d => .34 * Math.exp(-d * d / .005625));
function letraQuieta(x, c, base, fila) {
  const [, R, ac] = SK[c], cara = (P, f) => { x.fillStyle = x.strokeStyle = f; x.beginPath(); P.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill(); x.stroke(); }; x.lineWidth = .014; x.lineJoin = 'round';
  for (const r of R) for (const s of doblar(r, base, 1)) for (const lado of [1, -1]) {
    const h = (r.w || base) / 2, n = [-s.d[1] * lado, s.d[0] * lado], p0 = lado > 0 ? s.i0 : s.r0, p1 = lado > 0 ? s.i1 : s.r1; let P = [s.a, s.b, p1, p0], [a, b] = luz(n, (s.a[1] + s.b[1] + p0[1] + p1[1]) / 4, 0);
    if ((p1[0]-p0[0]) * s.d[0] + (p1[1]-p0[1]) * s.d[1] < 0) P = [s.a, s.b, cruce(s.a, [p0[0]-s.a[0], p0[1]-s.a[1]], s.b, [p1[0]-s.b[0], p1[1]-s.b[1]]) || p0];
    if (fila === 2) { a = 1 - (1-a) * .52; b = 1 - (1-b) * .52; }
    let f = tono(a, fila); if (a !== b) { f = x.createLinearGradient(s.a[0], s.a[1], s.a[0] + n[0]*h, s.a[1] + n[1]*h); f.addColorStop(0, tono(a, fila)); f.addColorStop(1, tono(b, fila)); }
    cara(P, f);
  }
  if (ac) {   // el acento es el rayo oficial, con sus dobleces
    x.save(); x.translate(ac[0], ac[1]); x.scale(ac[2], ac[2]); x.lineWidth = .004; const g = (o, ang, l, fi) => { const q = ang * Math.PI / 180, G = x.createLinearGradient(o[0], o[1], o[0] + Math.cos(q) * l / 1925, o[1] - Math.sin(q) * l / 1925); RAMPAS[fi].forEach(([k, h]) => G.addColorStop(k, h)); return G; };
    cara(RAYO, '#f0b408'); cara([N1, R1, R2, D_], g(N1, 66, 270, 4)); cara([N2, R2, R1, L], g(N2, 246, 270, 4)); cara([T, R1, N1], g(N1, 244, 330, 3)); cara([B, R2, N2], g(N2, 64, 330, 3)); cara([T, L, R1], '#fdcc0d'); cara([D_, R2, B], '#fdcc0d'); x.restore();
  }
}
/** Un hilo partido en lo que pasa por delante o por detrás de la letra. */
function trozos(h, frente) {
  const N = h.p.length - 1, P = h.p.map((p, k) => [p[0], p[1], p[2], ...perfil(h, k / N)]), largo = t => t.reduce((s, q, i) => i ? s + Math.hypot(q[0] - t[i-1][0], q[1] - t[i-1][1]) : 0, 0), out = []; let act = null;
  for (let k = 1; k <= N; k++) { if ((P[k-1][2] + P[k][2]) / 2 > .12 === frente) { act ? act.push(P[k]) : out.push(act = [P[k-1], P[k]]); } else act = null; }
  return frente ? out.filter(t => largo(t) > .7 || largo(t) > .8 * largo(P)) : out;   // nada de pedacitos sueltos encima de la letra
}
function rayoQuieto(x, c, semilla, frente) {
  const T = []; for (const h of rayoDe(c, semilla)) for (const t of trozos(h, frente)) T.push([h, t]);
  const grande = h => h.n === 0 || h.n === 3, GR = [[grande, 1], [h => h.n === 1 || h.n > 3, .72], [h => h.n === 2, .42]];
  const linea = (si, dx = 0) => { const p = new Path2D(); let hay = false; for (const [h, t] of T) if (si(h)) { hay = true; t.forEach((q, i) => i ? p.lineTo(q[0] + dx, q[1]) : p.moveTo(q[0] + dx, q[1])); } return hay && p; };
  const cinta = (si, k, mn) => { const p = new Path2D(); for (const [h, t] of T) if (si(h)) { const n = t.length, O = t.map((q, i) => { const d = dirDe(t[Math.max(0, i-1)], t[Math.min(n-1, i+1)]), w = Math.max(mn, q[3] * k); return [-d[1] * w, d[0] * w]; }); t.forEach((q, i) => i ? p.lineTo(q[0] + O[i][0], q[1] + O[i][1]) : p.moveTo(q[0] + O[i][0], q[1] + O[i][1])); for (let i = n-1; i >= 0; i--) p.lineTo(t[i][0] - O[i][0], t[i][1] - O[i][1]); p.closePath(); } return p; };
  x.lineJoin = x.lineCap = 'round'; const L = [0, 1].map(co => GR.map(([si]) => linea(h => h.c === co && si(h)))), raya = (p, col, r, a) => { if (!p) return; x.strokeStyle = col; x.lineWidth = 2 * r; x.globalAlpha = a; x.stroke(p); };
  for (const [r, a] of BRILLO) for (const co of [0, 1]) GR.forEach(([, e], k) => { if (k < 2 || r < .21) raya(L[co][k], TINTAS[co][0], r * e, a); });
  const filo = linea(h => h.c === 1 && grande(h), .055); for (const [r, a] of FILO) raya(filo, TINTAS[0][0], r * .9, a);
  for (const [k, mn, j] of [[.060, .010, 1], [.030, 0, 2]]) for (const co of [0, 1]) { x.globalAlpha = 1; x.fillStyle = TINTAS[co][j]; x.fill(cinta(h => h.c === co && (j === 1 || h.n !== 2 && h.n !== 5), k, mn)); }
  x.globalAlpha = 1;
}
/** Escribe en un canvas 2D cualquiera. x, y: dónde va el cero de la retícula · s: píxeles por unidad. Devuelve la x de la letra que sigue. */
function escribir(ctx, texto, { x = 0, y = 0, s = 20, letra = 'blanco', peso } = {}) {
  for (const c of texto) { if (c === ' ') { x += ESPACIO * s; continue; } ctx.setTransform(s, 0, 0, -s, x, y); letraQuieta(ctx, c, peso === 'fina' ? FINA : ANCHO, FILA[letra] ?? 0); x += (SK[c][0] + PASO) * s; } ctx.setTransform(1, 0, 0, 1, 0, 0); return x;
}

// ---------------------------------------------------------------- shaders
const PROY = `
uniform vec2 uC,uR,uT;uniform float uS,uD;
vec4 proy(vec3 p){p.xy-=uC;float a=cos(uT.x),b=sin(uT.x),c=cos(uT.y),d=sin(uT.y);
 vec3 q=vec3(p.x*a+p.z*b,p.y,p.z*a-p.x*b);q=vec3(q.x,q.y*c-q.z*d,q.z*c+q.y*d);float w=1.-q.z/uD;return vec4(q.xy*uS*2./uR,-q.z/80.*w,w);}`;
const TINTA = 'const vec3 AM=vec3(1.,.735,.045),AZ=vec3(.40,.68,1.);';   // amarillo SGX y azul blancuzco, ya como luz
const VL = `#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec4 q;out vec4 v;out vec2 w;${PROY}
void main(){v=q;w=p.xy;gl_Position=proy(p);}`;
const FL = `#version 300 es
precision highp float;in vec4 v;in vec2 w;out vec4 o;
uniform vec2 uR,uT;uniform float uS,uFila,uBrillo,uClaro;uniform int uPase;uniform sampler2D uLut,uM,uG;
${TINTA}
void main(){
 if(uPase==0){o=vec4(1.,0.,0.,0.);return;}
 vec2 uv=gl_FragCoord.xy/uR,n=v.yz;float cara=v.w,L=v.x;
 if(cara<.5) L=.16+.16*dot(n,vec2(-.45,.89));
 else{ L+=dot(n,uT)*.55; float s=(w.x-w.y*.55)-uBrillo;L+=.16*exp(-s*s*.35)*(.4+.6*max(0.,dot(n,vec2(-.4,.9)))); }
 vec3 c=texture(uLut,vec2(clamp(L,.004,.996),(uFila+.5)/8.)).rgb;
 // la luz de los rayos, con su color: de cerca tiñe la cara, de lejos la baña, y por los cantos se cuela la de atrás
 vec4 m=texture(uM,uv+n*uS/uR*.06),g=texture(uG,uv+n*uS/uR*(cara<.5?.35:1.1));
 float cer=clamp(m.a*2.6,0.,1.),lej=clamp(g.a*3.4,0.,1.),bor=clamp((g.g+g.b)*(cara<.5?2.4:.9*(1.-v.x)*2.2),0.,1.);
 vec3 tc=(AM*m.g+AZ*m.b)/(m.g+m.b+1e-3),tl=(AM*g.g+AZ*g.b)/(g.g+g.b+1e-3);
 if(uClaro>.5){ c=mix(c,c*.55+tc*.62,cer*.75); c+=tl*(lej*.16+bor*.30); }
 else{ vec3 ti=(vec3(1.,.80,.20)*m.g+vec3(.30,.60,1.)*m.b)/(m.g+m.b+1e-3),ta=(vec3(1.,.86,.42)*g.g+vec3(.50,.74,1.)*g.b)/(g.g+g.b+1e-3); c=mix(c,c*ti,cer*.92)+ti*cer*cer*.14; c=mix(c,c*ta,lej*.72); c+=tl*bor*(cara<.5?1.05:.34); }
 c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;o=vec4(clamp(c,0.,1.),1.);}`;
const VR = `#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec4 q;layout(location=2)in vec4 c;layout(location=3)in vec4 e;
out vec2 l;out vec4 v;flat out vec4 k;${PROY}
void main(){l=p.xy;v=q;k=vec4(e.x,e.y,e.z,e.w);gl_Position=proy(vec3(c.xy+p.xy*c.w,c.z+p.z*c.w));}`;
const FR = `#version 300 es
precision highp float;in vec2 l;in vec4 v;flat in vec4 k;out vec4 o;uniform vec2 uR,uT;uniform float uS,uClaro;uniform int uPase;uniform sampler2D uLut,uM,uG;
void main(){
 if(uPase==0){o=vec4(1.,0.,0.,0.);return;} vec3 c;
 if(v.y<0.)c=mix(vec3(.42,.26,.0),vec3(.80,.54,.03),.5+.5*dot(v.zw,vec2(-.45,.89))); else c=texture(uLut,vec2(clamp(v.x,.004,.996),(v.y+.5)/8.)).rgb;
 o=vec4(clamp(c,0.,1.),1.);}`;
// ---- los hilos del rayo: cada tramo es una instancia que conoce el punto de antes y el de después, así las uniones no se doblan
// punto: x y z ancho · brillo, momento de la descarga, código (hilo + grupo*128 + tipo*4096 + color*32768), letra
// uE: el estado de cada letra (x y z calor · avance de la descarga, fase, cuánto se ve, semilla)
const VT = `#version 300 es
precision highp float;precision highp int;
layout(location=0)in vec4 a0;layout(location=1)in vec4 a1;layout(location=2)in vec4 b0;layout(location=3)in vec4 b1;layout(location=4)in vec4 c0;layout(location=5)in vec4 c1;layout(location=6)in vec4 d0;layout(location=7)in vec4 d1;
uniform highp sampler2D uE;uniform float uQ,uVivo,uMin,uAn;out vec3 vU;out float vI;flat out vec2 vC;${PROY}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+17.7));}
vec2 nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y)-.5;}
// el chisporroteo: el dibujo de la letra se queda, pero tiembla y cambia de camino 14 veces por segundo
vec4 pt(vec4 p,vec4 e,float k){vec2 j=nz(p.xy*.8+k*vec2(7.31,3.17))*.42+nz(p.xy*2.9+k*vec2(1.73,9.19))*.17;return proy(vec3(p.xy+e.xy+j*uVivo,p.z+e.z));}
vec2 dir(vec2 a,vec2 b){vec2 d=b-a;return d/max(length(d),1e-4);}
void main(){
 gl_Position=vec4(2.,2.,2.,1.);vU=vec3(0.);vI=0.;vC=vec2(0.);
 if(b1.z<0.||b1.z!=c1.z||b1.w!=c1.w)return;
 vec4 e=texelFetch(uE,ivec2(0,int(b1.w)),0),f=texelFetch(uE,ivec2(1,int(b1.w)),0);if(f.z<=0.)return;
 float cd=b1.z,co=floor(cd/32768.);cd-=co*32768.;float ti=floor(cd/4096.);cd-=ti*4096.;float gr=floor(cd/128.);
 float cua=floor(uQ*14.+f.y*7.),k=mod(cua,61.)+f.y*3.;
 vec4 B=pt(b0,e,k),C=pt(c0,e,k),A=a1.z==b1.z&&a1.w==b1.w?pt(a0,e,k):B,D=d1.z==c1.z&&d1.w==c1.w?pt(d0,e,k):C;
 vec2 m=uR*.5,sa=A.xy/A.w*m,sb=B.xy/B.w*m,sc=C.xy/C.w*m,sd=D.xy/D.w*m,t=dir(sb,sc);
 bool fin=gl_VertexID>1;float lado=float(gl_VertexID&1)*2.-1.;
 vec2 g=normalize(t+(fin?dir(sc,sd):dir(sa,sb))+t*1e-3),n=vec2(-g.y,g.x);float mi=1./max(.6,dot(g,t));
 vec4 P=fin?C:B,w=fin?c0:b0,q=fin?c1:b1;
 // cada grupo de hilos vive a su ritmo: pega de golpe, tiembla y se va apagando
 float hh=h1(vec2(gr*3.7+1.,f.y*11.3+2.)),vel=ti<.5?.55:.42+.5*hh,fa=fract(uQ*vel+hh*5.),nu=floor(uQ*vel+hh*5.);
 float pul=ti<.5?.74+.26*exp(-fa*3.):.34+.66*exp(-max(0.,fa-.24)*3.)*step(.20,h1(vec2(nu,gr+f.y)));
 float par=.70+.30*h1(vec2(cua,gr*5.1+f.y));
 float br=mix(.92,pul*par,uVivo)*(1.+e.w*1.3);
 float va=f.x-q.y;br*=smoothstep(0.,.03,va)*(1.+2.2*exp(-max(0.,va)*16.)*step(f.x,5.));
 float px=w.w*uAn*uS/P.w,gu=max(px,uMin);
 P.xy+=n*mi*gu*lado/m*P.w;gl_Position=P;vU=vec3(lado,lado*n.x,w.z);vI=q.x*br*f.z*min(1.,.14+.86*px/uMin);vC=vec2(co,ti);}`;
const FT = `#version 300 es
precision highp float;in vec3 vU;in float vI;flat in vec2 vC;out vec4 o;uniform float uClaro,uFila;uniform vec2 uR;uniform int uPase;uniform sampler2D uM;
${TINTA}
void main(){float d=vU.x*vU.x,co=vC.x;if(vI<=.004)discard;
 if(uPase==0){float e=min(1.,vI*exp(-d*2.2)*.95);o=vec4(0.,e*(co>.5?.42:1.),e*(co>.5?1.:.12),e*smoothstep(-.25,.35,vU.z));return;}
 float nu=exp(-d*13.),ha=exp(-d*3.2)*(1.-d*.96),l=clamp(vU.y*.9+.5,0.,1.);
 // la separación de color de los rayos SGX: azul por la izquierda, amarillo por la derecha
 vec3 h=co>.5?mix(AZ,mix(AZ,AM,.75),smoothstep(.45,.95,l)):mix(mix(AM,AZ,.35),AM,smoothstep(.05,.45,l)),b=co>.5?vec3(.96,.985,1.):vec3(1.,.975,.84);
 float I=min(vI,2.2);o=vec4(0.);
 float so=uClaro>.5&&uFila>.5?smoothstep(.35,.75,texture(uM,gl_FragCoord.xy/uR).r):0.;
 if(uClaro>.5&&so<.99){vec3 t=co>.5?vec3(.13,.33,.66):vec3(.93,.60,.0),s=co>.5?vec3(.42,.68,1.):vec3(1.,.80,.12);float a=clamp((nu+ha*.55)*I*1.1,0.,1.);o=vec4(mix(s,t,clamp(nu*1.3,0.,1.))*a,a)*(1.-so);}
 float a=clamp(nu*I*1.5+ha*I*.62,0.,1.);vec4 lu=vec4(h*ha*I*.85+b*nu*I*1.35,a);o=uClaro>.5?o+lu*so:lu;}`;
const VQ = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FB = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D t;uniform vec2 px,d;
void main(){vec2 uv=gl_FragCoord.xy*px;vec4 c=texture(t,uv)*.227027;vec2 a=d*1.384615,b=d*3.230769;
c+=(texture(t,uv+a)+texture(t,uv-a))*.3162162+(texture(t,uv+b)+texture(t,uv-b))*.0702703;o=c;}`;
const FC = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D t;uniform vec2 px;void main(){o=texture(t,gl_FragCoord.xy*px);}`;
const FF = `#version 300 es
precision highp float;out vec4 o;uniform vec2 uR,uPat,uT;uniform float uFondo,uClaro,uFrente,uS;uniform sampler2D uP,uM,uG;
${TINTA}
void main(){vec2 uv=gl_FragCoord.xy/uR,dx=vec2(.055*uS/uR.x,0.);
 vec4 mi=texture(uM,uv+dx),md=texture(uM,uv-dx),g=texture(uG,uv);float cu=texture(uM,uv).r;
 vec3 cer=AM*md.g+AZ*mi.b,lej=AM*g.g+AZ*g.b;
 if(uFrente>.5){ // el resplandor que se ve en cámara: uno pegado al hilo y otro ancho
  if(uClaro>.5){o=vec4(0.);return;}
  vec3 c=cer*.95*(1.-.80*cu)+lej*1.05*(1.-.72*cu);o=vec4(c,uFondo>.5?0.:min(1.,max(c.r,max(c.g,c.b))*.95));return;}
 if(uFondo>.5){float r=texture(uP,(gl_FragCoord.xy-uR*.5+uT*60.)/uPat).r;
  vec3 b=uClaro>.5?mix(vec3(1.),vec3(1.,.976,.886),r):mix(vec3(.102),vec3(.208,.184,.094),r);
  if(uClaro>.5){float k=clamp(max(g.g,g.b)*1.1,0.,.8),kc=clamp(max(mi.b,md.g)*.9,0.,.8);b=mix(b,b*mix(vec3(1.),lej/(max(g.g,g.b)+1e-3),.55),k);b=mix(b,b*mix(vec3(1.),cer/(max(mi.b,md.g)+1e-3),.6),kc);}
  else{b=mix(vec3(.102),b,.62);b+=lej*.26+lej*r*1.15;}
  o=vec4(b,1.);}
 else{if(uClaro>.5){vec3 c=lej*.4;float a=clamp(max(g.g,g.b)*.5,0.,.6);o=vec4(mix(vec3(1.),lej/(max(g.g,g.b)+1e-3),.6)*a,a);}else o=vec4(lej*.16,max(lej.r,max(lej.g,lej.b))*.16);}}`;

const SIN_RAYO = new Set('.,:;\'"-–—_·•…°*~^+=<>()[]/\\|');
const calma = matchMedia('(prefers-reduced-motion:reduce)');
const suave = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const MAXR = 260;
const HILOS = new Map();
/** Grosor y brillo de un hilo en el punto f (0 a 1): el tronco nace y muere en nada, las ramas se afinan. */
const perfil = (h, f) => [h.w * (h.n === 0 ? Math.min(1, .12 + f * 9, .10 + (1 - f) * 5) * (1 - .25 * f) : h.n > 2 && h.n < 5 ? .55 + .45 * Math.sin(Math.PI * f) : 1 - .86 * f), h.i * (h.n === 0 ? Math.min(1, .25 + f * 8, .2 + (1 - f) * 6) : h.n !== 3 && h.n !== 4 ? 1 - .45 * f : 1)];
/** Los hilos de un signo, ya empacados: 8 números por punto. */
function empaca(H, letra, fino) {
  if (fino) H = H.filter(h => h.n !== 2 && h.n !== 4 && !(h.g === 2)).map(h => h.g === 1 ? { ...h, i: h.i * .62 } : h);
  let n = 0; for (const h of H) n += h.p.length; const D = new Float32Array(n * 8); let o = 0;
  H.forEach((h, id) => { const N = h.p.length - 1, co = id + h.g * 128 + h.n * 4096 + h.c * 32768;
    h.p.forEach((p, k) => { const f = k / N, [gr, br] = perfil(h, f); D.set([p[0], p[1], p[2], gr, br, h.s0 + (h.s1 - h.s0) * f, co, letra], o); o += 8; }); });
  return D;
}
function hilosDe(c, semilla, fino) { const k = c + semilla + fino; let d = HILOS.get(k); if (!d) { if (HILOS.size > 400) HILOS.clear(); HILOS.set(k, d = empaca(rayoDe(c, semilla), 0, fino)); } return d; }

class SgxVolt extends HTMLElement {
  static observedAttributes = ['mode', 'letra', 'peso', 'fondo', 'semilla', 'quieto'];
  constructor() {
    super();
    const s = this.attachShadow({ mode: 'open' });
    s.innerHTML = '<style>:host{display:block;position:relative;min-height:120px;touch-action:pan-y;-webkit-user-select:none;user-select:none}canvas{position:absolute;inset:0;width:100%;height:100%;display:block}</style><canvas aria-hidden="true"></canvas>';
    this.cv = s.querySelector('canvas'); this.letras = []; this.golpes = []; this.cielo = []; this.tapada = {}; this.inc = [0, 0]; this.meta = [0, 0]; this.t = 0; this.prox = 1.2; this.patada = 0; this.visto = true;
    this.cuadro = this.cuadro.bind(this);
  }
  connectedCallback() { document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', () => this.isConnected && this.empezar(), { once: true }) : this.empezar(); }
  empezar() {
    if (this._t == null) this._t = this.textContent.trim();
    this.setAttribute('role', 'img');
    this.anunciar ||= (this.addEventListener('click', e => { const r = this.getBoundingClientRect(), i = this.cerca([(e.clientX - r.x) / r.width * 2 - 1, 1 - (e.clientY - r.y) / r.height * 2]); if (i >= 0) this.dispatchEvent(new CustomEvent('letra', { detail: i })); }), true);
    if (this.hasAttribute('quieto') || !this.gl && !this.iniciar()) { this.fijo = true; this.ro?.disconnect(); this.ro = new ResizeObserver(() => this.plano()); this.ro.observe(this); return this.plano(); }
    this.fijo = false;
    this.ro = new ResizeObserver(() => this.medir()); this.ro.observe(this);
    this.io = new IntersectionObserver(e => { this.visto = e.at(-1).isIntersecting; }); this.io.observe(this);
    if (!this.oye) {
      this.oye = true;
      const pos = e => { const r = this.getBoundingClientRect(); return [(e.clientX - r.x) / r.width * 2 - 1, 1 - (e.clientY - r.y) / r.height * 2]; };
      this.addEventListener('pointermove', e => { const p = pos(e); this.meta = [p[0] * .30, -p[1] * .22]; this.toque = this.t; });
      this.addEventListener('pointerdown', e => { const i = this.cerca(pos(e)); if (i >= 0) this.strike(i); });
      this.vigila();
    }
    this.medir(); this.golpes = []; this.componer(true); cancelAnimationFrame(this.raf); this.antes = 0; this.raf = requestAnimationFrame(this.cuadro);
  }
  disconnectedCallback() { cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.io?.disconnect(); setTimeout(() => { if (!this.isConnected) this.apaga(); }, 600); }
  vigila() { const c = this.cv; c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (c === this.cv) this.gl = null; }); c.addEventListener('webglcontextrestored', () => { if (c === this.cv && this.iniciar()) this.medir(); }); }
  /** Suelta la tarjeta gráfica al salir de la página: el navegador solo deja unos pocos contextos y los mundos 3D los necesitan. Si vuelve, arranca de nuevo. */
  apaga() { const g = this.gl; if (!g) return; this.gl = this.fb = this.ms = null; this.ancho = this.z = 0; const c = this.cv.cloneNode(); if (this.cv.parentNode) this.cv.replaceWith(c); this.cv = c; if (this.oye) this.vigila(); g.getExtension('WEBGL_lose_context')?.loseContext(); }
  attributeChangedCallback(k) { if (this.fijo) this.plano(); else if (this.gl) { this.sucio = true; this.componer(); if (k === 'semilla') this.descarga(); } }
  get text() { return this._t; }
  set text(v) { this._t = v; if (this.fijo) this.plano(); else if (this.gl) this.componer(); }
  get energia() { const v = parseFloat(this.getAttribute('energy')); return isNaN(v) ? .5 : Math.min(1, Math.max(0, v)); }
  get claro() { return this.getAttribute('mode') === 'claro'; }
  get semilla() { return parseInt(this.getAttribute('semilla')) || 0; }
  set semilla(v) { this.setAttribute('semilla', v | 0); }
  /** Una semilla por letra, en orden. null vuelve a la de todas. */
  set semillas(v) { this._s = v; if (this.fijo) this.plano(); else { this.nuevo = true; this.descarga(); } }
  get semillas() { return this._s || null; }
  semillaDe(i) { return this._s?.[i] ?? this.semilla; }
  /** Enseña o esconde una capa del dibujo quieto: 'atras', 'letra' o 'frente'. */
  ver(capa, si = true) { this.tapada[capa] = !si; this.hojas?.forEach(h => { h.style.visibility = this.tapada[h.className] ? 'hidden' : ''; }); }

  // ---- texto -> letras colocadas
  signos() {
    const eq = { '“': '"', '”': '"', '„': '"', '‘': "'", '’': "'", '´': "'", '`': "'", '−': '-' };
    return [...this._t.toUpperCase()].map(c => c === '\n' ? c : /\s/.test(c) ? ' ' : SK[c] ? c : eq[c] || (SK[c.normalize('NFD')[0]] ? c.normalize('NFD')[0] : '')).join('');
  }
  anchoDe(s) { let x = 0; for (const c of s) x += c === ' ' ? ESPACIO : SK[c][0] + PASO; return Math.max(0, x - PASO); }
  partir(max) {
    const out = [];
    for (const p of this.signos().split('\n')) { let l = ''; for (const w of p.split(/ +/)) { const t = l ? l + ' ' + w : w; if (l && this.anchoDe(t) > max) { out.push(l); l = w; } else l = t; } out.push(l); }
    return out;
  }
  /** El tamaño más grande que cabe, y dónde va cada letra. */
  acomodar(W, H) {
    const MX = 6.2, INTER = 9.8, ALTOB = 11.2, puestas = []; let s = Math.min(H / ALTOB, 90), lin;
    for (; s > 3; s *= .97) { lin = this.partir(W / s - MX); if (((lin.length - 1) * INTER + ALTOB) * s <= H && lin.every(l => (this.anchoDe(l) + MX) * s <= W)) break; }
    lin.forEach((l, k) => { const an = this.anchoDe(l), y = ((lin.length - 1) / 2 - k) * INTER; let x = -an / 2; for (const c of l) { if (c === ' ') { x += ESPACIO; continue; } const w = SK[c][0]; puestas.push({ c, x, y, w, an, linea: k }); x += w + PASO; } });
    return { s, lin, puestas };
  }
  componer(entrada) {
    this.setAttribute('aria-label', this._t || '');
    if (!this.ancho) return;
    const { s, lin, puestas } = this.acomodar(this.ancho, this.alto); this.s = s; const viejas = this.letras, nuevas = [];
    puestas.forEach((p, i) => {
        const v = viejas[i], c = p.c, n = { ...p, calor: v?.calor || 0, golpe: v && !entrada ? v.golpe : -9, fase: Math.random(), nace: v && v.c === c && !entrada ? v.nace : this.t + (entrada ? i * .055 : 0), vx: v && !entrada ? v.vx : p.x, vy: v && !entrada ? v.vy : p.y };
        nuevas.push(n); if (n.nace >= this.t && !(v && v.c === c && !entrada)) { const calla = !!entrada || this.t - (this.tecla ?? -9) < .45; if (!calla) this.tecla = this.t; this.golpes.push({ i, t0: n.nace, cielo: !calla, k: calla ? .7 : 1 }); }
    });
    this.letras = nuevas; this.span = Math.max(8, ...lin.map(l => this.anchoDe(l))); this.sucio = this.nuevo = true; if (this.fb) this.lienzos();
    if (calma.matches || this.hasAttribute('frozen')) { for (const n of nuevas) n.nace = n.golpe = -9; this.golpes = []; }
  }
  cerca([px, py]) { let b = -1, d = 1e9; const x = px * this.ancho / 2 / this.s, y = py * this.alto / 2 / this.s; this.letras.forEach((l, i) => { const e = Math.hypot(l.x + l.w/2 - x, l.y - y); if (e < d) { d = e; b = i; } }); return b; }
  /** Cae un rayo: en la letra i, o en cadena por toda la palabra. */
  strike(i) {
    const n = this.letras.length; if (!n) return;
    if (i == null) { const f = n < 4 ? [n >> 1] : [n * .15 | 0, n >> 1, n * .85 | 0]; this.letras.forEach((l, k) => this.golpes.push({ i: k, t0: this.t + k * Math.min(.06, .7 / n), cielo: f.includes(k), k: 1 })); this.patada = 1; }
    else { this.golpes.push({ i, t0: this.t, cielo: true, k: 1.25, fuerte: true }); for (const [d, r] of [[1, .07], [2, .13]]) for (const j of [i-d, i+d]) if (this.letras[j]) this.golpes.push({ i: j, t0: this.t + r, k: .7 }); }
  }
  /** Todas las letras sueltan su rayo a la vez, sin nada del cielo. */
  descarga() { const n = this.letras.length; this.letras.forEach((l, k) => this.golpes.push({ i: k, t0: this.t + k * Math.min(.03, .4 / n), k: .7 })); }
  /** Un rayo que baja desde el borde de arriba hasta la letra, con otra semilla cada vez. */
  bajar(l) {
    const r = Math.random, arriba = this.alto / 2 / this.s + 1.5, y1 = l.vy + 3.1, largo = arriba - y1; if (largo < 2.2) return;
    const x1 = l.vx + l.w * (.3 + .5 * r()), A = [x1 + (r() * 2 - 1) * Math.min(5, largo * .45), arriba, -2.4 + r()], B = [x1, y1, -.5], T = quiebra(A, B, 6, .12, r), c = r() < .6 ? 1 : 0, H = [{ p: T, w: 1.25, i: 1.15, c, s0: 0, s1: .8, n: 0, g: 0 }], m = 4 + r() * 4 | 0;
    for (let k = 0; k < m; k++) { const j = 4 + r() * (T.length - 14) | 0, P = T[j], L = (.18 + .3 * r()) * largo * (1 - j / T.length * .5), g = (r() < .5 ? -1 : 1) * (.45 + .5 * r()), d = norma(T[j+4][0] - P[0], T[j+4][1] - P[1]), x = d[0] * Math.cos(g) - d[1] * Math.sin(g), y = d[0] * Math.sin(g) + d[1] * Math.cos(g), Q = quiebra(P, [P[0] + x * L, P[1] + y * L, P[2] + (r() - .5) * L * .5], 4, .14, r), s0 = .8 * j / T.length;
      H.push({ p: Q, w: .6, i: .6, c, s0, s1: s0 + .2, n: 1, g: 0 }); const q = Q[5 + r() * 6 | 0], M = L * .4; H.push({ p: quiebra(q, [q[0] + (x * .6 - y * .8 * Math.sign(g)) * M, q[1] + (y * .6 + x * .8 * Math.sign(g)) * M, q[2]], 3, .16, r), w: .36, i: .45, c, s0: s0 + .1, s1: s0 + .25, n: 2, g: 0 }); }
    this.cielo.push({ H, t0: this.t, fase: r() }); this.nuevo = true;
  }

  // ---- WebGL
  iniciar() {
    const gl = this.cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) return false; this.gl = gl;
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const U = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; U[a] = gl.getUniformLocation(p, a); } return { p, U }; };
    this.pL = prog(VL, FL); this.pR = prog(VR, FR); this.pT = prog(VT, FT); this.pB = prog(VQ, FB); this.pF = prog(VQ, FF); this.pC = prog(VQ, FC);
    this.ms = null; if (![this.pL, this.pR, this.pT, this.pF].every(p => gl.getProgramParameter(p.p, gl.LINK_STATUS))) { this.gl = null; return false; }
    const atr = (i, n, st, of, dv) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st*4, of*4); if (dv) gl.vertexAttribDivisor(i, 1); };
    this.vaoL = gl.createVertexArray(); gl.bindVertexArray(this.vaoL); this.bufL = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufL); atr(0, 3, 7, 0); atr(1, 4, 7, 3);
    this.vaoR = gl.createVertexArray(); gl.bindVertexArray(this.vaoR); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, mallaRayo, gl.STATIC_DRAW); atr(0, 3, 7, 0); atr(1, 4, 7, 3);
    this.insR = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.insR); this.datR = new Float32Array(MAXR * 8); gl.bufferData(gl.ARRAY_BUFFER, this.datR.byteLength, gl.DYNAMIC_DRAW); atr(2, 4, 8, 0, 1); atr(3, 4, 8, 4, 1);
    this.vaoT = gl.createVertexArray(); gl.bindVertexArray(this.vaoT); this.bufT = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufT); for (let i = 0; i < 8; i++) atr(i, 4, 8, i * 4, 1);
    this.vao0 = gl.createVertexArray(); gl.bindVertexArray(null);
    const tex = (w, h, d, f, wr) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (d) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr); return t; };
    this.tex = tex;
    const c = document.createElement('canvas'); c.width = 512; c.height = 8; const x = c.getContext('2d'); RAMPAS.forEach((r, i) => { const g = x.createLinearGradient(0, 0, 512, 0); r.forEach(([o, k]) => g.addColorStop(o, k)); x.fillStyle = g; x.fillRect(0, i, 512, 1); });
    this.lut = tex(0, 0, c, gl.LINEAR, gl.CLAMP_TO_EDGE); this.est = tex(2, 1, null, gl.NEAREST, gl.CLAMP_TO_EDGE);
    // patrón oficial de rayos: paso 180 x 225 para un rayo de 256 de alto
    const q = document.createElement('canvas'); q.width = 360; q.height = 450; const z = q.getContext('2d'); z.fillStyle = '#000'; z.fillRect(0, 0, 360, 450); z.fillStyle = '#fff';
    for (let i = -1; i < 3; i++) for (let j = -1; j < 3; j++) { z.beginPath(); for (const p of RAYO) z.lineTo((i * 180 + 90 + p[0] * 256) * 1, (j * 225 + 112 + p[1] * 256) * 1); z.fill(); }
    this.pat = tex(0, 0, q, gl.LINEAR, gl.REPEAT);
    this.fb = null; this.ancho = 0; this.z = 0; this.nuevo = true; return true;
  }
  medir() {
    const gl = this.gl; if (!gl) return; const w = this.clientWidth, h = this.clientHeight; if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, w * h > 700000 ? 1.75 : 2.5), cambio = w !== this.ancho || h !== this.alto || dpr !== this.dpr;
    if (!cambio && this.fb) return; this.z = 0; this.ancho = w; this.alto = h; this.dpr = dpr; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); this.escena();
    this.borra(); this.fe = 0; this.componer(); this.lienzos();
  }
  escena() {
    const gl = this.gl, W = this.cv.width, H = this.cv.height; if (this.ms) { gl.deleteRenderbuffer(this.ms.r); gl.deleteRenderbuffer(this.ms.d); gl.deleteFramebuffer(this.ms.f); gl.deleteFramebuffer(this.ms.g); gl.deleteTexture(this.ms.t); }
    const r = gl.createRenderbuffer(), d = gl.createRenderbuffer(), f = gl.createFramebuffer(), g = gl.createFramebuffer(), t = this.tex(W, H, null, gl.NEAREST, gl.CLAMP_TO_EDGE), M = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, M, gl.RGBA8, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, M, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    gl.bindFramebuffer(gl.FRAMEBUFFER, g); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.ms = { r, d, f, g, t };
  }
  /** Las sombras y la luz se calculan a ~11 px por unidad de letra, sin importar el tamaño: suaves y baratas. */
  lienzos() {
    const gl = this.gl, e = Math.max(1, Math.min(14, this.s * this.dpr / 11)); if (this.fb && Math.abs(e / this.fe - 1) < .12) return;
    this.borra(); const mk = (d, hondo) => { const W = Math.max(8, Math.round(this.cv.width / d)), H = Math.max(8, Math.round(this.cv.height / d)), t = this.tex(W, H, null, gl.LINEAR, gl.CLAMP_TO_EDGE), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let r = null; if (hondo) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); } return { t, f, r, W, H }; };
    this.fb = [mk(e, true), mk(e), mk(e * 4), mk(e * 4)]; this.fe = e;
  }
  borra() { const gl = this.gl; this.fb?.forEach(f => { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); if (f.r) gl.deleteRenderbuffer(f.r); }); this.fb = null; }
  geometria() {
    const base = this.getAttribute('peso') === 'fina' ? FINA : ANCHO, HR = .30, Z = -1.15, caras = [], cantos = [], bajo = []; let vivo = false; this.rayitos = [];
    const pon = (o, x, y, z, l, nx, ny, k) => o.push(x, y, z, l, nx, ny, k);
    for (const l of this.letras) {
      const e = (this.t - l.nace) / .42; if (e < 0) { vivo = true; continue; } const av = e >= 1 ? 1 : suave(e); if (e < 1) vivo = true;
      const X = l.vx, Y = l.vy - 3, sube = e < 1 ? (1 - suave(e)) * 1.6 : 0;
      for (const r of SK[l.c][1]) for (const s of doblar(r, base, av)) {
        for (const lado of [1, -1]) {
          const n = [-s.d[1] * lado, s.d[0] * lado]; let p0 = lado > 0 ? s.i0 : s.r0, p1 = lado > 0 ? s.i1 : s.r1;
          if ((p1[0]-p0[0]) * s.d[0] + (p1[1]-p0[1]) * s.d[1] < 0) { const q = cruce(s.a, [p0[0]-s.a[0], p0[1]-s.a[1]], s.b, [p1[0]-s.b[0], p1[1]-s.b[1]]); if (q) p0 = p1 = q; }
          const cy = (s.a[1]+s.b[1]+p0[1]+p1[1]) / 4, cx = (s.a[0]+s.b[0]+p0[0]+p1[0]) / 4, [lr, lb] = luz(n, cy, Math.max(-1, Math.min(1, (X + cx) / (l.an / 2 || 1))));
          const V = [[s.a, HR, lr], [s.b, HR, lr], [p1, 0, lb], [s.a, HR, lr], [p1, 0, lb], [p0, 0, lb]];
          for (const [p, z, b] of V) pon(caras, X + p[0], Y + p[1], z + sube, b, n[0], n[1], 1);
          // la misma cara un pelo más larga, debajo de todas: sella las uniones
          const ea = s.corteA ? 0 : .05, eb = s.corteB ? 0 : .05; const ade = (p, o, g) => ((p[0]-o[0])*s.d[0] + (p[1]-o[1])*s.d[1]) * g > 0; for (const [p, z, b] of V) { const e = p === s.a ? -ea : p === s.b ? eb : p === p0 && p !== p1 ? (ade(p0, s.a, 1) ? -ea : 0) : ade(p1, s.b, -1) ? eb : 0; pon(bajo, X + p[0] + s.d[0] * e, Y + p[1] + s.d[1] * e, z + sube, b, n[0], n[1], 1); }
          for (const [p, z] of [[p0,0],[p1,0],[p1,Z],[p0,0],[p1,Z],[p0,Z]]) pon(cantos, X + p[0], Y + p[1], z + sube, .5, n[0], n[1], 0);
        }
        for (const [ok, q, a, b, g] of [[s.corteA, s.a, s.i0, s.r0, -1], [s.corteB, s.b, s.i1, s.r1, 1]]) if (ok) for (const [p, z] of [[a,0],[q,HR],[b,0],[a,0],[b,0],[b,Z],[a,0],[b,Z],[a,Z]]) pon(cantos, X + p[0], Y + p[1], z + sube, .5, s.d[0]*g, s.d[1]*g, 0);
      }
      if (SK[l.c][2] && av > .7) { const [x, y, h] = SK[l.c][2]; this.rayitos.push([X + x, Y + y, h]); }
    }
    const d = new Float32Array(cantos.length + bajo.length + caras.length); d.set(cantos); d.set(bajo, cantos.length); d.set(caras, cantos.length + bajo.length);
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.bufL); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); this.nC = cantos.length / 7; this.nL = d.length / 7; this.sucio = vivo;
  }
  acentos() {
    const D = this.datR, R = this.rayitos || [], n = Math.min(MAXR, R.length); if (!n) return 0; R.slice(0, n).forEach(([x, y, h], i) => D.set([x, y, .1, h, 0, 0, 0, 0], i * 8));
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.insR); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 8); return n;
  }
  /** Junta los hilos de todas las letras. Solo cuando cambia el texto, la semilla o cae uno del cielo. */
  tejer() {
    const gl = this.gl, fino = this.s * this.dpr < 26, partes = []; let n = 0; const mete = (d, l) => { partes.push([d, l]); n += d.length / 8; };
    this.letras.forEach((l, i) => { if (!SIN_RAYO.has(l.c)) mete(hilosDe(l.c, this.semillaDe(i), fino), i); }); this.cielo.forEach((c, k) => mete(c.d ||= empaca(c.H, 0, false), this.letras.length + k));
    const D = new Float32Array((n + 3) * 8); D[6] = D[(n+1)*8 + 6] = D[(n+2)*8 + 6] = -1; let o = 8; for (const [d, l] of partes) { D.set(d, o); for (let k = o + 7; k < o + d.length; k += 8) D[k] = l; o += d.length; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bufT); gl.bufferData(gl.ARRAY_BUFFER, D, gl.DYNAMIC_DRAW); this.nT = n; this.nuevo = false;
  }
  /** Lo que cambia en cada cuadro va en una textura chiquita: dónde está cada letra y cómo va su descarga. */
  estado() {
    const gl = this.gl, N = this.letras.length, n = Math.max(1, N + this.cielo.length), D = new Float32Array(n * 8), t = this.t;
    this.letras.forEach((l, i) => { const e = (t - l.golpe) / .13; D.set([l.vx, l.vy - 3, 0, l.calor, e < 0 ? 0 : e < 1.2 ? e : 9, l.fase, t < l.nace ? 0 : 1, 0], i * 8); });
    this.cielo.forEach((c, k) => { const e = t - c.t0, v = e < .13 ? 1 : Math.exp(-(e - .13) * 7) * (e < .3 && (e * 30 | 0) % 3 === 1 ? .45 : 1); D.set([0, 0, 0, .9 * Math.exp(-e * 5), e < .11 ? e / .10 : 9, c.fase + 3, v, 0], (N + k) * 8); });
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.est); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, n, 0, gl.RGBA, gl.FLOAT, D);
  }
  cuadro(ms) {
    this.raf = requestAnimationFrame(this.cuadro); if (!this.gl || !this.fb || !this.visto || document.hidden) { this.antes = 0; return; }
    let dt = Math.min(.05, this.antes ? (ms - this.antes) / 1000 : .016); this.antes = ms;
    if (this.hasAttribute('frozen')) dt = 0; const quieto = calma.matches; this.t += dt; const t = this.t, E = this.energia;
    for (const l of this.letras) l.calor = Math.max(0, l.calor - dt * 1.9 * (.35 + l.calor));
    for (const g of this.golpes) if (!g.ya && t >= g.t0) { g.ya = true; const l = this.letras[g.i]; if (l && !quieto && dt) { l.golpe = t + (g.cielo ? .07 : 0); l.calor = Math.max(l.calor, g.k); if (g.cielo) this.bajar(l); } if (g.fuerte) this.patada = 1; }
    this.golpes = this.golpes.filter(g => !g.ya); const nc = this.cielo.length; this.cielo = this.cielo.filter(c => t < c.t0 + .7); if (nc !== this.cielo.length) this.nuevo = true;
    if (!quieto && E > 0 && this.letras.length && t > this.prox) { this.prox = t + (.7 + Math.random() * 2) / (.25 + E * 1.4); const i = Math.random() * this.letras.length | 0; this.golpes.push({ i, t0: t, cielo: Math.random() < E * .8, k: .9 }); for (const j of [i-1, i+1]) if (Math.random() < .5) this.golpes.push({ i: j, t0: t + .07, k: .6 }); }
    this.patada = Math.max(0, this.patada - dt * 4); const libre = this.toque == null || t - this.toque > 1.6;
    if (libre) this.meta = [Math.sin(t * .62) * .17, Math.sin(t * .47 + 1) * .09]; if (quieto) this.meta = [0, 0];
    for (const k of [0, 1]) this.inc[k] += (this.meta[k] - this.inc[k]) * Math.min(1, dt * 5);
    // al escribir, las letras se corren para hacer sitio
    const k = quieto || !this.z || !dt ? 1 : Math.min(1, dt * 13);
    for (const l of this.letras) { const dx = l.x - l.vx, dy = l.y - l.vy; if (Math.abs(dx) + Math.abs(dy) > .004) { l.vx += dx * k; l.vy += dy * k; this.sucio = true; } }
    this.z = this.z ? this.z + (this.s - this.z) * k : this.s;
    if (this.sucio) this.geometria(); if (this.nuevo) this.tejer(); this.estado(); this.pintar();
  }
  pintar() {
    const gl = this.gl, [A, B2, C, D] = this.fb, W = this.cv.width, H = this.cv.height, S = (this.z || this.s) * this.dpr, claro = this.claro ? 1 : 0, fondo = this.hasAttribute('fondo') ? 1 : 0;
    const inc = [this.inc[0] + Math.sin(this.t * 60) * this.patada * .012, this.inc[1] + this.patada * .02], dist = Math.max(this.span * 1.5, 42);
    const fila = FILA[this.getAttribute('letra')] ?? (claro ? 1 : 0), ciclo = 7.5, brillo = ((this.t % ciclo) / ciclo * 2.4 - 1.2) * (this.span / 2 + 9);
    const comun = (P, w, h, s, pase) => { gl.useProgram(P.p); const U = P.U; gl.uniform2f(U.uC, 0, 0); gl.uniform2f(U.uR, w, h); gl.uniform2f(U.uT, inc[0], inc[1]); gl.uniform1f(U.uS, s); gl.uniform1f(U.uD, dist); gl.uniform1i(U.uPase, pase); gl.uniform1f(U.uClaro, claro); gl.uniform1i(U.uLut, 0); gl.uniform1i(U.uM, 1); gl.uniform1i(U.uG, 2); };
    const letras = (w, h, s, pase) => { comun(this.pL, w, h, s, pase); gl.uniform1f(this.pL.U.uFila, fila); gl.uniform1f(this.pL.U.uBrillo, brillo); gl.bindVertexArray(this.vaoL); gl.drawArrays(gl.TRIANGLES, pase ? 0 : this.nC, pase ? this.nL : this.nL - this.nC); };
    const nA = this.acentos(), acentos = (w, h, s, pase) => { if (!nA) return; comun(this.pR, w, h, s, pase); gl.bindVertexArray(this.vaoR); gl.drawArraysInstanced(gl.TRIANGLES, 0, mallaRayo.length / 7, nA); };
    const vivo = calma.matches || this.hasAttribute('frozen') ? 0 : 1, hilos = (w, h, s, pase) => { if (!this.nT) return; comun(this.pT, w, h, s, pase); const U = this.pT.U; gl.uniform1i(U.uE, 4); gl.uniform1f(U.uQ, this.t); gl.uniform1f(U.uVivo, vivo); gl.uniform1f(U.uMin, pase ? .95 * Math.min(1.6, this.dpr) : 1); gl.uniform1f(U.uAn, .118); gl.uniform1f(U.uFila, fila); gl.bindVertexArray(this.vaoT); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nT); };
    // las letras se pintan en su orden de siempre y dejan su profundidad; los hilos se comparan con ella y así pasan por detrás y por delante
    const honda = f => { gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.ALWAYS); f(); gl.depthMask(false); gl.depthFunc(gl.LESS); };
    const T_ = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); T_(0, this.lut); T_(1, this.lut); T_(2, this.lut);
    // 1 máscara: letra, luz amarilla, luz azul, luz que está al frente
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.viewport(0, 0, A.W, A.H); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    const sm = S / this.fe; honda(() => { letras(A.W, A.H, sm, 0); acentos(A.W, A.H, sm, 0); }); hilos(A.W, A.H, sm, 0); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // 2 desenfoques: corto para el halo pegado al hilo, largo para la luz
    const des = (src, dst, dx, dy) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.W, dst.H); gl.useProgram(this.pB.p); T_(3, src.t); gl.uniform1i(this.pB.U.t, 3); gl.uniform2f(this.pB.U.px, 1 / dst.W, 1 / dst.H); gl.uniform2f(this.pB.U.d, dx, dy); gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    des(A, B2, 1 / A.W, 0); des(B2, A, 0, 1 / A.H);
    des(A, C, 1 / C.W, 0); des(C, D, 0, 1 / C.H); des(D, C, 1.6 / C.W, 0); des(C, D, 0, 1.6 / C.H);
    // 3 escena
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); T_(1, A.t); T_(2, D.t); T_(3, this.pat);
    const plano = fr => { gl.useProgram(this.pF.p); const U = this.pF.U; gl.uniform2f(U.uR, W, H); const k = Math.max(.34, Math.min(.62, this.ancho / 1500)) * this.dpr * 2; gl.uniform2f(U.uPat, 180 * k, 225 * k); gl.uniform2f(U.uT, inc[0], inc[1]); gl.uniform1f(U.uFondo, fondo); gl.uniform1f(U.uClaro, claro); gl.uniform1f(U.uFrente, fr); gl.uniform1f(U.uS, S); gl.uniform1i(U.uP, 3); gl.uniform1i(U.uM, 1); gl.uniform1i(U.uG, 2); gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    plano(0); honda(() => { letras(W, H, S, 1); acentos(W, H, S, 1); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); hilos(W, H, S, 1); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE); plano(1); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.ms.g); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(this.pC.p); T_(3, this.ms.t); gl.uniform1i(this.pC.U.t, 3); gl.uniform2f(this.pC.U.px, 1 / W, 1 / H); gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // ---- quieto: tres hojas, una sobre otra
  plano() {
    const W = this.ancho = this.clientWidth, H = this.alto = this.clientHeight; this.setAttribute('aria-label', this._t || ''); if (!W || !H) return;
    const { s, puestas } = this.acomodar(W, H), d = Math.min(3, window.devicePixelRatio || 1), claro = this.claro, fila = FILA[this.getAttribute('letra')] ?? (claro ? 1 : 0), base = this.getAttribute('peso') === 'fina' ? FINA : ANCHO; this.s = s; this.letras = puestas;
    if (!this.hojas) { this.cv.remove(); this.hojas = ['atras', 'letra', 'frente'].map(k => { const c = document.createElement('canvas'); c.className = k; c.setAttribute('aria-hidden', 'true'); this.shadowRoot.append(c); return c; }); }
    this.hojas.forEach((h, k) => {
      h.width = Math.round(W * d); h.height = Math.round(H * d); h.style.visibility = this.tapada[h.className] ? 'hidden' : ''; const x = h.getContext('2d');
      puestas.forEach((l, i) => { x.setTransform(s*d, 0, 0, -s*d, (W/2 + l.x*s) * d, (H/2 - (l.y - 3)*s) * d); if (k === 1) letraQuieta(x, l.c, base, fila); else if (!SIN_RAYO.has(l.c)) rayoQuieto(x, l.c, this.semillaDe(i), k === 2); });
    });
    const S = this.style; if (!this.hasAttribute('fondo')) { if (this.pintado) S.background = ''; this.pintado = false; return; } this.pintado = true;
    const q = document.createElement('canvas'), k = Math.max(.34, Math.min(.62, W / 1500)) * 2; q.width = 360; q.height = 450; const z = q.getContext('2d'); z.fillStyle = claro ? '#fff' : '#1a1a1a'; z.fillRect(0, 0, 360, 450); z.fillStyle = claro ? '#fff9e2' : '#2b2719';
    for (let i = -1; i < 3; i++) for (let j = -1; j < 3; j++) { z.beginPath(); for (const p of RAYO) z.lineTo(i*180 + 90 + p[0]*256, j*225 + 112 - p[1]*256); z.fill(); }
    S.background = `url(${q.toDataURL()}) center / ${360*k}px ${450*k}px`;
  }
}
/* ---- <sgx-titulo>: el titulo de una pagina, con su rayo. Pide sgx-type.css, que trae la letra.
   Las palabras son texto: se parten en lineas, las leen los buscadores y los lectores de pantalla, y salen desde el primer momento. El dibujo se
   pone encima de cada una por aritmetica, porque los dos usan la misma reticula: una unidad son .141 em (188 de las 1,333 del font). */
const LETRA_TITULO = 'SGX Volt Title';
class SgxTitulo extends HTMLElement {
  static observedAttributes = ['vivo', 'oro', 'energy', 'claro', 'semilla'];
  constructor() {
    super(); this.attachShadow({ mode: 'open' }).innerHTML = `<style>
      :host{--u:.141em;font-family:"${LETRA_TITULO}","Orbitron",sans-serif;font-weight:700;letter-spacing:0;line-height:1.3;text-transform:uppercase}
      :host([hidden]){display:none}
      .p{position:relative;display:inline-block;white-space:nowrap;line-height:1.3;letter-spacing:0}
      .o{color:var(--SGX_Yellow,#fdcc0d)}
      sgx-volt{position:absolute;z-index:1;min-height:0;pointer-events:none;left:calc(-2.55*var(--u));right:calc(-2.55*var(--u));top:calc(1.1375em - 9.1*var(--u));height:calc(11.2*var(--u))}
      .v sgx-volt{pointer-events:auto}
      .d .t{color:transparent;text-shadow:none}</style><span></span>`;
    this.caja = this.shadowRoot.lastElementChild; this.mira = new MutationObserver(() => this.pinta());
  }
  connectedCallback() { this.mira.observe(this, { childList: true, characterData: true, subtree: true }); this.pinta(); }
  disconnectedCallback() { this.mira.disconnect(); this.caja.replaceChildren(); this.dice = null; }
  attributeChangedCallback() { if (this.isConnected) this.pinta(); }
  /** La letra llego? Si la hoja de estilo todavia viene, espera a que la pagina termine. */
  static async letra() {
    const hay = async () => (await document.fonts.load(`700 16px "${LETRA_TITULO}"`)).length > 0;
    if (await hay()) return true;
    if (document.readyState !== 'complete') { await new Promise(ok => addEventListener('load', ok, { once: true })); if (await hay()) return true; }
    if (!SgxTitulo.aviso) { SgxTitulo.aviso = true; console.warn('<sgx-titulo>: falta sgx-type.css, que trae la letra. El titulo sale en Orbitron y sin rayo.'); }
    return false;
  }
  async pinta() {
    const dice = (this.textContent || '').replace(/\s+/g, ' ').trim(), vivo = this.hasAttribute('vivo'), clave = JSON.stringify([dice, ...SgxTitulo.observedAttributes.map(a => this.getAttribute(a))]);
    if (clave === this.dice) return; this.dice = clave;
    const oro = new Set((this.getAttribute('oro') || '').split(/\s+/).filter(Boolean)), claro = this.hasAttribute('claro'), veces = {}, piezas = [];
    const hoja = document.createDocumentFragment();
    // en vivo va entero en un solo dibujo: cada pieza viva es un contexto de WebGL
    (vivo ? [dice] : dice.split(' ')).filter(Boolean).forEach((palabra, i) => {
      if (i) hoja.append(' ');
      const p = document.createElement('span'), t = document.createElement('span'); p.className = 'p' + (oro.has(palabra) ? ' o' : ''); t.className = 't'; t.textContent = palabra; p.append(t); hoja.append(p); piezas.push([p, palabra]);
    });
    this.caja.className = vivo ? 'v' : ''; this.caja.replaceChildren(hoja);
    if (!piezas.length || !(await SgxTitulo.letra()) || clave !== this.dice) return;
    for (const [p, palabra] of piezas) {
      const el = document.createElement('sgx-volt'); el.text = palabra; el.setAttribute('aria-hidden', 'true');
      if (claro) el.setAttribute('mode', 'claro'); if (oro.has(palabra)) el.setAttribute('letra', 'amarillo');
      if (vivo) el.setAttribute('energy', this.getAttribute('energy') || '.3'); else el.setAttribute('quieto', '');
      if (this.hasAttribute('semilla')) el.setAttribute('semilla', this.getAttribute('semilla'));
      // la segunda A de un titulo no lleva el rayo de la primera
      else el.semillas = [...palabra.toUpperCase()].map(c => (veces[c] = (veces[c] ?? -1) + 1));
      p.append(el);
      // quieto y a este tamano, lo que cruza por delante estorba la lectura: el rayo se queda detras
      if (el.fijo) el.ver('frente', false);
    }
    this.caja.classList.add('d');
  }
}
window.SGXVolt = { SK, RAYO, doblar, luz, tono, rayoDe, escribir, ANCHO, FINA, PASO };
if (!customElements.get('sgx-volt')) customElements.define('sgx-volt', SgxVolt);
if (!customElements.get('sgx-titulo')) customElements.define('sgx-titulo', SgxTitulo);
})();
