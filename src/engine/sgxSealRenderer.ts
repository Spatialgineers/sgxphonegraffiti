/**
 * SGX Icon Emblem Renderer for SGX-Rffiti
 * Renders the pure geometric SGX Icon (geared ring + central SGX lightning emblem + optional SGX-Rffiti tag)
 * without any corporate Spatialgineers LLC seal text.
 * Used both for the interactive `sgx_seal` ("Icono SGX") stencil and for optional PNG export icon badge.
 */

export interface SgxSealStyle {
  ringColor: string;
  accentColor: string;
  textColor: string;
  bgColor?: string;
}

export const SGX_SEAL_HUD_CYAN: SgxSealStyle = {
  ringColor: '#00DDFF',
  accentColor: '#FDCC0D',
  textColor: '#FFFFFF',
  bgColor: 'rgba(5, 8, 15, 0.86)',
};

/** Traces an 8-tooth bold SGX gear silhouette centered at (0, 0). */
export function traceSgxSealGearPath(ctx: CanvasRenderingContext2D, radius: number, teeth = 8) {
  const outerR = radius;
  const innerR = radius * 0.78;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a0 = (i / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 0.66) / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
    else ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
    ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
  }
  ctx.closePath();
}

/**
 * Renders the crisp SGX Icon emblem onto any 2D canvas context at (cx, cy) with radius R.
 */
export function drawSgxSealBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  style: SgxSealStyle = SGX_SEAL_HUD_CYAN,
  subtitle = ''
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Optional dark backing disc for legibility over artwork on PNG export
  if (style.bgColor) {
    traceSgxSealGearPath(ctx, radius, 8);
    ctx.fillStyle = style.bgColor;
    ctx.fill();
  }

  // Outer 8-tooth SGX Icon gear silhouette
  traceSgxSealGearPath(ctx, radius, 8);
  ctx.strokeStyle = style.accentColor;
  ctx.lineWidth = Math.max(2.4, radius * 0.085);
  ctx.stroke();

  // Inner technical HUD ring
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
  ctx.strokeStyle = style.ringColor;
  ctx.lineWidth = Math.max(1.5, radius * 0.035);
  ctx.stroke();

  // Four precision tick marks at cardinal axes
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.54, Math.sin(a) * radius * 0.54);
    ctx.lineTo(Math.cos(a) * radius * 0.67, Math.sin(a) * radius * 0.67);
    ctx.strokeStyle = style.accentColor;
    ctx.lineWidth = Math.max(1.4, radius * 0.032);
    ctx.stroke();
  }

  // Central iconic SGX Lightning Bolt
  const boltR = radius * 0.44;
  const boltOffsetY = subtitle ? -radius * 0.06 : 0;
  ctx.beginPath();
  const pts: [number, number][] = [
    [0.14, -1.0],
    [-0.58, 0.08],
    [-0.06, 0.08],
    [-0.22, 1.0],
    [0.62, -0.14],
    [0.08, -0.14],
  ];
  pts.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(px * boltR, py * boltR + boltOffsetY);
    else ctx.lineTo(px * boltR, py * boltR + boltOffsetY);
  });
  ctx.closePath();
  ctx.fillStyle = style.accentColor;
  ctx.fill();

  // Optional clean SGX-Rffiti badge subtitle below the icon (for PNG export only)
  if (subtitle) {
    ctx.font = `700 ${Math.max(8, Math.round(radius * 0.165))}px "Orbitron", "Chakra Petch", sans-serif`;
    ctx.fillStyle = style.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subtitle, 0, radius * 1.18);
  }

  ctx.restore();
}
