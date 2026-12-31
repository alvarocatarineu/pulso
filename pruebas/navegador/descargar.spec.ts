import { readFile } from 'node:fs/promises';
import { type Download, expect, type Page, test } from '@playwright/test';
import { crearWav, type Repeticiones } from '../../src/audio/wav.ts';
import type { Ritmo } from '../../src/estado/tipos.ts';
import { CABECERA, CAMARA_RAPIDA, CREDITOS, MUESTRAS, RECETA } from '../muestras/ritmos.ts';

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const ventana = (page: Page) => page.getByRole('dialog', { name: 'Descargar audio' });
const campo = (page: Page) => ventana(page).getByRole('textbox', { name: 'Nombre' });
const veces = (page: Page, n: number) =>
  ventana(page).getByRole('button', { name: new RegExp(`^${n} v`) });
const descargar = (page: Page) =>
  ventana(page).getByRole('button', { name: /^(Descargar|Preparando el audio…)$/ });
const nombreArriba = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });
const aviso = (page: Page) => page.getByRole('status').filter({ hasText: 'Audio descargado' });
// En Linux sin configuración regional, Chrome llama «download» a un archivo con tildes.
test.use({ launchOptions: { env: { ...process.env, LANG: 'C.UTF-8' } as Record<string, string> } });

/** El código del worker que prepara el archivo, en la versión final. */
const WORKER = '**/assets/wav.worker*.js';

/** Deja guardados los ritmos antes de la primera visita, con `abierto` en pantalla. */
async function cargar(page: Page, abierto: Ritmo, ritmos: readonly Ritmo[] = MUESTRAS) {
  await page.addInitScript(
    (texto) => {
      if (sessionStorage.getItem('sembrado')) return;
      sessionStorage.setItem('sembrado', 'si');
      localStorage.setItem('pulso', texto);
    },
    JSON.stringify({ version: 1, actual: abierto.id, ritmos }),
  );
  await page.goto('/');
  await expect(nombreArriba(page)).toHaveValue(abierto.nombre);
}

async function abrir(page: Page) {
  await boton(page, 'Descargar audio').click();
  await expect(ventana(page)).toBeVisible();
}

async function bajar(page: Page): Promise<Download> {
  const [archivo] = await Promise.all([page.waitForEvent('download'), descargar(page).click()]);
  return archivo;
}

const leer = async (archivo: Download) => readFile(await archivo.path());

for (const [n, segundos, texto, megas] of [
  [1, 16, '16 segundos', 3],
  [2, 32, '32 segundos', 6],
  [4, 64, '1 min 4 s', 12],
] as const) {
  test(`[PRD 8.7] «Cabecera» ${n} veces: WAV de ${segundos} s exactos`, async ({ page }) => {
    await cargar(page, CABECERA);
    await abrir(page);
    await expect(veces(page, 1)).toHaveAttribute('aria-pressed', 'true');
    await veces(page, n).click();
    await expect(veces(page, n)).toHaveAttribute('aria-pressed', 'true');
    await expect(veces(page, n)).toContainText(texto);
    await expect(ventana(page)).toContainText(`Archivo WAV de ${texto}, unos ${megas} MB.`);
    await expect(ventana(page)).not.toContainText('vacío');

    const archivo = await bajar(page);
    expect(archivo.suggestedFilename()).toBe('Cabecera.wav');
    const wav = await leer(archivo);
    expect(wav.toString('latin1', 0, 4)).toBe('RIFF');
    expect(wav.toString('latin1', 8, 16)).toBe('WAVEfmt ');
    expect(wav.readUInt16LE(20)).toBe(1);
    expect(wav.readUInt16LE(22)).toBe(2);
    expect(wav.readUInt32LE(24)).toBe(48_000);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.toString('latin1', 36, 40)).toBe('data');
    expect(wav.readUInt32LE(40)).toBe(segundos * 48_000 * 4);
    expect(wav.length).toBe(44 + segundos * 48_000 * 4);
    expect(wav.equals(Buffer.from(crearWav(CABECERA, n as Repeticiones)))).toBe(true);

    // Al volver a abrir, otra vez 1.
    await abrir(page);
    await expect(veces(page, 1)).toHaveAttribute('aria-pressed', 'true');
  });
}

test('[PRD 3.5] los caracteres que Windows no admite salen como guiones', async ({ page }) => {
  await cargar(page, RECETA);
  await abrir(page);
  await campo(page).fill('a/b\\c:d*e?f"g<h>i|j');
  const archivo = await bajar(page);
  expect(archivo.suggestedFilename()).toBe('a-b-c-d-e-f-g-h-i-j.wav');
  await expect(aviso(page)).toContainText('«a-b-c-d-e-f-g-h-i-j.wav» está en la carpeta');
});

test('[PRD 3.5] cambiar el nombre aquí cambia el del ritmo', async ({ page }) => {
  await cargar(page, RECETA);
  await abrir(page);
  const descargas: string[] = [];
  page.on('download', (d) => descargas.push(d.suggestedFilename()));

  // Intro fija el nombre sin descargar ni cerrar.
  await campo(page).fill('Tortilla');
  await campo(page).press('Enter');
  await expect(nombreArriba(page)).toHaveValue('Tortilla');
  await expect(ventana(page)).toBeVisible();

  // Al salir del campo, también. En blanco conserva el anterior.
  await campo(page).fill('Flan');
  await campo(page).press('Tab');
  await expect(nombreArriba(page)).toHaveValue('Flan');
  await campo(page).fill('   ');
  await campo(page).press('Tab');
  await expect(campo(page)).toHaveValue('Flan');
  await expect(nombreArriba(page)).toHaveValue('Flan');
  expect(descargas).toEqual([]);

  // Pulsar «Descargar» justo tras escribir.
  await campo(page).fill('Gazpacho 2');
  const archivo = await bajar(page);
  expect(archivo.suggestedFilename()).toBe('Gazpacho 2.wav');
  await expect(nombreArriba(page)).toHaveValue('Gazpacho 2');
});

test('[PRD 3.5] cancelar descarta el nombre a medias', async ({ page }) => {
  await cargar(page, RECETA);
  const cancelar = {
    boton: () => boton(page, 'Cancelar').click(),
    velo: () => page.mouse.click(20, 300),
  };
  for (const cerrar of Object.values(cancelar)) {
    await abrir(page);
    await campo(page).fill('A medias');
    await cerrar();
    await expect(ventana(page)).toHaveCount(0);
    await expect(nombreArriba(page)).toHaveValue('Receta en 30 segundos');
  }

  // Pasar por «Cancelar» sin pulsarlo no pierde lo escrito.
  await abrir(page);
  await campo(page).fill('Paella');
  await boton(page, 'Cancelar').focus();
  await expect(campo(page)).toHaveValue('Paella');
  expect((await bajar(page)).suggestedFilename()).toBe('Paella.wav');
  await expect(nombreArriba(page)).toHaveValue('Paella');
});

test('[PRD 3.5] el archivo se llama como dice el aviso', async ({ page }) => {
  await cargar(page, RECETA);
  await abrir(page);
  await campo(page).fill('..Mi\u200bsopa');
  expect((await bajar(page)).suggestedFilename()).toBe('Mi-sopa.wav');
  await expect(aviso(page)).toContainText('«Mi-sopa.wav»');
});

test('[PRD 3.5] avisa de los compases vacíos, en plural y en singular', async ({ page }) => {
  const uno: Ritmo = {
    ...CAMARA_RAPIDA,
    id: 'uno',
    nombre: 'Uno vacío',
    compases: [...CAMARA_RAPIDA.compases.slice(0, 7), CREDITOS.compases[7]],
  };
  await cargar(page, CREDITOS, [...MUESTRAS, uno]);
  await abrir(page);
  await expect(ventana(page)).toContainText(
    'Archivo WAV de 25,6 segundos, unos 5 MB. Hay 2 compases vacíos, que serán silencio.',
  );
  await expect(descargar(page)).toBeEnabled();
  await page.screenshot({ path: 'test-results/descargar-lamina-7.png' });
  await boton(page, 'Cancelar').click();

  await boton(page, 'Mis ritmos').click();
  await page.getByRole('button', { name: /^Uno vacío/ }).click();
  await abrir(page);
  await expect(ventana(page)).toContainText(
    'Archivo WAV de 10,7 segundos, unos 2 MB. Hay 1 compás vacío, que será silencio.',
  );
});

test('[PRD 3.5] la duración de un minuto o más se lee en minutos', async ({ page }) => {
  // A 128 BPM, cuatro veces son 60 s justos.
  await cargar(page, { ...CABECERA, bpm: 128 }, [{ ...CABECERA, bpm: 128 }]);
  await abrir(page);
  await expect(veces(page, 4)).toHaveText('4 veces1 min');
});

for (const [caso, ritmo, causa] of [
  [
    'un ritmo vacío',
    { ...CREDITOS, compases: Array.from({ length: 8 }, () => CREDITOS.compases[7]) },
    'Marca alguna casilla y vuelve a intentarlo.',
  ],
  [
    'todos los volúmenes a cero',
    {
      ...CABECERA,
      sonidos: {
        bombo: { ...CABECERA.sonidos.bombo, volumen: 0 },
        caja: { ...CABECERA.sonidos.caja, volumen: 0 },
        platillo: { ...CABECERA.sonidos.platillo, volumen: 0 },
        palmada: { ...CABECERA.sonidos.palmada, volumen: 0 },
      },
    },
    'Los sonidos que usas tienen el volumen a cero.',
  ],
] as const) {
  test(`[PRD 5] ${caso} no se descarga y dice por qué`, async ({ page }) => {
    await cargar(page, ritmo, [ritmo]);
    await abrir(page);
    await expect(ventana(page).getByRole('alert')).toHaveText(
      `No hay nada que descargar todavía. ${causa}`,
    );
    await expect(descargar(page)).toBeDisabled();
    await expect(ventana(page)).not.toContainText('silencio');
  });
}

test('[PRD 3.5] mientras se prepara no se cierra ni se pulsa dos veces', async ({ page }) => {
  let soltar = () => {};
  const retenido = new Promise<void>((seguir) => {
    soltar = seguir;
  });
  await page.route(WORKER, async (ruta) => {
    await retenido;
    await ruta.continue();
  });
  await cargar(page, CABECERA);
  await abrir(page);
  const descargas: string[] = [];
  page.on('download', (d) => descargas.push(d.suggestedFilename()));
  await descargar(page).click();
  await expect(descargar(page)).toHaveText('Preparando el audio…');
  await expect(descargar(page)).toBeDisabled();
  await expect(boton(page, 'Cancelar')).toBeDisabled();
  await expect(veces(page, 2)).toBeDisabled();
  await expect(campo(page)).not.toBeEditable();
  await page.screenshot({ path: 'test-results/descargar-preparando.png' });
  await page.keyboard.press('Escape');
  await page.mouse.click(20, 300);
  await expect(ventana(page)).toBeVisible();

  soltar();
  await expect(ventana(page)).toBeHidden();
  await expect(aviso(page)).toBeVisible();
  expect(descargas).toEqual(['Cabecera.wav']);
});

test('[PRD 5] si falla al preparar, avisa y deja reintentar', async ({ page }) => {
  await page.route(WORKER, (ruta) => ruta.abort());
  await cargar(page, CABECERA);
  await abrir(page);
  await veces(page, 2).click();
  await descargar(page).click();
  await expect(ventana(page).getByRole('alert')).toContainText(
    'No se ha podido preparar el audio.',
  );
  await expect(descargar(page)).toBeEnabled();
  await expect(boton(page, 'Cancelar')).toBeEnabled();
  await expect(veces(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(nombreArriba(page)).toHaveValue('Cabecera');
  await page.screenshot({ path: 'test-results/descargar-fallo.png' });

  await page.unroute(WORKER);
  const wav = await leer(await bajar(page));
  expect(wav.equals(Buffer.from(crearWav(CABECERA, 2)))).toBe(true);
});

test('[PRD 3.5] el aviso final dura 8 segundos y se puede cerrar', async ({ page }) => {
  await page.clock.install();
  await cargar(page, CABECERA);
  await abrir(page);
  await bajar(page);
  await expect(aviso(page)).toContainText(
    '«Cabecera.wav» está en la carpeta de descargas de tu navegador.',
  );
  await page.screenshot({ path: 'test-results/descargar-lamina-8.png' });
  await page.clock.fastForward(7000);
  await expect(aviso(page)).toBeVisible();
  await page.clock.fastForward(1100);
  await expect(aviso(page)).toBeHidden();

  await abrir(page);
  await bajar(page);
  await boton(page, 'Cerrar aviso').click();
  await expect(aviso(page)).toBeHidden();
});

test('[PRD 3.5] un nombre de 60 caracteres cabe y se acorta en el aviso', async ({ page }) => {
  const largo = 'Receta de la abuela para el vídeo del domingo por la tardeXY';
  expect(largo).toHaveLength(60);
  await cargar(page, { ...CREDITOS, nombre: largo }, [{ ...CREDITOS, nombre: largo }]);
  await abrir(page);
  await page.screenshot({ path: 'test-results/descargar-lamina-7-largo.png' });
  const archivo = await bajar(page);
  expect(archivo.suggestedFilename()).toBe(`${largo}.wav`);
  await expect(aviso(page)).toContainText(`«${largo.slice(0, 25)}….wav»`);
  await page.screenshot({ path: 'test-results/descargar-lamina-8-largo.png' });
});

test('[PRD 3.5] la música no pierde golpes mientras se prepara el archivo más largo', async ({
  page,
}) => {
  // Apunta a qué hora se programa cada golpe y cuánto se atasca la página.
  await page.addInitScript(() => {
    const horas: number[] = [];
    const atascos: number[] = [];
    Object.assign(window, { horas, atascos });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (cuando = 0, ...resto) {
      horas.push(cuando);
      start.call(this, cuando, ...resto);
    };
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries()) atascos.push(e.duration);
    }).observe({ entryTypes: ['longtask'] });
  });
  // El platillo suena en todas las casillas: a 60 BPM, cada cuarto de segundo.
  const lento: Ritmo = { ...CAMARA_RAPIDA, bpm: 60, modo: 'todo' };
  await cargar(page, lento, [lento]);
  await boton(page, 'Reproducir').click();
  await page.waitForTimeout(1500);
  await abrir(page);
  await veces(page, 4).click();
  await expect(veces(page, 4)).toContainText('2 min 8 s');
  await page.evaluate(() => {
    (window as unknown as { atascos: number[] }).atascos.length = 0;
  });
  const wav = await leer(await bajar(page));
  expect(wav.length).toBe(44 + 128 * 48_000 * 4);
  await page.waitForTimeout(1500);

  const { horas, atascos } = await page.evaluate(() => {
    const w = window as unknown as { horas: number[]; atascos: number[] };
    return { horas: w.horas, atascos: w.atascos };
  });
  const unicas = [...new Set(horas)].sort((a, b) => a - b);
  expect(unicas.length).toBeGreaterThan(12);
  const huecos = unicas.slice(1).map((h, i) => h - unicas[i]);
  expect(Math.max(...huecos)).toBeLessThan(0.251);
  expect(Math.max(0, ...atascos)).toBeLessThan(150);
});
