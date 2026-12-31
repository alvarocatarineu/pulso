import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

/** Lo que se ve al cambiar la señal. `t` es la muestra que se oye en ese instante. */
interface Senal {
  t: number;
  /** Desde 1, como en la pantalla. */
  compas: number | null;
  columna: number | null;
  /** Columnas de las casillas iluminadas, sin repetir. */
  casillas: number[];
}

interface Oido {
  /** Muestra en la que empieza cada golpe que llega a los altavoces. */
  golpes: number[];
  senales: Senal[];
  contextos: number;
}

declare global {
  interface Window {
    oido: Oido;
  }
}

/** Se ejecuta antes que Pulso: pone el detector entre el motor y los altavoces. */
function escucharPagina(detector: string) {
  const oido: Oido = { golpes: [], senales: [], contextos: 0 };
  window.oido = oido;
  let ctx: AudioContext | undefined;

  window.AudioContext = class extends AudioContext {
    readonly preparado: Promise<void>;

    constructor(opciones?: AudioContextOptions) {
      super(opciones);
      ctx = this;
      oido.contextos++;
      const espia = this.createGain();
      espia.connect(this.destination);
      Object.defineProperty(this, 'destination', { value: espia });
      const url = URL.createObjectURL(new Blob([detector], { type: 'text/javascript' }));
      this.preparado = this.audioWorklet.addModule(url).then(() => {
        const nodo = new AudioWorkletNode(this, 'detector', { numberOfOutputs: 0 });
        nodo.port.onmessage = ({ data }) => {
          if (data.golpe !== undefined) oido.golpes.push(data.golpe);
        };
        espia.connect(nodo);
      });
    }

    // El motor espera a que el audio arranque: así el detector oye hasta el primer golpe.
    override async resume() {
      await this.preparado;
      return super.resume();
    }
  };

  const mirar = () => {
    const suena = document.querySelector('[data-suena]');
    const columna = document.querySelector('main span[data-activa]')?.textContent;
    const casillas = [...document.querySelectorAll<HTMLElement>('[data-casilla][data-activa]')];
    const latencia = ctx ? ctx.outputLatency || ctx.baseLatency : 0;
    oido.senales.push({
      t: ctx ? (ctx.currentTime - latencia) * 48_000 : 0,
      compas: suena?.parentElement ? [...suena.parentElement.children].indexOf(suena) + 1 : null,
      columna: columna ? Number(columna) : null,
      casillas: [...new Set(casillas.map((c) => (Number(c.dataset.casilla) % 16) + 1))],
    });
  };
  new MutationObserver(mirar).observe(document, {
    subtree: true,
    attributeFilter: ['data-activa', 'data-suena'],
  });
}

const casilla = (page: Page, sonido: string, n: number) =>
  page.getByRole('button', { name: `${sonido}, casilla ${n}`, exact: true });
const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const compas = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^Compás ${n},`) });
const titulo = (page: Page, n: number) => page.getByRole('heading', { name: `Compás ${n}` });
const deslizador = (page: Page, nombre: string) =>
  page.getByRole('slider', { name: nombre, exact: true });

const golpes = (page: Page) => page.evaluate(() => window.oido.golpes);
const senales = (page: Page) => page.evaluate(() => window.oido.senales);
/** Espera a que se apague lo que suene y empieza a apuntar de cero. */
async function deCero(page: Page) {
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.oido.golpes = [];
    window.oido.senales = [];
  });
}

async function esperarGolpes(page: Page, n: number) {
  await page.waitForFunction((total) => window.oido.golpes.length >= total, n);
}

/** Da tiempo a que se oiga algo que no debería y comprueba cuántos golpes van. */
async function siguenSiendo(page: Page, n: number) {
  await page.waitForTimeout(400);
  expect(await golpes(page)).toHaveLength(n);
}

async function fijarVelocidad(page: Page, bpm: number) {
  const campo = page.getByRole('spinbutton', { name: 'Velocidad' });
  await campo.fill(String(bpm));
  await campo.press('Enter');
}

/** Deja el compás 1 del ejemplo solo con estos platillos, que son cortos y fáciles de contar. */
async function soloPlatillos(page: Page, casillas: readonly number[]) {
  for (const n of [1, 5, 9, 13]) await casilla(page, 'Bombo', n).click();
  for (const n of [5, 13]) await casilla(page, 'Palmada', n).click();
  for (const n of [3, 7, 11, 15]) await casilla(page, 'Platillo', n).click();
  for (const n of casillas) await casilla(page, 'Platillo', n).click();
}

const MUESTRAS = 720_000;

/** En qué casilla del compás cae cada golpe, o null si no cae en ninguna. El primero, en la 1. */
const colocar = (lista: readonly number[], bpm: number) =>
  lista.map((golpe) => {
    const paso = Math.round(((golpe - lista[0]) * bpm) / MUESTRAS);
    const desvio = Math.abs(golpe - lista[0] - (paso * MUESTRAS) / bpm);
    return desvio <= 1 ? (paso % 16) + 1 : null;
  });

/** Arrastra un control por varios puntos, de 0 (izquierda) a 1 (derecha), sin soltarlo. */
async function arrastrar(page: Page, nombre: string, puntos: readonly number[]) {
  const caja = await deslizador(page, nombre).boundingBox();
  if (!caja) throw new Error(`Sin control ${nombre}`);
  const ir = (p: number, steps = 1) =>
    page.mouse.move(caja.x + caja.width * p, caja.y + caja.height / 2, { steps });
  await ir(puntos[0]);
  await page.mouse.down();
  for (const p of puntos.slice(1)) await ir(p, 8);
}

let errores: string[];

test.beforeEach(async ({ page }) => {
  errores = [];
  page.on('pageerror', (error) => errores.push(error.message));
  await page.addInitScript(
    escucharPagina,
    readFileSync(new URL('./apoyo/detector.js', import.meta.url), 'utf8'),
  );
  await page.goto('/');
  // Las teclas no esperan solas a que la pantalla esté dibujada, como sí hacen los clics.
  await expect(boton(page, 'Reproducir')).toBeVisible();
});

test.afterEach(async ({ page }) => {
  expect(errores).toEqual([]);
  // Un segundo motor abriría su propio audio.
  expect(await page.evaluate(() => window.oido.contextos)).toBe(1);
});

test('[PRD 3.1] en parado, marcar suena una vez y se ilumina; desmarcar no', async ({ page }) => {
  const c = casilla(page, 'Caja', 2);
  await c.click();
  await esperarGolpes(page, 1);
  await siguenSiendo(page, 1);
  const vistas = await senales(page);
  expect(vistas.map((s) => s.casillas)).toEqual([[2], []]);
  expect(vistas.every((s) => s.compas === null && s.columna === null)).toBe(true);

  await c.click();
  await siguenSiendo(page, 1);
  expect(await senales(page)).toHaveLength(2);

  // Deshacer y rehacer no son marcar.
  await page.keyboard.press('Control+z');
  await expect(c).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+y');
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await siguenSiendo(page, 1);

  await c.focus();
  await page.keyboard.press('Enter');
  await esperarGolpes(page, 2);
  await siguenSiendo(page, 2);
});

test('[PRD 4.4] Ctrl+Mayús+Z no hace nada', async ({ page }) => {
  const c = casilla(page, 'Caja', 2);
  await c.click();
  await page.keyboard.press('Control+Shift+Z');
  await expect(c).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+Shift+Z');
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await expect(boton(page, 'Rehacer')).toBeEnabled();
});

test('[PRD 3.2] en parado, un control suena una vez al soltarlo si ha cambiado', async ({
  page,
}) => {
  await boton(page, 'Platillo').click();
  await boton(page, 'Escuchar').click();
  await esperarGolpes(page, 1);
  await siguenSiendo(page, 1);

  await arrastrar(page, 'Tono', [0.2, 0.8, 0.5]);
  await siguenSiendo(page, 1);
  await page.mouse.up();
  await esperarGolpes(page, 2);
  await siguenSiendo(page, 2);

  // Volver al punto de partida antes de soltar no es un cambio.
  await arrastrar(page, 'Tono', [0.5, 0.9, 0.5]);
  await page.mouse.up();
  await deslizador(page, 'Brillo').focus();
  await siguenSiendo(page, 2);

  await page.keyboard.press('ArrowRight');
  await esperarGolpes(page, 3);
  await arrastrar(page, 'Velocidad, con deslizador', [0.3, 0.6]);
  await page.mouse.up();
  await siguenSiendo(page, 3);

  // Con el volumen a cero no se oye nada, tampoco al pulsar «Escuchar».
  await deslizador(page, 'Volumen').press('Home');
  await expect(deslizador(page, 'Volumen')).toHaveValue('0');
  await boton(page, 'Escuchar').click();
  await siguenSiendo(page, 3);
});

test('[PRD 3.1] [PRD 3.2] en marcha, marcar y mover controles no añaden golpes; «Escuchar» sí', async ({
  page,
}) => {
  await soloPlatillos(page, [1, 9]);
  await boton(page, 'Este compás').click();
  await fijarVelocidad(page, 180);
  await boton(page, 'Platillo').click();
  await deCero(page);
  await boton(page, 'Reproducir').click();
  await esperarGolpes(page, 2);

  await casilla(page, 'Platillo', 4).click();
  await arrastrar(page, 'Tono', [0.3, 0.7]);
  await page.mouse.up();
  await esperarGolpes(page, 8);
  const sitios = colocar(await golpes(page), 180);
  // Nada fuera de las casillas marcadas, y la nueva se oye en cuanto le toca.
  expect(sitios.filter((n) => n !== 1 && n !== 4 && n !== 9)).toEqual([]);
  expect(sitios.slice(-3).sort()).toEqual([1, 4, 9]);

  // En el hueco entre la casilla 9 y el final no toca ningún golpe del ritmo.
  await page.waitForFunction(
    () => document.querySelector('main span[data-activa]')?.textContent === '11',
  );
  const antes = (await golpes(page)).length;
  await boton(page, 'Escuchar').click();
  await esperarGolpes(page, antes + 4);
  const despues = colocar(await golpes(page), 180).slice(antes);
  expect(despues.filter((n) => n !== 1 && n !== 4 && n !== 9)).toHaveLength(1);
});

test('[PRD 3.3] la columna y el mapa avanzan con lo que se oye y la vista no salta', async ({
  page,
}) => {
  await compas(page, 3).click();
  await boton(page, 'Reproducir').click();
  await page.waitForFunction(
    () => document.querySelector('main span[data-activa]')?.textContent === '5',
  );
  await page.screenshot({ path: 'test-results/pantalla-sonando.png' });
  await expect(compas(page, 3)).toContainText('Abierto, suena');
  await expect(compas(page, 4)).toContainText('Suena');
  await expect(titulo(page, 3)).toBeVisible();
  await expect(compas(page, 3)).toHaveAttribute('aria-current', 'true');

  const vistas = await senales(page);
  const [primero] = await golpes(page);
  // Las 16 columnas del compás abierto, y ninguna cuando suena el siguiente.
  expect(vistas.map((s) => s.columna)).toEqual([
    ...Array.from({ length: 16 }, (_, i) => i + 1),
    null,
  ]);
  expect(vistas.map((s) => s.compas)).toEqual([...Array(16).fill(3), 4]);
  vistas.forEach(({ t, columna, casillas }, i) => {
    expect(casillas).toEqual(columna ? [columna] : []);
    // A 120 BPM una casilla dura 6.000 muestras: la señal llega sin adelantarse y antes de la mitad.
    const retraso = t - primero - i * 6000;
    expect(retraso).toBeGreaterThan(-200);
    expect(retraso).toBeLessThan(3000);
  });
});

test('[PRD 3.3] «Este compás»: el que se abre entra al acabar el actual', async ({ page }) => {
  await boton(page, 'Este compás').click();
  await fijarVelocidad(page, 180);
  await boton(page, 'Reproducir').click();
  await expect(compas(page, 1)).toContainText('Abierto, suena');
  await compas(page, 5).click();
  await expect(titulo(page, 5)).toBeVisible();
  await expect(compas(page, 1)).toContainText('Suena');
  await expect(compas(page, 5)).toContainText('Abierto, suena');
  const entrada = (await senales(page)).find((s) => s.compas === 5) as Senal;
  const [primero] = await golpes(page);
  expect(entrada.columna).toBe(1);
  expect(Math.abs(entrada.t - primero - 64_000)).toBeLessThan(2500);

  // Repite el mismo hasta que se elige «Todo el ritmo», sin parar.
  await page.waitForTimeout(1500);
  await expect(compas(page, 5)).toContainText('Abierto, suena');
  await boton(page, 'Todo el ritmo').click();
  await expect(compas(page, 6)).toContainText('Suena');
  await expect(titulo(page, 5)).toBeVisible();
  await expect(boton(page, 'Parar')).toBeVisible();
  const orden = (await senales(page)).map((s) => s.compas);
  expect(orden.filter((n, i) => n !== orden[i - 1])).toEqual([1, 5, 6]);
});

test('[PRD 3.3] cambiar la velocidad no para, repite ni salta golpes', async ({ page }) => {
  await soloPlatillos(page, [1, 5, 9, 13]);
  await boton(page, 'Este compás').click();
  await deCero(page);
  await boton(page, 'Reproducir').click();
  await esperarGolpes(page, 3);
  await fijarVelocidad(page, 180);
  await esperarGolpes(page, 9);
  const lista = await golpes(page);
  const huecos = lista.slice(1).map((g, i) => g - lista[i]);
  // De 24.000 muestras entre golpes a 16.000, con uno a caballo entre las dos velocidades.
  const lentos = huecos.filter((h) => Math.abs(h - 24_000) <= 1).length;
  const rapidos = huecos.filter((h) => Math.abs(h - 16_000) <= 1).length;
  expect(lentos).toBeGreaterThanOrEqual(2);
  expect(rapidos).toBeGreaterThanOrEqual(3);
  expect(huecos.length - lentos - rapidos).toBeLessThanOrEqual(1);
  for (const h of huecos) expect(h).toBeGreaterThanOrEqual(15_999);
  for (const h of huecos) expect(h).toBeLessThanOrEqual(24_001);
});

test('[PRD 3.3] [PRD 4.4] el espacio reproduce y para', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
  await esperarGolpes(page, 2);
  await page.keyboard.press('Space');
  await expect(boton(page, 'Reproducir')).toBeVisible();
  await expect(page.locator('[data-suena], main [data-activa]')).toHaveCount(0);
  await deCero(page);
  await siguenSiendo(page, 0);
});

test('[PRD 3.3] componer y mover controles mientras suena no pierde golpes', async ({ page }) => {
  const IMPARES = [1, 3, 5, 7, 9, 11, 13, 15];
  await soloPlatillos(page, IMPARES);
  await boton(page, 'Este compás').click();
  // Cortos, para que entre golpe y golpe haya silencio y se puedan contar.
  for (const sonido of ['Bombo', 'Caja', 'Palmada']) {
    await boton(page, sonido).click();
    await deslizador(page, 'Duración').press('Home');
  }
  await deCero(page);
  await boton(page, 'Reproducir').click();
  await esperarGolpes(page, 1);

  // Los otros sonidos se marcan donde ya hay platillo: ningún golpe debe faltar ni moverse.
  for (const [i, sonido] of (['Bombo', 'Caja', 'Palmada', 'Platillo'] as const).entries()) {
    await boton(page, sonido).click();
    if (sonido !== 'Platillo') {
      for (const n of IMPARES) await casilla(page, sonido, n).click();
    }
    await arrastrar(page, 'Tono', [0.2, 0.9, 0.4]);
    await page.mouse.up();
    await arrastrar(page, 'Brillo', [0.8, 0.1, 0.6]);
    await page.mouse.up();
    await esperarGolpes(page, (i + 1) * 5);
  }
  const lista = await golpes(page);
  expect(lista.length).toBeGreaterThanOrEqual(20);
  lista.forEach((golpe, i) => {
    expect(Math.abs(golpe - lista[0] - i * 12_000)).toBeLessThanOrEqual(1);
  });
  await expect(boton(page, 'Parar')).toBeVisible();
});
