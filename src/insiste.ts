/** Un trozo de la app que no llega se vuelve a pedir tres veces antes de rendirse. */
export async function insiste<T>(trae: () => Promise<T>, esperas = [500, 1500, 3500]): Promise<T> {
  for (const ms of esperas) {
    try {
      return await trae();
    } catch {
      await new Promise((si) => setTimeout(si, ms));
    }
  }
  return trae();
}
