import { expect, test } from '@playwright/test';

// Valores del apartado 4.6 del PRD, en el mismo orden que la tabla de colores.
const colores: Record<string, string> = {
  '--mango': '#FFB32C',
  '--mango-claro': '#FFE3AE',
  '--indigo': '#2C2FB0',
  '--tinta': '#1A1D45',
  '--tinta-suave': '#3F4570',
  '--niebla': '#DCE3F1',
  '--papel': '#F8FAFE',
  '--casilla-a': '#E6EBF7',
  '--casilla-b': '#CFD8EE',
  '--borde': '#7C88B4',
  '--granate': '#A3213B',
};

test('[PRD 4.6] los 11 colores de :root coinciden con el PRD', async ({ page }) => {
  await page.goto('/');

  const valores = await page.evaluate((nombres) => {
    const estilo = getComputedStyle(document.documentElement);
    return nombres.map((nombre) => [nombre, estilo.getPropertyValue(nombre).trim()]);
  }, Object.keys(colores));

  expect(valores).toHaveLength(11);
  for (const [nombre, valor] of valores) {
    expect(valor.toUpperCase(), nombre).toBe(colores[nombre]);
  }
});

test('[PRD 4.6] las dos letras se cargan sin pedir nada a internet', async ({ page }) => {
  const peticiones: string[] = [];
  page.on('request', (peticion) => {
    const url = new URL(peticion.url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return;
    peticiones.push(peticion.url());
  });

  await page.goto('/');
  const cargadas = await page.evaluate(async () => {
    await document.fonts.load('16px "Bricolage Grotesque Variable"');
    await document.fonts.load('16px "Atkinson Hyperlegible Next Variable"');
    return [
      document.fonts.check('16px "Bricolage Grotesque Variable"'),
      document.fonts.check('16px "Atkinson Hyperlegible Next Variable"'),
    ];
  });

  expect(cargadas).toEqual([true, true]);
  const fuera = peticiones.filter((url) => {
    const { hostname } = new URL(url);
    return hostname !== 'localhost' && hostname !== '127.0.0.1';
  });
  expect(fuera).toEqual([]);
});

test('[PRD 4.6] ninguna petición de la página sale de localhost', async ({ page }) => {
  const fuera: string[] = [];
  page.on('request', (peticion) => {
    const url = new URL(peticion.url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return;
    if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') fuera.push(peticion.url());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Pulso' })).toBeVisible();
  expect(fuera).toEqual([]);
});
