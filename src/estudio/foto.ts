/** El marco del device sobre la foto: corchetes, nombre de la pieza y firma. */
export async function enmarca(out: HTMLCanvasElement, nombre: string, evento = ''): Promise<void> {
  await document.fonts.load('700 40px "SGX Volt Title"').catch(() => undefined);
  const c = out.getContext('2d')!;
  const { width: w, height: h } = out;
  const u = Math.min(w, h) / 1000;
  const m = 34 * u;
  const sombra = c.createLinearGradient(0, h - 190 * u, 0, h);
  sombra.addColorStop(0, 'rgba(5,8,15,0)');
  sombra.addColorStop(1, 'rgba(5,8,15,0.85)');
  c.fillStyle = sombra;
  c.fillRect(0, h - 190 * u, w, 190 * u);
  const e = 40 * u;
  const largo = 90 * u;
  const linea = (color: string, p: [number, number][]) => {
    c.strokeStyle = color;
    c.lineWidth = 3.5 * u;
    c.beginPath();
    p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
    c.stroke();
  };
  linea('#fdcc0d', [[m, m + e + largo], [m, m + e], [m + e, m], [m + e + largo, m]]);
  linea('#fdcc0d', [[w - m, h - m - e - largo], [w - m, h - m - e], [w - m - e, h - m], [w - m - e - largo, h - m]]);
  linea('#00ddff', [[w - m - e, m], [w - m, m], [w - m, m + e]]);
  linea('#00ddff', [[m, h - m - e], [m, h - m], [m + e, h - m]]);
  const x = m + 30 * u;
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#ffffff';
  c.font = `700 ${46 * u}px "SGX Volt Title", Orbitron, sans-serif`;
  c.fillText('SGX-RFFITI', x, h - m - (nombre ? 62 : 34) * u);
  if (evento) {
    // El evento, a la derecha; si es largo, se achica hasta que quepa.
    const cabe = w * 0.5;
    let n = 34;
    do c.font = `700 ${n * u}px "Chakra Petch", sans-serif`;
    while (c.measureText(evento).width > cabe && --n > 14);
    c.fillStyle = '#fdcc0d';
    c.textAlign = 'right';
    c.fillText(evento, w - m - 30 * u, h - m - 34 * u, cabe);
    c.textAlign = 'left';
  }
  if (!nombre) return;
  c.fillStyle = '#00ddff';
  c.font = `400 ${25 * u}px "Share Tech Mono", monospace`;
  c.fillText(nombre.toUpperCase(), x, h - m - 28 * u);
}

/** En el teléfono abre la hoja de compartir (de ahí va a Fotos); en la computadora baja el archivo. */
export async function entrega(out: HTMLCanvasElement | Blob, archivo: string): Promise<boolean> {
  const blob = out instanceof Blob ? out : await new Promise<Blob | null>((si) => out.toBlob(si, 'image/png'));
  if (!blob) return false;
  const f = new File([blob], archivo, { type: blob.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f] });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = archivo;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}
