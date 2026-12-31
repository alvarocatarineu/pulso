import { describe, expect, test } from 'vitest';
import { crearMotor } from '../../src/audio/motor.ts';
import { CORTE, CURVA_CORTE, FRECUENCIA, generarGolpe } from '../../src/audio/sonidos.ts';
import {
  crearWav,
  mezclar,
  nombreArchivo,
  nombreBase,
  type Repeticiones,
} from '../../src/audio/wav.ts';
import { crearAlmacen } from '../../src/estado/almacen.ts';
import { type Compas, type Ritmo, SONIDOS, type SonidoId } from '../../src/estado/tipos.ts';
import { CABECERA, CAMARA_RAPIDA, CREDITOS, MUESTRAS, RECETA } from '../muestras/ritmos.ts';

/** Muestras de una casilla a 1 BPM, escritas aparte para no copiar el cálculo del código. */
const A_1_BPM = 720_000;
const VACIO: Compas = { bombo: [], caja: [], platillo: [], palmada: [] };
const TODAS = Array.from({ length: 16 }, (_, i) => i);
const LLENO: Compas = { bombo: TODAS, caja: TODAS, platillo: TODAS, palmada: TODAS };

const conCompases = (ritmo: Ritmo, compases: Partial<Record<number, Partial<Compas>>>): Ritmo => ({
  ...ritmo,
  compases: ritmo.compases.map((_, i) => ({ ...VACIO, ...compases[i] })),
});

const conVolumen = (ritmo: Ritmo, volumen: number): Ritmo => ({
  ...ritmo,
  sonidos: {
    bombo: { ...ritmo.sonidos.bombo, volumen },
    caja: { ...ritmo.sonidos.caja, volumen },
    platillo: { ...ritmo.sonidos.platillo, volumen },
    palmada: { ...ritmo.sonidos.palmada, volumen },
  },
});

const LLENO_AL_MAXIMO: Ritmo = conVolumen(
  { ...CABECERA, compases: CABECERA.compases.map(() => LLENO) },
  100,
);

function pico(x: ArrayLike<number>, desde = 0, hasta = x.length): number {
  let maximo = 0;
  for (let n = desde; n < hasta; n++) maximo = Math.max(maximo, Math.abs(x[n]));
  return maximo;
}

/** Mayor diferencia entre dos listas. Con `toEqual`, millones de muestras tardarían demasiado. */
function diferencia(a: Float32Array, b: Float32Array, hasta = a.length): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let maxima = 0;
  for (let n = 0; n < hasta; n++) maxima = Math.max(maxima, Math.abs(a[n] - b[n]));
  return maxima;
}

const muestras16 = (wav: Uint8Array<ArrayBuffer>) => new Int16Array(wav.buffer, 44);

describe('Archivo', () => {
  test('[PRD 3.5] la cabecera dice WAV estéreo, 48 kHz y 16 bits', () => {
    const wav = crearWav(CABECERA, 1);
    // 16 s × 48000 × 4 bytes = 3 072 000 (0x2EE000); el tamaño RIFF son 36 bytes más.
    // biome-ignore format: una línea por campo se compara mejor con la especificación
    expect([...wav.subarray(0, 44)]).toEqual([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0xe0, 0x2e, 0x00, // 3 072 036
      0x57, 0x41, 0x56, 0x45, // WAVE
      0x66, 0x6d, 0x74, 0x20, // «fmt »
      0x10, 0x00, 0x00, 0x00, // 16
      0x01, 0x00,             // PCM
      0x02, 0x00,             // 2 canales
      0x80, 0xbb, 0x00, 0x00, // 48 000
      0x00, 0xee, 0x02, 0x00, // 192 000 bytes por segundo
      0x04, 0x00,             // 4 bytes por cuadro
      0x10, 0x00,             // 16 bits
      0x64, 0x61, 0x74, 0x61, // data
      0x00, 0xe0, 0x2e, 0x00, // 3 072 000
    ]);
    expect(wav.length).toBe(3_072_044);
  });

  test('[PRD 3.5] los dos canales son iguales y llevan la mezcla redondeada', () => {
    const mezcla = mezclar(CABECERA, 1);
    const datos = muestras16(crearWav(CABECERA, 1));
    expect(datos.length).toBe(mezcla.length * 2);
    let distintos = 0;
    let error = 0;
    for (let n = 0; n < mezcla.length; n++) {
      if (datos[2 * n] !== datos[2 * n + 1]) distintos++;
      error = Math.max(error, Math.abs(datos[2 * n] - mezcla[n] * 32768));
    }
    expect(distintos).toBe(0);
    expect(error).toBeLessThanOrEqual(0.5);
  });
});

describe('Duración', () => {
  test.each([
    [1, 16],
    [2, 32],
    [4, 64],
  ] as const)('[PRD 3.5] a 120 BPM, %i vez o veces duran %i s exactos', (veces, segundos) => {
    expect(mezclar(CABECERA, veces).length).toBe(segundos * FRECUENCIA);
    expect(crearWav(CABECERA, veces).length).toBe(44 + segundos * 192_000);
  });

  test.each([137, 173])('[PRD 3.5] a %i BPM se desvía menos de una muestra', (bpm) => {
    for (const veces of [1, 2, 4] as const) {
      const { length } = mezclar({ ...CABECERA, bpm }, veces);
      expect(Math.abs(length - (128 * veces * A_1_BPM) / bpm)).toBeLessThan(1);
    }
  });

  test('[PRD 3.5] el caso más largo, 128 s a 60 BPM, se prepara enseguida', () => {
    const largo = { ...LLENO_AL_MAXIMO, bpm: 60 };
    const antes = performance.now();
    const { length } = crearWav(largo, 4);
    const tarda = performance.now() - antes;
    expect(length).toBe(44 + 128 * 192_000);
    // Suele tardar mucho menos; el margen es para ordenadores ocupados.
    expect(tarda).toBeLessThan(3000);
  });
});

describe('Golpes', () => {
  test.each([120, 137, 173])(
    '[PRD 3.5] a %i BPM cada golpe está en su sitio y con sus mismas muestras',
    (bpm) => {
      // Sonidos cortos y separados: cada golpe se oye solo y entero.
      const sitios: [number, SonidoId, number][] = [
        [0, 'bombo', 0],
        [1, 'platillo', 7],
        [3, 'palmada', 15],
        [5, 'caja', 3],
        [7, 'bombo', 9],
      ];
      const compases = Object.fromEntries(sitios.map(([c, s, casilla]) => [c, { [s]: [casilla] }]));
      const ritmo = conCompases({ ...CAMARA_RAPIDA, bpm }, compases);
      const mezcla = mezclar(ritmo, 2);
      const esperada = new Float32Array(mezcla.length);
      for (const vuelta of [0, 1]) {
        for (const [compas, sonido, casilla] of sitios) {
          const inicio = Math.round(((vuelta * 128 + compas * 16 + casilla) * A_1_BPM) / bpm);
          esperada.set(generarGolpe(sonido, ritmo.sonidos[sonido]), inicio);
        }
      }
      expect(pico(esperada)).toBeGreaterThan(0.1);
      expect(diferencia(mezcla, esperada)).toBe(0);
    },
  );

  test('[PRD 3.5] se descargan los 8 compases aunque se repita uno solo', () => {
    expect(CAMARA_RAPIDA.modo).toBe('compas');
    const todo = mezclar({ ...CAMARA_RAPIDA, modo: 'todo' }, 1);
    expect(diferencia(mezclar(CAMARA_RAPIDA, 1), todo)).toBe(0);
  });

  test('[PRD 3.5] «Receta»: la caja a volumen cero no aporta nada', () => {
    const sinCaja = { ...RECETA, compases: RECETA.compases.map((c) => ({ ...c, caja: [] })) };
    expect(RECETA.compases[0].caja.length).toBeGreaterThan(0);
    expect(diferencia(mezclar(RECETA, 1), mezclar(sinCaja, 1))).toBe(0);
  });

  test('[PRD 3.5] «Créditos»: los compases vacíos son silencio y ocupan su sitio', () => {
    const mezcla = mezclar(CREDITOS, 2);
    const compas = (16 * A_1_BPM) / 75;
    expect(mezcla.length).toBe(16 * compas);
    // El último bombo cae al empezar el compás 6 y se apaga antes de que acabe.
    expect(pico(mezcla, 5 * compas, 6 * compas)).toBeGreaterThan(0.1);
    expect(pico(mezcla, 6 * compas, 8 * compas)).toBe(0);
    expect(pico(mezcla, 8 * compas, 9 * compas)).toBeGreaterThan(0.1);
    expect(pico(mezcla, 14 * compas)).toBe(0);
  });

  test('[PRD 5] un ritmo vacío o a volumen cero da silencio con su duración', () => {
    for (const mudo of [conCompases(CABECERA, {}), conVolumen(CABECERA, 0)]) {
      const mezcla = mezclar(mudo, 1);
      expect(mezcla.length).toBe(16 * FRECUENCIA);
      expect(pico(mezcla)).toBe(0);
    }
  });
});

describe('Nivel', () => {
  test.each([
    ['«Cabecera»', CABECERA],
    ['todo lleno y al máximo a 120 BPM', LLENO_AL_MAXIMO],
    ['todo lleno y al máximo a 180 BPM', { ...LLENO_AL_MAXIMO, bpm: 180 }],
  ])('[PRD 3.5] no se satura: %s', (_, ritmo) => {
    expect(pico(mezclar(ritmo, 1))).toBeLessThanOrEqual(0.981);
    const alto = pico(muestras16(crearWav(ritmo, 1)));
    expect(alto).toBeGreaterThan(8000);
    expect(alto).toBeLessThan(32767);
  });
});

describe('Final', () => {
  // La palmada de la casilla 16 dura mucho más que lo que queda.
  const inicio = 127 * 6000;
  const total = 128 * 6000;
  const palmada = generarGolpe('palmada', CABECERA.sonidos.palmada);
  const sola = conCompases(CABECERA, { 7: { palmada: [15] } });

  test('[PRD 3.5] la palmada larga del final de «Cabecera» se apaga sin chasquido', () => {
    expect(palmada.length).toBeGreaterThan(total - inicio);
    // Sin fundido habría un salto: sigue sonando con fuerza donde acaba el archivo.
    const seguia = pico(palmada, total - inicio - 480, total - inicio);
    expect(seguia).toBeGreaterThan(0.01);

    for (const ritmo of [sola, CABECERA]) {
      const mezcla = mezclar(ritmo, 1);
      expect(mezcla[total - 1]).toBe(0);
      expect(pico(mezcla, total - 48)).toBeLessThan(seguia * 0.02);
      expect(muestras16(crearWav(ritmo, 1)).at(-1)).toBe(0);
    }
  });

  test('[PRD 3.5] el fundido final baja poco a poco y solo toca los últimos 10 a 20 ms', () => {
    const mezcla = mezclar(sola, 1);
    let primera = total;
    let anterior = 1;
    let saltoMayor = 0;
    let subidas = 0;
    for (let n = inicio; n < total; n++) {
      const original = palmada[n - inicio];
      if (mezcla[n] !== original) primera = Math.min(primera, n);
      if (Math.abs(original) < 1e-4) continue;
      const ganancia = mezcla[n] / original;
      if (ganancia > anterior + 1e-3) subidas++;
      saltoMayor = Math.max(saltoMayor, anterior - ganancia);
      anterior = ganancia;
    }
    expect(total - primera).toBeGreaterThanOrEqual(480);
    expect(total - primera).toBeLessThanOrEqual(960);
    expect(subidas).toBe(0);
    expect(saltoMayor).toBeLessThan(0.05);
  });

  test('[PRD 3.5] al repetir, solo se apaga el final de la última vez', () => {
    const una = mezclar(sola, 1);
    const dos = mezclar(sola, 2);
    expect(dos.subarray(total - 960, total)).toEqual(
      palmada.subarray(total - inicio - 960, total - inicio),
    );
    expect(diferencia(dos.subarray(total + inicio), una.subarray(inicio))).toBe(0);
  });

  test('[PRD 3.5] si nada suena al final, no se altera', () => {
    // Un platillo corto que acaba dentro del tramo del fundido, pero antes del final.
    const { platillo } = CAMARA_RAPIDA.sonidos;
    const golpe = generarGolpe('platillo', platillo);
    const bpm = 180;
    expect(golpe.length).toBeLessThanOrEqual(A_1_BPM / bpm);
    expect(golpe.length).toBeGreaterThan(A_1_BPM / bpm - 1920);
    const mezcla = mezclar(conCompases(CAMARA_RAPIDA, { 7: { platillo: [15] } }), 1);
    const desde = 127 * (A_1_BPM / bpm);
    expect(mezcla.subarray(desde, desde + golpe.length)).toEqual(golpe);
    expect(pico(mezcla, desde + golpe.length)).toBe(0);
  });
});

/** Lo que el motor de verdad entrega al navegador, anotado en vez de sonar. */
interface Entregado {
  inicio: number;
  corte: number;
  muestras: Float32Array;
}

async function programadoPorElMotor(ritmo: Ritmo, hasta: number): Promise<Entregado[]> {
  const entregados: Entregado[] = [];
  const contexto = Object.assign(new EventTarget(), {
    currentTime: 0,
    baseLatency: 0,
    outputLatency: 0,
    state: 'running',
    destination: {},
    createGain: () => {
      const nodo = {
        corte: Number.POSITIVE_INFINITY,
        connect: () => {},
        disconnect: () => {},
        gain: {
          cancelScheduledValues: () => {},
          setValueCurveAtTime: (_: Float32Array, cuando: number) => {
            nodo.corte = Math.round(cuando * FRECUENCIA);
          },
        },
      };
      return nodo;
    },
    createBuffer: (_: number, length: number) => {
      const muestras = new Float32Array(length);
      return { length, muestras, copyToChannel: (x: Float32Array) => muestras.set(x) };
    },
    createBufferSource: () => {
      const fuente = {
        buffer: { muestras: new Float32Array(0) },
        ganancia: { corte: 0 },
        connect: (nodo: { corte: number; connect: () => void }) => {
          fuente.ganancia = nodo;
          return nodo;
        },
        start: (cuando: number) => {
          entregados.push({
            inicio: Math.round(cuando * FRECUENCIA),
            get corte() {
              return fuente.ganancia.corte;
            },
            muestras: fuente.buffer.muestras,
          });
        },
        stop: () => {},
      };
      return fuente;
    },
  });
  let tic = () => {};
  const motor = crearMotor(crearAlmacen({ ritmos: [ritmo], actual: ritmo.id, compasAbierto: 0 }), {
    crearContexto: () => contexto as unknown as AudioContext,
    crearReloj: () => ({
      arrancar: (fn) => {
        tic = fn;
      },
      parar: () => {},
    }),
    // Oculta programa 5 s por adelantado: bastan avisos cada 4.
    pagina: { oculta: () => true, alCambiar: () => {}, alDibujar: () => {} },
  });
  await motor.reproducir();
  while (contexto.currentTime * FRECUENCIA < hasta) {
    contexto.currentTime += 4;
    tic();
  }
  return entregados;
}

describe('Igual que en la aplicación', () => {
  test.each(
    MUESTRAS.flatMap((ritmo) => [
      [ritmo.nombre, ritmo.bpm, 2, ritmo] as const,
      [ritmo.nombre, 137, 1, ritmo] as const,
    ]),
  )('[PRD 3.5] «%s» a %i BPM, %i vez o veces: lo mismo que programa el motor', async (...caso) => {
    const [, bpm, veces, original] = caso;
    const ritmo: Ritmo = { ...original, bpm, modo: 'todo' };
    const mezcla = mezclar(ritmo, veces as Repeticiones);
    const entregados = await programadoPorElMotor(ritmo, mezcla.length + FRECUENCIA);
    // Todas las muestras empiezan con un golpe en la primera casilla.
    const origen = Math.min(...entregados.map((e) => e.inicio));

    const delMotor = new Float32Array(mezcla.length);
    let dentro = 0;
    // Aquí se suma en otro orden y redondea distinto: de ahí el margen de una millonésima.
    for (const { inicio, corte, muestras } of entregados) {
      const sitio = inicio - origen;
      if (sitio >= mezcla.length) continue;
      dentro++;
      for (let n = 0; n < muestras.length && sitio + n < mezcla.length; n++) {
        const pasado = inicio + n - corte;
        if (pasado >= CORTE) break;
        delMotor[sitio + n] += muestras[n] * (pasado > 0 ? CURVA_CORTE[pasado] : 1);
      }
    }
    const marcadas = ritmo.compases.flatMap((c) => SONIDOS.flatMap((s) => c[s])).length;
    expect(dentro).toBe(marcadas * veces);
    // Los últimos 20 ms pueden llevar el fundido final, que la aplicación no tiene.
    expect(diferencia(mezcla, delMotor, mezcla.length - 960)).toBeLessThan(1e-6);
  });
});

describe('Nombre del archivo', () => {
  test.each([
    ['Receta en 30 segundos', 'Receta en 30 segundos.wav'],
    ['Cámara rápida ñ 🥁', 'Cámara rápida ñ 🥁.wav'],
    ['a\\b/c:d*e?f"g<h>i|j', 'a-b-c-d-e-f-g-h-i-j.wav'],
    ['uno\u0000dos\ttres\u007f', 'uno-dos-tres-.wav'],
    ['¿Qué? 1/2', '¿Qué- 1-2.wav'],
    ['Fin...', 'Fin.wav'],
    ['Fin . . ', 'Fin.wav'],
    ['v1.2', 'v1.2.wav'],
    ['...', '-.wav'],
    ['.oculto', 'oculto.wav'],
    ['. .CON', 'CON-.wav'],
    ['uno\u200bdos\u202etres', 'uno-dos-tres.wav'],
    ['familia 👨\u200d👩\u200d👧', 'familia 👨\u200d👩\u200d👧.wav'],
    ['', '-.wav'],
  ])('[PRD 3.5] «%s» se guarda como «%s»', (nombre, archivo) => {
    expect(nombreArchivo(nombre)).toBe(archivo);
    expect(`${nombreBase(nombre)}.wav`).toBe(archivo);
  });

  test.each([
    ['CON', 'CON-.wav'],
    ['nul', 'nul-.wav'],
    ['COM1', 'COM1-.wav'],
    ['lpt9...', 'lpt9-.wav'],
    ['Aux.v2', 'Aux-.v2.wav'],
    ['Contigo', 'Contigo.wav'],
    ['COM10', 'COM10.wav'],
    ['Nul total', 'Nul total.wav'],
  ])('[PRD 3.5] nombre reservado de Windows: «%s» queda «%s»', (nombre, archivo) => {
    expect(nombreArchivo(nombre)).toBe(archivo);
  });
});
