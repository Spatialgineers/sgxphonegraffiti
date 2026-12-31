import { expect, it } from 'vitest';
import { insiste } from './insiste';

it('insiste hasta que llega, y si no llega dice por qué', async () => {
  let n = 0;
  expect(await insiste(async () => (++n < 3 ? Promise.reject(new Error('503')) : 'llegó'), [1, 1, 1])).toBe('llegó');
  expect(n).toBe(3);
  await expect(insiste(() => Promise.reject(new Error('404')), [1, 1])).rejects.toThrow('404');
});
