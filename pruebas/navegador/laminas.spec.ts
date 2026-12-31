import { expect, type Page, test } from '@playwright/test';
import { AJUSTES_INICIALES } from '../../src/estado/iniciales.ts';

// Deja Pulso igual que cada lámina de la maqueta aprobada y guarda una captura para compararlas.
// Los sonidos son los de la aplicación: la maqueta tiene otros valores de partida a propósito.

type Filas = readonly [number[], number[], number[], number[]];

const compas = ([bombo, caja, platillo, palmada]: Filas) => ({ bombo, caja, platillo, palmada });
const EJEMPLO: Filas = [[0, 4, 8, 12], [], [2, 6, 10, 14], [4, 12]];
const FUNK: Filas = [[0, 3, 8, 10], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], [15]];
const VACIO: Filas = [[], [], [], []];
const ocho = (filas: Filas) => Array.from({ length: 8 }, () => compas(filas));

const HOY = '2026-12-27T18:00:00';

function ritmo(
  id: string,
  nombre: string,
  compases: ReturnType<typeof ocho>,
  modo: 'todo' | 'compas',
  bpm: number,
  dia = '2026-12-27',
) {
  const usado = new Date(`${dia}T12:00:00`).getTime();
  return { id, nombre, compases, sonidos: AJUSTES_INICIALES, bpm, modo, usado };
}

const ejemplo = (dia?: string) => ritmo('1', 'Ritmo de ejemplo', ocho(EJEMPLO), 'todo', 120, dia);
const vacio = (compases = ocho(VACIO)) => ritmo('2', 'Ritmo 1', compases, 'compas', 120);

function verano() {
  const compases = ocho(FUNK);
  compases[7] = compas(VACIO);
  compases[3] = compas([FUNK[0], FUNK[1], FUNK[2], [4, 12, 15]]);
  return [
    ritmo('3', 'Verano', compases, 'todo', 120),
    ritmo('4', 'Verano (2)', ocho(FUNK), 'todo', 126, '2026-12-26'),
    ritmo('5', 'Ritmo 1', ocho(FUNK), 'todo', 96, '2026-12-21'),
    ejemplo('2026-12-20'),
  ];
}

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });

async function abrir(page: Page, ritmos?: ReturnType<typeof ritmo>[]) {
  await page.clock.setFixedTime(new Date(HOY));
  if (ritmos) {
    await page.addInitScript(
      (texto) => localStorage.setItem('pulso', texto),
      JSON.stringify({ version: 1, actual: ritmos[0]?.id, ritmos }),
    );
  }
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Nombre del ritmo' })).toBeVisible();
}

async function capturar(page: Page, archivo: string) {
  // El ratón, fuera de los botones: encima de uno, se oscurecería.
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `test-results/laminas/${archivo}.png`, animations: 'disabled' });
}

test('[PRD 4.6] lámina 1, pantalla principal con el ritmo de ejemplo', async ({ page }) => {
  await abrir(page);
  await capturar(page, '1-ejemplo');
});

test('[PRD 4.6] lámina 2, mientras suena el compás 3', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: /^Compás 3,/ }).click();
  // Deja de redibujar justo al llegar a la columna 5, para que la captura no se mueva.
  await page.evaluate(() => {
    new MutationObserver((_, observador) => {
      if (!document.querySelector('[aria-label="Caja, casilla 5"][data-activa]')) return;
      window.requestAnimationFrame = () => 0;
      observador.disconnect();
    }).observe(document.body, { subtree: true, attributeFilter: ['data-activa'] });
  });
  await boton(page, 'Reproducir').click();
  await page.waitForFunction(() => String(window.requestAnimationFrame).includes('=> 0'));
  await expect(boton(page, 'Caja, casilla 5')).toHaveAttribute('data-activa', 'true');
  await capturar(page, '2-sonando');
});

test('[PRD 4.6] lámina 3, ritmo nuevo vacío', async ({ page }) => {
  await abrir(page, [vacio(), ejemplo()]);
  await expect(page.getByText('Pulsa una casilla para añadir un golpe')).toBeVisible();
  await capturar(page, '3-vacio');
});

test('[PRD 4.6] lámina 4, Mis ritmos', async ({ page }) => {
  await abrir(page, verano());
  await boton(page, 'Mis ritmos').click();
  await expect(page.getByText('Usado el 21 de diciembre, 96 BPM')).toBeVisible();
  await capturar(page, '4-ritmos');
});

test('[PRD 4.6] lámina 5, Copiar en…', async ({ page }) => {
  const compases = ocho(VACIO);
  compases[0] = compas(FUNK);
  compases[3] = compas(EJEMPLO);
  await abrir(page, [vacio(compases), ejemplo()]);
  await boton(page, 'Copiar en…').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await capturar(page, '5-copiar');
});

test('[PRD 4.6] lámina 6, Vaciar', async ({ page }) => {
  const compases = ocho(VACIO);
  compases[0] = compas(FUNK);
  await abrir(page, [vacio(compases), ejemplo()]);
  await boton(page, 'Vaciar').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await capturar(page, '6-vaciar');
});

test('[PRD 4.6] lámina 7, Descargar audio', async ({ page }) => {
  await abrir(page, verano());
  await boton(page, 'Descargar audio').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await capturar(page, '7-descarga');
});

test('[PRD 4.6] lámina 8, audio descargado', async ({ page }) => {
  await abrir(page, verano());
  await boton(page, 'Descargar audio').click();
  const descarga = page.waitForEvent('download');
  await boton(page, 'Descargar').click();
  await descarga;
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Audio descargado');
  await capturar(page, '8-descargado');
});

test('[PRD 4.6] lámina 9, borrar un ritmo', async ({ page }) => {
  await abrir(page, verano());
  await boton(page, 'Mis ritmos').click();
  await boton(page, 'Borrar Verano (2)').click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await capturar(page, '9-borrar');
});

test('[PRD 4.6] lámina 10, el navegador no deja guardar', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Sin permiso', 'SecurityError');
    };
  });
  await abrir(page);
  await expect(page.getByRole('alert')).toContainText('El navegador no deja guardar.');
  await capturar(page, '10-singuardar');
});

test('[PRD 4.6] lámina 11, abierto en otra pestaña', async ({ page, context }) => {
  await abrir(page);
  const otra = await context.newPage();
  await otra.clock.setFixedTime(new Date(HOY));
  await otra.goto('/');
  await expect(otra.getByRole('alertdialog')).toBeVisible();
  await capturar(otra, '11-pestana');
});

// Alto de una fila de casillas y lo que sobra o falta de página en cada tamaño.
const TAMANOS = [
  [1180, 628],
  [1366, 768],
  [1920, 1080],
] as const;

for (const [width, height] of TAMANOS) {
  test(`[PRD 4.6] a ${width} × ${height} las casillas crecen sin pasar del máximo`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await abrir(page);
    const filas = await page.getByRole('group', { name: 'Cuadrícula' }).boundingBox();
    const casilla = await boton(page, 'Bombo, casilla 1').boundingBox();
    expect(filas?.height).toBeLessThanOrEqual(420);
    expect(casilla?.height).toBeGreaterThanOrEqual(44);
    const sobra = await page.evaluate(() => [
      document.documentElement.scrollWidth - window.innerWidth,
      document.documentElement.scrollHeight - window.innerHeight,
    ]);
    expect(sobra).toEqual([0, 0]);
    await capturar(page, `tamano-${width}x${height}`);
  });
}
