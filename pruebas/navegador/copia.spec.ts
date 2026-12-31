import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import type { Ritmo } from '../../src/estado/tipos.ts';
import { CABECERA, CREDITOS, MUESTRAS } from '../muestras/ritmos.ts';

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const nombre = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Mis ritmos' });
const lista = (page: Page) => panel(page).locator('button[aria-current] span:first-child');
const aviso = (page: Page) => page.getByRole('status');
const error = (page: Page) => page.getByRole('alert').filter({ hasText: 'Archivo dañado' });

/** Ningún aviso debe hacer que la pantalla deje de caber. */
const sobra = (page: Page) =>
  page.evaluate(() => {
    const d = document.documentElement;
    return [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight];
  });

async function abrirCon(page: Page, ritmos: readonly Ritmo[]) {
  await page.addInitScript(
    (texto) => {
      if (!localStorage.getItem('pulso')) localStorage.setItem('pulso', texto);
    },
    JSON.stringify({ version: 1, actual: ritmos[0].id, ritmos }),
  );
  await page.goto('/');
  await expect(nombre(page)).toHaveValue(ritmos[0].nombre);
}

/** Pulsa el botón de guardar que esté a la vista. */
async function guardarCopia(page: Page) {
  const descarga = page.waitForEvent('download');
  await boton(page, 'Guardar copia de seguridad').click();
  const archivo = await descarga;
  return { nombre: archivo.suggestedFilename(), texto: await readFile(await archivo.path()) };
}

async function recuperar(page: Page, contenido: Buffer | string, name = 'Copia de Pulso.json') {
  await boton(page, 'Mis ritmos').click();
  const selector = page.waitForEvent('filechooser');
  await boton(page, 'Recuperar copia').click();
  await (await selector).setFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(contenido),
  });
  await expect(panel(page)).toHaveCount(0);
}

/** Lo que hay guardado en el navegador, sin lo que no cuenta para ser idénticos. */
const guardados = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pulso') ?? '{}').ritmos as Ritmo[]);
const musica = (ritmos: readonly Ritmo[]) =>
  ritmos.map(({ nombre, compases, sonidos, bpm }) => ({ nombre, compases, sonidos, bpm }));

const copiaDe = (ritmos: readonly unknown[]) =>
  JSON.stringify({ tipo: 'copia-de-pulso', version: 1, ritmos });

test('[PRD 8.6] los ritmos y sus sonidos pasan a otro navegador, y dos veces no se repiten', async ({
  page,
  browser,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-30T00:30:00'));
  await abrirCon(page, MUESTRAS);
  await boton(page, 'Mis ritmos').click();
  const copia = await guardarCopia(page);
  expect(copia.nombre).toBe('Copia de Pulso 2026-12-30.json');
  await expect(panel(page)).toHaveCount(0);
  await expect(aviso(page)).toContainText('«Copia de Pulso 2026-12-30» está en la carpeta');

  const contexto = await browser.newContext();
  const otro = await contexto.newPage();
  await otro.goto('/');
  await recuperar(otro, copia.texto);
  await expect(aviso(otro)).toContainText('Se han añadido 4 ritmos.');
  await expect(nombre(otro)).toHaveValue('Ritmo de ejemplo');
  await expect(boton(otro, 'Mis ritmos')).toBeFocused();
  await expect.poll(async () => musica((await guardados(otro)).slice(1))).toEqual(musica(MUESTRAS));
  await otro.screenshot({ path: 'test-results/copia-recuperada.png' });

  // El mismo archivo otra vez, sin recargar y después de recargar.
  await recuperar(otro, copia.texto);
  await expect(aviso(otro)).toContainText('No se ha añadido nada: sus 4 ritmos ya estaban.');
  await otro.reload();
  await recuperar(otro, copia.texto);
  await expect(aviso(otro)).toContainText('sus 4 ritmos ya estaban.');
  expect(await guardados(otro)).toHaveLength(5);
  await contexto.close();
});

test('[PRD 8.6] con nombres que coinciden numera, y la segunda vez los reconoce', async ({
  page,
}) => {
  await abrirCon(page, [{ ...CREDITOS, id: CABECERA.id, nombre: 'Cabecera' }, CREDITOS]);
  await recuperar(page, copiaDe([CABECERA, CREDITOS]));
  await expect(aviso(page)).toContainText('Se ha añadido 1 ritmo. Otro ya estaba.');
  await recuperar(page, copiaDe([CABECERA, CREDITOS]));
  await expect(aviso(page)).toContainText('sus 2 ritmos ya estaban.');
  await boton(page, 'Mis ritmos').click();
  await expect(lista(page)).toHaveText(['Cabecera', 'Cabecera (2)', 'Créditos']);
});

test('[PRD flujo 9] el ritmo abierto no cambia ni deja de sonar', async ({ page }) => {
  await abrirCon(page, [CABECERA]);
  await page.getByRole('button', { name: /^Compás 4,/ }).click();
  await boton(page, 'Reproducir').click();
  await expect(boton(page, 'Parar')).toBeVisible();
  await recuperar(page, copiaDe(MUESTRAS));
  await expect(aviso(page)).toContainText('Se han añadido 3 ritmos. Otro ya estaba.');
  await expect(boton(page, 'Parar')).toBeVisible();
  await expect(nombre(page)).toHaveValue('Cabecera');
  await expect(page.getByRole('heading', { name: 'Compás 4' })).toBeVisible();
});

test('[PRD 5] copia dañada o ajena: avisa y no cambia nada', async ({ page }) => {
  await abrirCon(page, MUESTRAS);
  const antes = await guardados(page);
  const entera = copiaDe([{ ...CABECERA, nombre: 'Nuevo' }]);
  const malas = {
    cortada: entera.slice(0, -50),
    ajena: '{"version":1,"canciones":["una"]}',
    imposible: copiaDe([
      { ...CABECERA, nombre: 'Nuevo' },
      { ...CREDITOS, bpm: 900 },
    ]),
    enorme: entera + ' '.repeat(5 * 1024 * 1024),
  };
  for (const [caso, texto] of Object.entries(malas)) {
    await recuperar(page, texto);
    await expect(error(page), caso).toContainText('Tus ritmos siguen igual.');
    await expect(error(page)).toBeInViewport({ ratio: 1 });
    expect(await sobra(page)).toEqual([0, 0]);
    if (caso === 'cortada') await page.screenshot({ path: 'test-results/copia-danada.png' });
    await boton(page, 'Cerrar aviso').click();
    await expect(error(page)).toHaveCount(0);
  }
  await recuperar(page, entera.replace('"version":1', '"version":2'));
  const nueva = page.getByRole('alert').filter({ hasText: 'versión más nueva' });
  await expect(nueva).toContainText('Esta copia es de una versión más nueva de Pulso');
  await expect(nueva).not.toContainText('dañad');
  await expect(nueva).toBeInViewport({ ratio: 1 });
  expect(await sobra(page)).toEqual([0, 0]);
  await page.screenshot({ path: 'test-results/copia-mas-nueva.png' });
  expect(await guardados(page)).toEqual(antes);

  // Y después una buena funciona.
  await recuperar(page, entera);
  await expect(aviso(page)).toContainText('Se ha añadido 1 ritmo.');
});

test('[PRD 5] si el navegador no deja guardar, la copia se guarda desde el aviso', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('lleno', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  await nombre(page).fill('Músicas para el vídeo de las vacaciones de verano en Menorca');
  const copia = await guardarCopia(page);
  await expect(aviso(page)).toContainText('Copia de seguridad guardada');
  expect(JSON.parse(copia.texto.toString()).ritmos[0].nombre).toMatch(/^Músicas para el vídeo/);
  for (const control of [aviso(page), nombre(page), boton(page, 'Descargar audio')]) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  expect(await sobra(page)).toEqual([0, 0]);
  await page.screenshot({ path: 'test-results/copia-sin-guardado.png' });
  await recuperar(page, 'nada');
  await expect(error(page)).toBeInViewport({ ratio: 1 });
  await expect(boton(page, 'Descargar audio')).toBeInViewport({ ratio: 1 });
  expect(await sobra(page)).toEqual([0, 0]);
  await page.screenshot({ path: 'test-results/copia-danada-sin-guardado.png' });
});
