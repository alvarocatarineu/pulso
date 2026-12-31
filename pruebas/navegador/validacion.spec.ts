// Ensayo de las pruebas del apartado 8 del PRD, de principio a fin sobre la versión final.
// La 8.5 está completa en guardar.spec.ts y la 8.6 en copia.spec.ts: aquí no se repiten.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium, expect, type Page, test } from '@playwright/test';
import { CABECERA, MUESTRAS } from '../muestras/ritmos.ts';

// En Linux sin configuración regional, Chrome llama «download» a un archivo con tildes.
test.use({ launchOptions: { env: { ...process.env, LANG: 'C.UTF-8' } as Record<string, string> } });

interface Cambio {
  compas: number;
  /** Muestra que se oía cuando el mapa cambió. */
  t: number;
}

interface Ensayo {
  /** Muestra en la que empieza cada golpe (lo que anota apoyo/detector.js). */
  golpes: number[];
  pico: number;
  /** El audio tal como sale hacia los altavoces, en bloques de 128 muestras seguidos. */
  bloques: Float32Array[];
  mapa: Cambio[];
  ocultaSiempre: boolean;
  mayorPausa: number;
  ahora(): number;
}

declare global {
  interface Window {
    ensayo: Ensayo;
  }
}

// Manda todos los bloques, también los de silencio, y se colocan por orden de llegada:
// `currentFrame` a veces llega repetido y descolocaría un bloque entero.
const GRABADORA = `
class Grabadora extends AudioWorkletProcessor {
  process([entrada]) {
    this.port.postMessage(entrada[0] ? entrada[0].slice() : new Float32Array(128));
    return true;
  }
}
registerProcessor('grabadora', Grabadora);
`;

const FUENTES = {
  detector: readFileSync(new URL('./apoyo/detector.js', import.meta.url), 'utf8'),
  grabadora: GRABADORA,
};

/** Se ejecuta antes que Pulso: pone el detector y una grabadora entre el motor y los altavoces. */
function escucharPagina({ detector, grabadora }: { detector: string; grabadora?: string }) {
  let ctx: AudioContext | undefined;
  const ensayo: Ensayo = {
    golpes: [],
    pico: 0,
    bloques: [],
    mapa: [],
    ocultaSiempre: true,
    mayorPausa: 0,
    ahora: () =>
      ctx ? (ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0)) * 48_000 : 0,
  };
  window.ensayo = ensayo;

  window.AudioContext = class extends AudioContext {
    readonly preparado: Promise<void>;

    constructor(opciones?: AudioContextOptions) {
      super(opciones);
      ctx = this;
      const espia = this.createGain();
      espia.connect(this.destination);
      Object.defineProperty(this, 'destination', { value: espia });
      const cargar = (codigo: string) =>
        this.audioWorklet.addModule(
          URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' })),
        );
      this.preparado = cargar(detector).then(async () => {
        const oye = new AudioWorkletNode(this, 'detector', { numberOfOutputs: 0 });
        oye.port.onmessage = ({ data }) => {
          if (data.golpe !== undefined) ensayo.golpes.push(data.golpe);
          if (data.pico !== undefined) ensayo.pico = data.pico;
        };
        espia.connect(oye);
        if (!grabadora) return;
        await cargar(grabadora);
        const graba = new AudioWorkletNode(this, 'grabadora', { numberOfOutputs: 0 });
        graba.port.onmessage = ({ data }) => ensayo.bloques.push(data);
        espia.connect(graba);
      });
    }

    override async resume() {
      await this.preparado;
      return super.resume();
    }
  };

  let antes = 0;
  new MutationObserver(() => {
    const suena = document.querySelector('[data-suena]');
    const compas = suena?.parentElement ? [...suena.parentElement.children].indexOf(suena) + 1 : 0;
    if (compas === antes) return;
    antes = compas;
    ensayo.mapa.push({ compas, t: ensayo.ahora() });
  }).observe(document, { subtree: true, attributeFilter: ['data-suena'] });
}

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const casilla = (page: Page, sonido: string, n: number) => boton(page, `${sonido}, casilla ${n}`);
const compas = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^Compás ${n},`) });
const nombre = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });
const deslizador = (page: Page, control: string) =>
  page.getByRole('slider', { name: control, exact: true });
const copiar = (page: Page) => page.getByRole('dialog', { name: 'Copiar compás' });
const destino = (page: Page, n: number) =>
  copiar(page).getByRole('button', { name: new RegExp(`^${n}`) });
const descarga = (page: Page) => page.getByRole('dialog', { name: 'Descargar audio' });

const golpes = (page: Page) => page.evaluate(() => window.ensayo.golpes);
const olvidar = (page: Page) =>
  page.evaluate(() => {
    window.ensayo.golpes = [];
    window.ensayo.bloques = [];
    window.ensayo.mapa = [];
    window.ensayo.pico = 0;
  });

/** Lo grabado, desde la primera muestra distinta de cero hasta la última. */
async function grabado(page: Page): Promise<Float32Array> {
  const texto = await page.evaluate(() => {
    const { bloques } = window.ensayo;
    if (bloques.length === 0) return '';
    const todo = new Float32Array(bloques.length * 128);
    for (let i = 0; i < bloques.length; i++) todo.set(bloques[i], i * 128);
    let desde = 0;
    let hasta = todo.length;
    while (desde < hasta && todo[desde] === 0) desde++;
    while (hasta > desde && todo[hasta - 1] === 0) hasta--;
    const bytes = new Uint8Array(todo.slice(desde, hasta).buffer);
    let binario = '';
    for (let i = 0; i < bytes.length; i += 32_768) {
      binario += String.fromCharCode(...bytes.subarray(i, i + 32_768));
    }
    return btoa(binario);
  });
  const bytes = Buffer.from(texto, 'base64');
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
}

/** Comprueba que los golpes caen exactamente en esas casillas (contadas desde el primero). */
function enSuSitio(lista: readonly number[], casillas: readonly number[], bpm = 120) {
  expect(lista.length).toBeGreaterThanOrEqual(casillas.length);
  casillas.forEach((paso, i) => {
    const esperado = ((paso - casillas[0]) * 720_000) / bpm;
    expect(Math.abs(lista[i] - lista[0] - esperado), `golpe ${i + 1}`).toBeLessThanOrEqual(1);
  });
}

async function descargarWav(page: Page, veces: 1 | 2 | 4) {
  await boton(page, 'Descargar audio').click();
  await descarga(page)
    .getByRole('button', { name: new RegExp(`^${veces} v`) })
    .click();
  const [archivo] = await Promise.all([
    page.waitForEvent('download'),
    descarga(page).getByRole('button', { name: 'Descargar', exact: true }).click(),
  ]);
  return {
    nombre: archivo.suggestedFilename(),
    datos: await readFile(await archivo.path()),
    archivo,
  };
}

/** El canal izquierdo del WAV, comprobando de paso que el derecho es igual. */
function canal(wav: Buffer): Float32Array {
  const salida = new Float32Array((wav.length - 44) / 4);
  let distintos = 0;
  for (let n = 0; n < salida.length; n++) {
    const izquierdo = wav.readInt16LE(44 + n * 4);
    if (izquierdo !== wav.readInt16LE(46 + n * 4)) distintos++;
    salida[n] = izquierdo / 32768;
  }
  expect(distintos).toBe(0);
  return salida;
}

test.beforeEach(async ({ page }, info) => {
  // La 8.4 abre su propio navegador.
  if (info.title.includes('8.4')) return;
  await page.addInitScript(escucharPagina, FUENTES);
});

async function abrirPulso(page: Page) {
  await page.goto('/');
  await expect(boton(page, 'Reproducir')).toBeVisible();
}

test('[PRD 8.1] en un navegador limpio, abrir y pulsar reproducir: suena el ejemplo', async ({
  page,
}) => {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await abrirPulso(page);
  await expect(nombre(page)).toHaveValue('Ritmo de ejemplo');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  for (let n = 1; n <= 8; n++) await expect(compas(page, n)).toHaveAccessibleName(/con golpes$/);

  await boton(page, 'Reproducir').click();
  // Dos compases y pico, contados desde que suena: abrir el audio puede llevar un segundo.
  await expect
    .poll(() => page.evaluate(() => window.ensayo.mapa.length), { timeout: 15_000 })
    .toBe(3);
  await page.waitForTimeout(500);
  const { pico, mapa, primero } = await page.evaluate(() => ({
    pico: window.ensayo.pico,
    mapa: window.ensayo.mapa,
    primero: window.ensayo.golpes[0],
  }));
  expect(primero).toBeDefined();
  expect(pico).toBeGreaterThan(0.1);
  expect(mapa.map((c) => c.compas)).toEqual([1, 2, 3]);
  const audio = await grabado(page);
  expect(audio.length).toBeGreaterThan(4 * 48_000);
  // El compás 2 suena exactamente igual que el 1.
  let diferencia = 0;
  for (let n = 0; n < 90_000; n++) {
    diferencia = Math.max(diferencia, Math.abs(audio[n] - audio[96_000 + n]));
  }
  expect(diferencia).toBeLessThan(1e-4);
  expect(errores).toEqual([]);
});

test('[PRD 8.2] componer ocho compases copiando y retocando; vaciar, deshacer, rehacer, espacio', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await abrirPulso(page);
  await boton(page, 'Mis ritmos').click();
  await boton(page, 'Nuevo ritmo').click();
  await expect(nombre(page)).toHaveValue('Ritmo 1');
  await expect(boton(page, 'Este compás')).toHaveAttribute('aria-pressed', 'true');

  // Platillo en la casilla 1 del primer compás, y a sonar con la barra espaciadora.
  await casilla(page, 'Platillo', 1).click();
  await page.waitForTimeout(600);
  await olvidar(page);
  const pulsado = await page.evaluate(() => window.ensayo.ahora());
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
  await page.waitForTimeout(4600);
  const solo = await golpes(page);
  // Sin esperar a los siete compases vacíos: empieza ya y se repite cada 2 s.
  expect((solo[0] - pulsado) / 48_000).toBeLessThan(0.5);
  enSuSitio(solo, [0, 16, 32]);
  await page.keyboard.press('Space');
  await expect(boton(page, 'Reproducir')).toBeVisible();

  // Copiar en los siete de una vez y retocar cada uno con un golpe propio.
  await boton(page, 'Copiar en…').click();
  for (let n = 2; n <= 8; n++) {
    await expect(destino(page, n)).toHaveAttribute('aria-pressed', 'true');
  }
  await copiar(page).getByRole('button', { name: 'Copiar', exact: true }).click();
  for (let n = 1; n <= 8; n++) await expect(compas(page, n)).toHaveAccessibleName(/con golpes$/);
  for (let n = 2; n <= 8; n++) {
    await compas(page, n).click();
    await casilla(page, 'Platillo', 9).click();
  }
  // Copiar el 2 en varios que ya tienen golpes, y retocar uno.
  await compas(page, 2).click();
  await casilla(page, 'Platillo', 13).click();
  await boton(page, 'Copiar en…').click();
  for (const n of [4, 6]) await destino(page, n).click();
  await expect(copiar(page)).toContainText('Se sustituirá lo que hay en: 4, 6.');
  await copiar(page).getByRole('button', { name: 'Copiar', exact: true }).click();
  await compas(page, 8).click();
  await casilla(page, 'Platillo', 5).click();

  const platillo = [[1], [1, 9, 13], [1, 9], [1, 9, 13], [1, 9], [1, 9, 13], [1, 9], [1, 5, 9]];
  const composicion = platillo.flatMap((c, i) => c.map((x) => i * 16 + x - 1));
  await boton(page, 'Todo el ritmo').click();
  await compas(page, 1).click();
  await page.waitForTimeout(600);
  await olvidar(page);
  await page.keyboard.press('Space');
  await page.waitForTimeout(16_600);
  const vuelta = await golpes(page);
  enSuSitio(vuelta, [...composicion, 128]);
  await page.keyboard.press('Space');
  await expect(boton(page, 'Reproducir')).toBeVisible();

  // Vaciar un compás y el ritmo entero; deshacer y rehacer con botones y teclado.
  const mapa = async (llenos: number[]) => {
    for (let n = 1; n <= 8; n++) {
      await expect(compas(page, n)).toHaveAccessibleName(
        new RegExp(`${llenos.includes(n) ? 'con golpes' : 'vacío'}$`),
      );
    }
  };
  const todos = [1, 2, 3, 4, 5, 6, 7, 8];
  await compas(page, 3).click();
  await boton(page, 'Vaciar').click();
  await boton(page, 'Solo el compás 3').click();
  await mapa([1, 2, 4, 5, 6, 7, 8]);
  await boton(page, 'Vaciar').click();
  await page
    .getByRole('dialog', { name: 'Vaciar' })
    .getByRole('button', { name: 'Todo el ritmo' })
    .click();
  await mapa([]);
  await boton(page, 'Deshacer').click();
  await mapa([1, 2, 4, 5, 6, 7, 8]);
  await page.keyboard.press('Control+z');
  await mapa(todos);
  await boton(page, 'Rehacer').click();
  await mapa([1, 2, 4, 5, 6, 7, 8]);
  await page.keyboard.press('Control+y');
  await mapa([]);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await mapa(todos);
});

const SONIDOS = ['Bombo', 'Caja', 'Platillo', 'Palmada'] as const;
const CONTROLES = ['Tono', 'Duración', 'Brillo', 'Volumen'] as const;

/** Pulsa «Escuchar» (o hace lo que se le diga) y devuelve el golpe que ha salido. */
async function golpeDe(page: Page, accion?: () => Promise<void>): Promise<Float32Array> {
  await page.waitForTimeout(1700);
  await olvidar(page);
  await (accion ? accion() : boton(page, 'Escuchar').click());
  await page.waitForTimeout(1700);
  return grabado(page);
}

function medir(x: Float32Array) {
  let pico = 0;
  let energia = 0;
  let cambio = 0;
  for (let n = 0; n < x.length; n++) {
    pico = Math.max(pico, Math.abs(x[n]));
    energia += x[n] ** 2;
    if (n > 0) cambio += (x[n] - x[n - 1]) ** 2;
  }
  // `agudo` crece cuanto más deprisa oscila la señal.
  return { largo: x.length, pico, agudo: Math.sqrt(cambio / energia) };
}

/** El mismo golpe, admitiendo una o dos muestras de diferencia en dónde empieza la señal. */
const iguales = (a: Float32Array, b: Float32Array) =>
  Math.abs(a.length - b.length) <= 2 &&
  [-2, -1, 0, 1, 2].some((salto) =>
    a.every((v, i) => i + salto < 0 || i + salto >= b.length || Math.abs(v - b[i + salto]) < 1e-4),
  );

test('[PRD 8.3] los 4 controles cambian el audio de los 4 sonidos y cada ritmo guarda los suyos', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await abrirPulso(page);
  // El primer sonido abre el audio y la grabadora puede perderse su principio: no se compara.
  await golpeDe(page);
  const tabla: string[] = [];
  for (const sonido of SONIDOS) {
    await boton(page, sonido).click();
    const inicial = await golpeDe(page);
    expect(inicial.length, sonido).toBeGreaterThan(500);
    for (const control of CONTROLES) {
      const mando = deslizador(page, control);
      const en = async (valor: number) => {
        await mando.fill(String(valor));
        // Al soltar el control, el sonido se oye solo.
        return golpeDe(page, () => mando.blur());
      };
      const bajo = medir(await en(10));
      const alto = medir(await en(90));
      const [de, a] = {
        Tono: [bajo.agudo, alto.agudo],
        Duración: [bajo.largo, alto.largo],
        Brillo: [bajo.agudo, alto.agudo],
        Volumen: [bajo.pico, alto.pico],
      }[control];
      tabla.push(`${sonido} ${control}: ${de.toPrecision(3)} -> ${a.toPrecision(3)}`);
      expect(a, `${sonido}, ${control}`).toBeGreaterThan(de * 1.1);
      await boton(page, 'Restablecer').click();
    }
    expect(iguales(await golpeDe(page), inicial), `${sonido} restablecido`).toBe(true);
  }
  console.log(tabla.join('\n'));

  // Un sonido propio en el ejemplo; un ritmo nuevo no lo hereda ni lo altera.
  await boton(page, 'Bombo').click();
  const deSerie = await golpeDe(page);
  await deslizador(page, 'Tono').fill('80');
  await deslizador(page, 'Tono').blur();
  const propio = await golpeDe(page);
  expect(iguales(propio, deSerie)).toBe(false);

  await boton(page, 'Mis ritmos').click();
  await boton(page, 'Nuevo ritmo').click();
  await expect(deslizador(page, 'Tono')).toHaveValue('20');
  expect(iguales(await golpeDe(page), deSerie)).toBe(true);
  await deslizador(page, 'Volumen').fill('40');
  await deslizador(page, 'Volumen').blur();

  await boton(page, 'Mis ritmos').click();
  await page.getByRole('button', { name: /^Ritmo de ejemplo/ }).click();
  await expect(deslizador(page, 'Tono')).toHaveValue('80');
  await expect(deslizador(page, 'Volumen')).toHaveValue('85');
  expect(iguales(await golpeDe(page), propio)).toBe(true);

  // Un ritmo nuevo con los sonidos de otro: duplicar, vaciar y componer.
  await boton(page, 'Mis ritmos').click();
  await boton(page, 'Duplicar Ritmo de ejemplo').click();
  await expect(nombre(page)).toHaveValue('Ritmo de ejemplo (2)');
  await boton(page, 'Vaciar').click();
  await page
    .getByRole('dialog', { name: 'Vaciar' })
    .getByRole('button', { name: 'Todo el ritmo' })
    .click();
  await casilla(page, 'Bombo', 3).click();
  await expect(deslizador(page, 'Tono')).toHaveValue('80');
  expect(iguales(await golpeDe(page), propio)).toBe(true);
});

test('[PRD 8.7] «Cabecera» a 1, 2 y 4 veces: nombre, duración y las mismas muestras que suenan', async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await page.addInitScript(
    (texto) => {
      if (!localStorage.getItem('pulso')) localStorage.setItem('pulso', texto);
    },
    JSON.stringify({ version: 1, actual: CABECERA.id, ritmos: MUESTRAS }),
  );
  await abrirPulso(page);
  await expect(nombre(page)).toHaveValue('Cabecera');
  await boton(page, 'Reproducir').click();
  // Dos vueltas enteras: así entra también la unión entre una y otra.
  await page.waitForTimeout(33_000);
  const sonado = await grabado(page);
  await boton(page, 'Parar').click();
  expect(sonado.length).toBeGreaterThan(32 * 48_000);

  for (const [veces, segundos] of [
    [1, 16],
    [2, 32],
    [4, 64],
  ] as const) {
    const wav = await descargarWav(page, veces);
    expect(wav.nombre).toBe('Cabecera.wav');
    await wav.archivo.saveAs(info.outputPath(`Cabecera-${veces}.wav`));
    expect(wav.datos.length).toBe(44 + segundos * 48_000 * 4);
    const archivo = canal(wav.datos);
    // La grabación empieza en la primera muestra con señal; el archivo, igual.
    const salto = archivo.findIndex((v) => v !== 0);
    // Se deja fuera el apagado final (15 ms).
    const comparadas = Math.min(archivo.length - 720, salto + sonado.length) - salto;
    expect(comparadas).toBeGreaterThan((Math.min(segundos, 32) - 1) * 48_000);
    let mejor = 0;
    for (let n = 0; n < comparadas; n++) {
      mejor = Math.max(mejor, Math.abs(archivo[salto + n] - sonado[n]));
    }
    console.log(
      `${veces}x: ${comparadas} muestras comparadas, diferencia máxima ${(mejor * 32768).toFixed(2)} de 32768`,
    );
    // Lo que se pierde al redondear a 16 bits, y nada más.
    expect(mejor * 32768).toBeLessThanOrEqual(1);
  }
});

test('[PRD 8.8] un ritmo desde cero hasta el archivo descargado (sin la parte de Google Vids)', async ({
  page,
}) => {
  const desde = Date.now();
  let pasos = 0;
  const pulsar = async (objetivo: ReturnType<typeof boton>) => {
    await objetivo.click();
    pasos++;
  };
  await abrirPulso(page);
  await pulsar(boton(page, 'Mis ritmos'));
  await pulsar(boton(page, 'Nuevo ritmo'));
  for (const [sonido, casillas] of [
    ['Bombo', [1, 9]],
    ['Caja', [5, 13]],
    ['Platillo', [1, 3, 5, 7, 9, 11, 13, 15]],
  ] as const) {
    for (const n of casillas) await pulsar(casilla(page, sonido, n));
  }
  await pulsar(boton(page, 'Reproducir'));
  await pulsar(boton(page, 'Copiar en…'));
  await pulsar(copiar(page).getByRole('button', { name: 'Copiar', exact: true }));
  await pulsar(boton(page, 'Todo el ritmo'));
  await pulsar(boton(page, 'Parar'));
  await pulsar(boton(page, 'Descargar audio'));
  const [archivo] = await Promise.all([
    page.waitForEvent('download'),
    pulsar(descarga(page).getByRole('button', { name: 'Descargar', exact: true })),
  ]);
  expect(archivo.suggestedFilename()).toBe('Ritmo 1.wav');
  const wav = await readFile(await archivo.path());
  expect(wav.length).toBe(44 + 16 * 48_000 * 4);
  const muestras = canal(wav);
  // Los ocho compases llevan sonido.
  for (let n = 0; n < 8; n++) {
    expect(muestras.subarray(n * 96_000, (n + 1) * 96_000).some((v) => Math.abs(v) > 0.05)).toBe(
      true,
    );
  }
  await expect(page.getByRole('status').filter({ hasText: 'Audio descargado' })).toBeVisible();
  console.log(`Pasos: ${pasos} pulsaciones. Tiempo automático: ${(Date.now() - desde) / 1000} s.`);
});

// Chrome y Edge pueden probarse a la vez, cada uno con su puerto. motor.spec.ts usa el 9333.
const PUERTO_CDP = 9533 + Number(process.env.TEST_PARALLEL_INDEX ?? 0);

/**
 * Habla directamente con una pestaña. Playwright hace creer a sus páginas que siempre están a la
 * vista, y así nunca quedarían ocultas de verdad (ver motor.spec.ts).
 */
async function pestana() {
  const respuesta = await fetch(`http://127.0.0.1:${PUERTO_CDP}/json/new?about:blank`, {
    method: 'PUT',
  });
  const { webSocketDebuggerUrl } = await respuesta.json();
  const canalCdp = new WebSocket(webSocketDebuggerUrl);
  await new Promise((listo) => canalCdp.addEventListener('open', listo, { once: true }));
  let id = 0;
  const enviar = async (method: string, params: object = {}) => {
    const mio = ++id;
    const llega = new Promise<string>((listo) => {
      const oir = ({ data }: MessageEvent<string>) => {
        if (JSON.parse(data).id !== mio) return;
        canalCdp.removeEventListener('message', oir);
        listo(data);
      };
      canalCdp.addEventListener('message', oir);
    });
    canalCdp.send(JSON.stringify({ id: mio, method, params }));
    const { result, error } = JSON.parse(await llega);
    if (error || result.exceptionDetails) throw new Error(JSON.stringify(error ?? result));
    return result;
  };
  const evaluar = async <T>(expression: string): Promise<T> => {
    const opciones = { expression, awaitPromise: true, returnByValue: true, userGesture: true };
    return (await enviar('Runtime.evaluate', opciones)).result.value;
  };
  return { enviar, evaluar };
}

const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

const pulsarTexto = (texto: string) =>
  `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '${texto}').click()`;

// Necesita ventana de verdad. Con PULSO_LARGAS=1 (en un Linux sin pantalla, además, con xvfb-run).
test('[PRD 8.4] 5 minutos de bucle sin huecos, parte a la vista y parte en otra pestaña @larga', async ({
  channel,
  baseURL,
}) => {
  test.setTimeout(8 * 60_000);
  // Ocho compases con un platillo en cada pulso: un golpe cada medio segundo, fácil de contar.
  const compasPulsos = { bombo: [], caja: [], platillo: [0, 4, 8, 12], palmada: [] };
  const ritmo = {
    ...CABECERA,
    nombre: 'Bucle',
    compases: Array.from({ length: 8 }, () => compasPulsos),
  };
  const guardado = JSON.stringify({ version: 1, actual: ritmo.id, ritmos: [ritmo] });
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
    const { enviar, evaluar } = await pestana();
    await enviar('Page.enable');
    await enviar('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('pulso', ${JSON.stringify(guardado)});
        (${escucharPagina})(${JSON.stringify({ detector: FUENTES.detector })});`,
    });
    await enviar('Page.navigate', { url: baseURL });
    await expect.poll(() => evaluar(`!!document.querySelector('[data-casilla]')`)).toBe(true);
    await evaluar(pulsarTexto('Reproducir'));
    await esperar(90_000);
    expect(await evaluar('document.hidden')).toBe(false);
    const visibles = await evaluar<number>('window.ensayo.golpes.length');

    await pestana();
    await expect.poll(() => evaluar('document.hidden')).toBe(true);
    await evaluar(`(() => {
      const o = window.ensayo;
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) o.ocultaSiempre = false;
      });
      let ultima = performance.now();
      setInterval(() => {
        const ahora = performance.now();
        o.mayorPausa = Math.max(o.mayorPausa, ahora - ultima);
        ultima = ahora;
      }, 100);
    })()`);
    // Sin tocar la página mientras tanto, para no despertarla.
    await esperar(225_000);

    const fin = await evaluar<{
      oculta: boolean;
      mayorPausa: number;
      golpes: number[];
      mapa: Cambio[];
      ahora: number;
    }>(`(() => {
      const o = window.ensayo;
      return { oculta: document.hidden && o.ocultaSiempre, mayorPausa: o.mayorPausa,
        golpes: o.golpes, mapa: o.mapa, ahora: o.ahora() };
    })()`);
    const huecos = fin.golpes.slice(1).map((g, i) => g - fin.golpes[i]);
    const segundos = (fin.golpes[fin.golpes.length - 1] - fin.golpes[0]) / 48_000;
    // Cuánto se aparta cada cambio del mapa del momento en que empieza a oírse su compás.
    const desvios = fin.mapa.map((c, i) => (c.t - fin.golpes[0] - i * 96_000) / 48_000);
    console.log(
      `${segundos} s seguidos (${visibles} golpes a la vista, ${fin.golpes.length} en total); ` +
        `hueco entre golpes: ${Math.min(...huecos)} a ${Math.max(...huecos)} muestras; ` +
        `${fin.mapa.length} cambios de compás en el mapa, desvío ${Math.min(...desvios).toFixed(3)} ` +
        `a ${Math.max(...desvios).toFixed(3)} s; mayor pausa de un temporizador oculto: ` +
        `${Math.round(fin.mayorPausa)} ms.`,
    );
    expect(fin.oculta).toBe(true);
    expect(segundos).toBeGreaterThan(300);
    expect(huecos.filter((h) => Math.abs(h - 24_000) > 1)).toEqual([]);
    // Sigue sonando en el momento de mirar.
    expect((fin.ahora - fin.golpes[fin.golpes.length - 1]) / 48_000).toBeLessThan(1);
    expect(fin.mapa.map((c) => c.compas)).toEqual(fin.mapa.map((_, i) => (i % 8) + 1));
    expect(fin.mapa.length).toBeGreaterThan(150);
    expect(Math.max(...desvios.map(Math.abs))).toBeLessThan(0.25);

    // Y se puede repetir solo el compás que se edita.
    await enviar('Page.bringToFront');
    await evaluar(pulsarTexto('Este compás'));
    await esperar(5000);
    const antes = await evaluar<[number, number]>(
      '[window.ensayo.mapa.length, window.ensayo.golpes.length]',
    );
    await esperar(6000);
    const despues = await evaluar<[number, number]>(
      '[window.ensayo.mapa.length, window.ensayo.golpes.length]',
    );
    expect(despues[0]).toBe(antes[0]);
    expect(despues[1]).toBeGreaterThanOrEqual(antes[1] + 11);
    expect(await evaluar('window.ensayo.mapa.at(-1).compas')).toBe(1);
  } finally {
    await navegador.close();
  }
});
