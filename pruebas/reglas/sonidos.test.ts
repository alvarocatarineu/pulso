import { describe, expect, test } from 'vitest';
import {
  CORTE,
  CURVA_CORTE,
  FRECUENCIA,
  generarGolpe,
  mezclarGolpe,
  NIVEL_MAXIMO,
} from '../../src/audio/sonidos.ts';
import { AJUSTES_INICIALES } from '../../src/estado/iniciales.ts';
import { type Ajustes, SONIDOS, type SonidoId } from '../../src/estado/tipos.ts';

const RECORRIDO = [0, 20, 40, 60, 80, 100];

const pico = (x: Float32Array) => x.reduce((maximo, v) => Math.max(maximo, Math.abs(v)), 0);

/** Energía de cada frecuencia (transformada rápida de Fourier). La casilla k son k × HZ hercios. */
const PUNTOS = 65536;
const HZ = FRECUENCIA / PUNTOS;
function espectro(x: Float32Array): Float64Array {
  if (x.length > PUNTOS * 1.2) throw new Error('Golpe demasiado largo para medirlo');
  const re = new Float64Array(PUNTOS);
  const im = new Float64Array(PUNTOS);
  re.set(x.subarray(0, PUNTOS));
  for (let i = 1, j = 0; i < PUNTOS; i++) {
    let bit = PUNTOS >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let tramo = 2; tramo <= PUNTOS; tramo *= 2) {
    const mitad = tramo / 2;
    for (let k = 0; k < mitad; k++) {
      const c = Math.cos((2 * Math.PI * k) / tramo);
      const s = -Math.sin((2 * Math.PI * k) / tramo);
      for (let i = k; i < PUNTOS; i += tramo) {
        const j = i + mitad;
        const r = re[j] * c - im[j] * s;
        const m = re[j] * s + im[j] * c;
        re[j] = re[i] - r;
        im[j] = im[i] - m;
        re[i] += r;
        im[i] += m;
      }
    }
  }
  return Float64Array.from({ length: PUNTOS / 2 }, (_, k) => re[k] ** 2 + im[k] ** 2);
}

/** Centro de gravedad del espectro, en hercios: sube si el sonido es más agudo o más brillante. */
function centroide(x: Float32Array): number {
  let energia = 0;
  let suma = 0;
  espectro(x).forEach((e, k) => {
    energia += e;
    suma += e * k * HZ;
  });
  return suma / energia;
}

function frecuenciaDominante(x: Float32Array): number {
  const e = espectro(x);
  return e.indexOf(e.reduce((a, b) => Math.max(a, b), 0)) * HZ;
}

/** Parte de la energía por encima de esa frecuencia, de 0 a 1. */
function agudos(x: Float32Array, desde: number): number {
  const e = espectro(x);
  const total = e.reduce((a, b) => a + b, 0);
  return e.subarray(Math.round(desde / HZ)).reduce((a, b) => a + b, 0) / total;
}

/** Segundos que tarda en salir el 95 % de la energía. */
function duracionUtil(x: Float32Array): number {
  const total = x.reduce((a, v) => a + v * v, 0);
  let suma = 0;
  const n = x.findIndex((v) => {
    suma += v * v;
    return suma >= total * 0.95;
  });
  return n / FRECUENCIA;
}

/** Nivel medio de los 40 ms más fuertes. */
function fuerza(x: Float32Array): number {
  const tramo = 0.04 * FRECUENCIA;
  let energia = 0;
  let maxima = 0;
  x.forEach((v, n) => {
    energia += v * v - (n >= tramo ? x[n - tramo] ** 2 : 0);
    maxima = Math.max(maxima, energia);
  });
  return Math.sqrt(maxima / tramo);
}

function crearAzar(semilla: number): () => number {
  let estado = semilla;
  return () => {
    estado = (Math.imul(estado, 1664525) + 1013904223) >>> 0;
    return estado / 2 ** 32;
  };
}

const EXTREMOS: Ajustes[] = [0, 100].flatMap((tono) =>
  [0, 100].flatMap((duracion) =>
    [0, 100].flatMap((brillo) => [0, 100].map((volumen) => ({ tono, duracion, brillo, volumen }))),
  ),
);
const azar = crearAzar(2026);
const entero = () => Math.floor(azar() * 101);
const AL_AZAR: Ajustes[] = Array.from({ length: 25 }, () => ({
  tono: entero(),
  duracion: entero(),
  brillo: entero(),
  volumen: 100,
}));

/** Los otros dos controles, abajo, donde vienen y arriba: el efecto debe notarse siempre. */
function entornos(sonido: SonidoId): Ajustes[] {
  return [
    { tono: 0, duracion: 0, brillo: 0, volumen: 100 },
    AJUSTES_INICIALES[sonido],
    { tono: 100, duracion: 100, brillo: 100, volumen: 100 },
  ];
}

function comprobarSubida(
  sonido: SonidoId,
  control: keyof Ajustes,
  medir: (x: Float32Array) => number,
  pasoMinimo: number,
) {
  for (const entorno of entornos(sonido)) {
    const medidas = RECORRIDO.map((v) => medir(generarGolpe(sonido, { ...entorno, [control]: v })));
    for (let i = 1; i < medidas.length; i++) {
      expect(
        medidas[i] / medidas[i - 1],
        `${control} de ${RECORRIDO[i - 1]} a ${RECORRIDO[i]}: ${medidas.map((m) => m.toPrecision(4)).join(', ')}`,
      ).toBeGreaterThan(pasoMinimo);
    }
  }
}

describe.each(SONIDOS)('%s', (sonido) => {
  const iniciales = AJUSTES_INICIALES[sonido];

  test('[PRD 3.2] los mismos ajustes dan siempre las mismas muestras', () => {
    const primero = generarGolpe(sonido, iniciales);
    generarGolpe(sonido, { ...iniciales, tono: 3 });
    expect(generarGolpe(sonido, { ...iniciales })).toEqual(primero);
  });

  test('[PRD 3.2] con el volumen a cero no hay sonido', () => {
    expect(generarGolpe(sonido, { ...iniciales, volumen: 0 })).toHaveLength(0);
  });

  test('[PRD 3.2] subir el tono lo hace más agudo en todo el recorrido', () => {
    comprobarSubida(sonido, 'tono', centroide, 1.04);
  });

  test('[PRD 3.2] subir la duración lo alarga en todo el recorrido', () => {
    comprobarSubida(sonido, 'duracion', duracionUtil, 1.15);
    const largo = generarGolpe(sonido, { ...iniciales, duracion: 100 }).length / FRECUENCIA;
    expect(largo).toBeLessThanOrEqual(sonido === 'bombo' ? 1.5 : 1.05);
  });

  test('[PRD 3.2] subir el brillo añade agudos en todo el recorrido', () => {
    comprobarSubida(sonido, 'brillo', centroide, 1.03);
    const desde = { bombo: 300, caja: 2000, platillo: 9000, palmada: 3000 }[sonido];
    comprobarSubida(sonido, 'brillo', (x) => agudos(x, desde), 1.03);
  });

  test('[PRD 3.2] subir el volumen lo hace más fuerte sin cambiar nada más', () => {
    const golpes = RECORRIDO.slice(1).map((volumen) =>
      generarGolpe(sonido, { ...iniciales, volumen }),
    );
    for (let i = 1; i < golpes.length; i++) {
      expect(pico(golpes[i])).toBeGreaterThan(pico(golpes[i - 1]) * 1.2);
      expect(golpes[i]).toHaveLength(golpes[0].length);
    }
    const escala = pico(golpes[4]) / pico(golpes[0]);
    const diferencia = golpes[4].reduce(
      (maximo, v, n) => Math.max(maximo, Math.abs(v - golpes[0][n] * escala)),
      0,
    );
    expect(diferencia).toBeLessThan(1e-6);
  });

  test('[PRD 3.2] tono, duración y brillo apenas cambian la fuerza', () => {
    const fuerzas = (['tono', 'duracion', 'brillo'] as const).flatMap((control) =>
      RECORRIDO.map((v) => fuerza(generarGolpe(sonido, { ...iniciales, [control]: v }))),
    );
    // 4 decibelios entre el más flojo y el más fuerte.
    expect(Math.max(...fuerzas) / Math.min(...fuerzas)).toBeLessThan(10 ** (4 / 20));
  });

  test('[PRD 3.2] ni empieza ni termina con un salto, y pega enseguida', () => {
    for (const ajustes of [iniciales, ...EXTREMOS.filter((a) => a.volumen > 0), ...AL_AZAR]) {
      const x = generarGolpe(sonido, ajustes);
      const maximo = pico(x);
      expect(Math.abs(x[0])).toBe(0);
      expect(Math.abs(x[x.length - 1])).toBeLessThan(1e-6);
      expect(pico(x.subarray(0, 3))).toBeLessThan(maximo * 0.03);
      expect(pico(x.subarray(-10))).toBeLessThan(maximo * 0.01);
      expect(pico(x.subarray(0, 0.008 * FRECUENCIA))).toBeGreaterThan(maximo * 0.5);
    }
  });

  test('[PRD 5] ningún ajuste supera su nivel máximo ni da muestras inválidas', () => {
    for (const ajustes of [...EXTREMOS, ...AL_AZAR]) {
      const x = generarGolpe(sonido, ajustes);
      expect(x.every(Number.isFinite)).toBe(true);
      expect(pico(x)).toBeLessThanOrEqual(NIVEL_MAXIMO[sonido]);
    }
  });
});

test('[PRD 3.2] el bombo es grave, el platillo agudo, y caja y palmada quedan en medio', () => {
  const [bombo, caja, platillo, palmada] = SONIDOS.map((s) =>
    generarGolpe(s, AJUSTES_INICIALES[s]),
  );
  expect(frecuenciaDominante(bombo)).toBeGreaterThan(40);
  expect(frecuenciaDominante(bombo)).toBeLessThan(80);
  expect(frecuenciaDominante(caja)).toBeGreaterThan(150);
  expect(frecuenciaDominante(caja)).toBeLessThan(300);
  expect(frecuenciaDominante(palmada)).toBeGreaterThan(700);
  expect(frecuenciaDominante(palmada)).toBeLessThan(2000);
  expect(agudos(platillo, 5000)).toBeGreaterThan(0.9);
  expect(pico(bombo)).toBeGreaterThan(Math.max(pico(caja), pico(platillo), pico(palmada)));
});

test('[PRD 5] los cuatro a la vez, cortando cada uno al anterior, no pasan del tope', () => {
  let total = 0;
  for (const sonido of SONIDOS) {
    // El peor golpe imaginable: en cada muestra, lo más alto que llega cualquiera de los probados.
    const golpes = [...EXTREMOS, ...AL_AZAR].map((a) => generarGolpe(sonido, a));
    const maximo = Math.max(...golpes.map(pico));
    let peor = maximo;
    for (let n = 0; n <= CORTE; n++) {
      const nuevo = Math.max(...golpes.map((x) => Math.abs(x[n] ?? 0)));
      peor = Math.max(peor, maximo * CURVA_CORTE[n] + nuevo);
    }
    expect(peor).toBeLessThanOrEqual(NIVEL_MAXIMO[sonido] + 1e-6);
    total += peor;
  }
  expect(total).toBeLessThanOrEqual(1);
  // Sin desperdiciar volumen: el tope se aprovecha casi entero.
  expect(total).toBeGreaterThan(0.85);
});

test('[PRD 5] mezcla real de los cuatro al máximo, repetidos cada pocas muestras: no satura', () => {
  const mezcla = new Float32Array(FRECUENCIA);
  const golpes = SONIDOS.map((s) =>
    generarGolpe(s, { tono: 50, duracion: 100, brillo: 100, volumen: 100 }),
  );
  const paso = CORTE + 37;
  for (let inicio = 0; inicio < mezcla.length; inicio += paso) {
    for (const golpe of golpes) mezclarGolpe(mezcla, golpe, inicio, inicio + paso);
  }
  expect(pico(mezcla)).toBeGreaterThan(0.4);
  expect(pico(mezcla)).toBeLessThanOrEqual(1);
});

test('[PRD 3.2] un golpe cortado se apaga con suavidad y calla al acabar el fundido', () => {
  const golpe = new Float32Array(2000).fill(1);
  const destino = new Float32Array(3000);
  mezclarGolpe(destino, golpe, 100, 600);
  expect(destino[99]).toBe(0);
  expect(destino[100]).toBe(1);
  expect(destino[600]).toBe(1);
  for (let n = 601; n <= 600 + CORTE; n++) {
    expect(destino[n]).toBeLessThan(destino[n - 1]);
    expect(destino[n - 1] - destino[n]).toBeLessThan(0.02);
  }
  expect(pico(destino.subarray(600 + CORTE))).toBe(0);
});

test('[PRD 3.2] mezclar suma sobre lo que había y no se sale del destino', () => {
  const golpe = Float32Array.from([1, 2, 3, 4]);
  const destino = new Float32Array(4).fill(10);
  mezclarGolpe(destino, golpe, 2);
  mezclarGolpe(destino, golpe, -3);
  mezclarGolpe(destino, golpe, 50);
  expect([...destino]).toEqual([14, 10, 11, 12]);
});
