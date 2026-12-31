// Las miniaturas de los paneles (public/mini), sacadas con el motor de la app.
// Uso, con `npm run dev` corriendo y playwright instalado: node herramientas/minis.cjs [muro|lugar|casa|molde]
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const cual = process.argv[2] ? [process.argv[2]] : ['muro', 'lugar', 'casa', 'molde'];
const px = process.env.HTTPS_PROXY;

(async () => {
  const b = await chromium.launch({ proxy: px ? { server: px, bypass: 'localhost' } : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.goto('http://localhost:3000/');
  await p.waitForSelector('[data-pieza=lista]', { timeout: 60000 });
  await p.evaluate(async () => {
    const e = await import('/src/estudio/estudio.ts');
    const t = await import('/src/types/graffiti.ts');
    const m = await import('/src/pintura/plantillas.ts');
    e.cambia({ sola: true, visto: true });
    window.saca = { e, t, m };
  });
  for (const que of cual) {
    const ids = await p.evaluate((q) => {
      const { t } = window.saca;
      return { muro: t.WALL_LIST.map((x) => x.id).filter((x) => x !== 'ar_live'), lugar: t.STAGE_LIST.map((x) => x.id), casa: t.PAINTABLE_ASSET_LIST.map((x) => x.id), molde: t.STENCIL_LIST.map((x) => x.id).filter((x) => x !== 'none' && x !== 'custom_tag') }[q];
    }, que);
    const dir = path.join(__dirname, '..', 'public', 'mini', que);
    fs.mkdirSync(dir, { recursive: true });
    for (const id of ids) {
      const data = await p.evaluate(async ([q, id]) => {
        const { e, t, m } = window.saca;
        const duerme = (ms) => new Promise((si) => setTimeout(si, ms));
        const c = document.createElement('canvas');
        const x = c.getContext('2d');
        if (q === 'molde') {
          c.width = c.height = 128;
          const deja = m.huecoDe(id, '');
          x.fillStyle = '#fff';
          for (let i = 0; i < 128; i++) for (let j = 0; j < 128; j++) if (deja(i / 63.5 - 1, 1 - j / 63.5)) x.fillRect(i, j, 1, 1);
          return c.toDataURL('image/webp', 0.9);
        }
        if (q === 'muro') e.pon({ canvasMode: 'wall', stagePreset: 'batey', lightingMood: 'gallery', wallPreset: id });
        if (q === 'lugar') e.pon({ canvasMode: 'spatial3d', stagePreset: id });
        if (q === 'casa') e.pon({ canvasMode: 'asset3d', stagePreset: 'batey', lightingMood: 'gallery', assetId: id, assetFinish: id === 'spray_can' ? 'original' : 'sgx_metal' });
        await duerme(q === 'lugar' && ['monte', 'viejo_san_juan'].includes(id) ? 9000 : 3200);
        const f = e.elMotor().retrata();
        [c.width, c.height] = q === 'casa' ? [200, 200] : [256, 144];
        const k = q === 'muro' ? 0.5 : q === 'casa' ? 0.9 : 1;
        const lado = Math.min(f.width / c.width, f.height / c.height) * k;
        x.drawImage(f, (f.width - c.width * lado) / 2, (f.height - c.height * lado) / 2, c.width * lado, c.height * lado, 0, 0, c.width, c.height);
        return c.toDataURL('image/webp', 0.82);
      }, [que, id]);
      fs.writeFileSync(path.join(dir, `${id}.webp`), Buffer.from(data.split(',')[1], 'base64'));
    }
  }
  await b.close();
})();
