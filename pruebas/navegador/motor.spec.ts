import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { Prueba } from './apoyo/motor.ts';

declare global {
  interface Window {
    prueba: Prueba;
  }
}

// El motor se prueba sin la pantalla, en una página propia y con otro servidor, para que nada de
// esto llegue a la versión final. Unido a la pantalla se prueba en sonido.spec.ts.
let servidor: ViteDevServer;
let direccion: string;

test.beforeAll(async () => {
  servidor = await createServer({
    configFile: false,
    logLevel: 'error',
    cacheDir: join(tmpdir(), `pulso-motor-${process.pid}`),
    optimizeDeps: { noDiscovery: true },
    // Sin vigilar archivos: una recarga a mitad falsearía la prueba.
    server: { port: 5273, hmr: false, watch: null },
  });
  await servidor.listen();
  direccion = `${servidor.resolvedUrls?.local[0]}pruebas/navegador/apoyo/motor.html`;
});

test.afterAll(async () => {
  await servidor.close();
});

async function abrir(page: Page): Promise<string[]> {
  const errores: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  await page.goto(direccion);
  await page.getByRole('button').click();
  await page.evaluate(async () => {
    await window.prueba.preparado();
  });
  // Deja que se apague el golpe con el que se ha abierto el audio.
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.prueba.golpes.length = 0;
  });
  return errores;
}

test('[PRD 3.3] el ritmo suena de verdad y cada golpe cae en su muestra', async ({ page }) => {
  const errores = await abrir(page);
  await page.evaluate(() => {
    const { motor, acciones } = window.prueba;
    acciones.fijarBpm(137);
    for (const casilla of [0, 3, 8]) acciones.alternarCasilla('platillo', casilla);
    return motor.reproducir();
  });
  await page.waitForTimeout(9000);
  const { golpes, pico, estado } = await page.evaluate(() => ({
    golpes: [...window.prueba.golpes],
    pico: window.prueba.medidas.pico,
    estado: window.prueba.motor.leer(),
  }));
  expect(estado).toMatchObject({ sonando: true, compas: 0, fallo: false });
  expect(pico).toBeGreaterThan(0.05);
  expect(golpes.length).toBeGreaterThanOrEqual(13);
  golpes.forEach((golpe, i) => {
    const paso = Math.floor(i / 3) * 16 + [0, 3, 8][i % 3];
    expect(Math.abs(golpe - golpes[0] - (paso * 720_000) / 137)).toBeLessThanOrEqual(1);
  });
  expect(errores).toEqual([]);
});

test('[PRD 3.3] los cambios se oyen sin parar, y parar calla', async ({ page }) => {
  const errores = await abrir(page);
  await page.evaluate(() => {
    window.prueba.acciones.alternarCasilla('platillo', 0);
    return window.prueba.motor.reproducir();
  });
  await page.waitForTimeout(1200);
  // A 120 BPM quedan unos 0,8 s de compás: la casilla 13 cae a 1,5 s del comienzo.
  const golpes = await page.evaluate(async () => {
    const { acciones, golpes } = window.prueba;
    for (let i = 0; i < 9; i++) acciones.alternarCasilla('platillo', 12);
    await new Promise((listo) => setTimeout(listo, 600));
    return [...golpes];
  });
  expect(golpes.length).toBe(2);
  expect(golpes[1] - golpes[0]).toBe(72_000);

  await page.evaluate(() => {
    window.prueba.motor.parar();
    window.prueba.golpes.length = 0;
  });
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => window.prueba.golpes)).toEqual([]);
  expect(await page.evaluate(() => window.prueba.motor.leer().sonando)).toBe(false);
  expect(errores).toEqual([]);
});

test('[PRD 5] si se corta el audio, avisa y se puede volver a empezar', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => window.prueba.motor.reproducir());
  await page.evaluate(() => window.prueba.contexto()?.suspend());
  await page.waitForFunction(() => window.prueba.motor.leer().fallo);
  expect(await page.evaluate(() => window.prueba.motor.leer().sonando)).toBe(false);
  await page.getByRole('button').click();
  await page.evaluate(() => window.prueba.motor.reproducir());
  await page.waitForFunction(() => window.prueba.motor.leer().casilla === 4);
  expect(await page.evaluate(() => window.prueba.motor.leer().fallo)).toBe(false);
});

// Chrome y Edge pueden probarse a la vez, cada uno con su puerto.
const PUERTO_CDP = 9333 + Number(process.env.TEST_PARALLEL_INDEX ?? 0);

/** Abre una pestaña delante de las demás. */
async function nuevaPestana(url: string): Promise<{ webSocketDebuggerUrl: string }> {
  const respuesta = await fetch(`http://127.0.0.1:${PUERTO_CDP}/json/new?${url}`, {
    method: 'PUT',
  });
  return respuesta.json();
}

/**
 * Ejecuta código en una pestaña hablando directamente con Chrome. Playwright hace creer a sus
 * páginas que siempre están a la vista, y así nunca quedarían ocultas de verdad.
 */
async function conectar(url: string) {
  const canal = new WebSocket(url);
  await new Promise((listo) => canal.addEventListener('open', listo, { once: true }));
  let id = 0;
  return async <T>(fn: () => T): Promise<Awaited<T>> => {
    const mio = ++id;
    const respuesta = new Promise<string>((listo) => {
      const oir = ({ data }: MessageEvent<string>) => {
        if (JSON.parse(data).id !== mio) return;
        canal.removeEventListener('message', oir);
        listo(data);
      };
      canal.addEventListener('message', oir);
    });
    canal.send(
      JSON.stringify({
        id: mio,
        method: 'Runtime.evaluate',
        params: {
          expression: `(${fn})()`,
          awaitPromise: true,
          returnByValue: true,
          userGesture: true,
        },
      }),
    );
    const { result, error } = JSON.parse(await respuesta);
    if (error || result.exceptionDetails) throw new Error(JSON.stringify(error ?? result));
    return result.result.value;
  };
}

const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

// Necesita ventana de verdad: sin ella, Chrome da por visibles todas las pestañas.
// Se ejecuta con PULSO_LARGAS=1 (en un Linux sin pantalla, además, con xvfb-run).
test('[PRD 3.3] un golpe cada 32 s suena más de 6 minutos con la pestaña oculta @larga', async ({
  channel,
}) => {
  test.setTimeout(9 * 60_000);
  const navegador = await chromium.launch({
    channel,
    headless: false,
    args: [`--remote-debugging-port=${PUERTO_CDP}`],
    // Playwright quita estos frenos para que las pruebas vayan rápido; aquí son lo que se prueba.
    ignoreDefaultArgs: [
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
    ],
  });
  try {
    const enPagina = await conectar((await nuevaPestana(direccion)).webSocketDebuggerUrl);
    await expect.poll(() => enPagina(() => 'prueba' in window)).toBe(true);
    await enPagina(() => window.prueba.motor.escuchar('bombo'));
    await enPagina(() => window.prueba.preparado());
    await esperar(1500);
    await enPagina(() => {
      const { motor, acciones, golpes } = window.prueba;
      golpes.length = 0;
      acciones.fijarBpm(60);
      acciones.cambiarModo('todo');
      acciones.alternarCasilla('platillo', 0);
      return motor.reproducir();
    });
    await esperar(1000);
    expect(await enPagina(() => document.hidden)).toBe(false);

    await nuevaPestana('about:blank');
    await expect.poll(() => enPagina(() => document.hidden)).toBe(true);
    const desde = await enPagina(() => {
      window.prueba.medidas.mayorPausa = 0;
      return window.prueba.tiempo();
    });

    // Sin tocar la página mientras tanto, para no despertarla.
    await esperar(395_000);

    const fin = await enPagina(() => ({
      oculta: document.hidden && window.prueba.medidas.ocultaSiempre,
      mayorPausa: window.prueba.medidas.mayorPausa,
      golpes: [...window.prueba.golpes],
      estado: window.prueba.motor.leer(),
      hasta: window.prueba.tiempo(),
    }));
    console.log(
      `Oculta ${Math.round(fin.hasta - desde)} s: ${fin.golpes.length} golpes. ` +
        `Mayor pausa de un temporizador normal: ${Math.round(fin.mayorPausa)} ms.`,
    );
    expect(fin.oculta).toBe(true);
    expect(fin.hasta - desde).toBeGreaterThan(360);
    expect(fin.estado).toMatchObject({ sonando: true, fallo: false });
    const esperados = Math.floor((fin.hasta - fin.golpes[0] / 48_000) / 32) + 1;
    expect(fin.golpes.length).toBe(esperados);
    fin.golpes.forEach((golpe, i) => {
      expect(golpe - fin.golpes[0]).toBe(i * 32 * 48_000);
    });
    // Si Chrome no hubiera frenado la página, la prueba no demostraría nada.
    expect(fin.mayorPausa).toBeGreaterThan(900);
  } finally {
    await navegador.close();
  }
});
