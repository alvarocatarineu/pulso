import { describe, expect, it } from 'vitest';
import plan from '../../PLAN.md?raw';
import { AJUSTES_INICIALES } from '../../src/estado/iniciales.ts';
import { COMPASES, type Ritmo, SONIDOS } from '../../src/estado/tipos.ts';
import { MUESTRAS } from '../muestras/ritmos.ts';

const apartado = plan.split(/^## 7\. /m)[1]?.split(/^## /m)[0] ?? '';

/** «1 a 3 y 5 a 7» → [1, 2, 3, 5, 6, 7] */
const lista = (texto: string): number[] =>
  texto.split(/,| y /).flatMap((parte) => {
    const [desde, hasta = desde] = parte.trim().split(' a ').map(Number);
    return Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
  });

const casillas = (texto: string): number[] => {
  if (texto === 'vacía') return [];
  return texto === 'todas' ? lista('1 a 16') : lista(texto);
};

function leerRitmo(bloque: string) {
  const cabecera = bloque.match(/^(.+?)» · (\d+) BPM · repite «(.+?)»/);
  if (!cabecera) throw new Error(`Cabecera ilegible en el plan: ${bloque.slice(0, 80)}`);
  const [titulos, , ...filas] = bloque
    .split(/\r?\n/)
    .filter((linea) => linea.startsWith('|'))
    .map((linea) =>
      linea
        .split('|')
        .slice(1, -1)
        .map((celda) => celda.trim()),
    );
  const columna = (fila: string[], sonido: string) =>
    fila[titulos.findIndex((titulo) => titulo.toLowerCase() === sonido)];

  const compases: Record<number, Record<string, number[]>> = {};
  const numeros: number[] = [];
  const sonidos: Record<string, unknown> = {};
  for (const fila of filas) {
    if (fila[0] === '*Ajustes*') {
      for (const sonido of SONIDOS) {
        const celda = columna(fila, sonido);
        const [tono, duracion, brillo, volumen] = celda.split('/').map(Number);
        sonidos[sonido] =
          celda === 'iniciales' ? AJUSTES_INICIALES[sonido] : { tono, duracion, brillo, volumen };
      }
      continue;
    }
    for (const n of lista(fila[0])) {
      numeros.push(n);
      compases[n] = Object.fromEntries(
        SONIDOS.map((sonido) => [sonido, casillas(columna(fila, sonido))]),
      );
    }
  }

  return {
    nombre: cabecera[1],
    bpm: Number(cabecera[2]),
    modo: { 'Todo el ritmo': 'todo', 'Este compás': 'compas' }[cabecera[3]],
    numeros: numeros.sort((a, b) => a - b),
    compases,
    sonidos,
  };
}

const delPlan = apartado
  .split(/^### «/m)
  .slice(1)
  .map(leerRitmo);

/** Los datos en la forma del plan: compases y casillas empezando en 1. */
const comoEnElPlan = (ritmo: Ritmo) =>
  Object.fromEntries(
    ritmo.compases.map((compas, i) => [
      i + 1,
      Object.fromEntries(SONIDOS.map((sonido) => [sonido, compas[sonido].map((c) => c + 1)])),
    ]),
  );

describe('[PLAN 1.4] ritmos de muestra', () => {
  it('[PLAN 1.4] son los mismos cuatro que describe el plan', () => {
    expect(MUESTRAS.map((r) => r.nombre)).toEqual(delPlan.map((r) => r.nombre));
  });

  it.each(MUESTRAS)('[PLAN 1.4] $nombre coincide con las tablas del plan', (ritmo) => {
    const esperado = delPlan.find((r) => r.nombre === ritmo.nombre);
    expect(esperado?.numeros).toEqual(lista('1 a 8'));
    expect(comoEnElPlan(ritmo)).toEqual(esperado?.compases);
    expect(ritmo.sonidos).toEqual(esperado?.sonidos);
    expect(ritmo.bpm).toBe(esperado?.bpm);
    expect(ritmo.modo).toBe(esperado?.modo);
  });

  it.each(
    MUESTRAS.map((ritmo, i) => ({ ritmo, nombre: ritmo.nombre, golpes: [109, 188, 92, 29][i] })),
  )('[PLAN 1.4] $nombre tiene $golpes golpes', ({ ritmo, golpes }) => {
    const total = ritmo.compases
      .flatMap((compas) => SONIDOS.map((sonido) => compas[sonido].length))
      .reduce((a, b) => a + b, 0);
    expect(total).toBe(golpes);
  });

  it.each(MUESTRAS)('[PLAN 1.4] $nombre: 8 compases, casillas ordenadas y válidas', (ritmo) => {
    expect(ritmo.compases).toHaveLength(COMPASES);
    for (const compas of ritmo.compases) {
      for (const sonido of SONIDOS) {
        const marcadas = compas[sonido];
        expect(marcadas).toEqual([...new Set(marcadas)].sort((a, b) => a - b));
        expect(marcadas.every((c) => Number.isInteger(c) && c >= 0 && c <= 15)).toBe(true);
      }
    }
  });

  it('[PLAN 1.4] ids distintos y fechas de uso de la más reciente a la más antigua', () => {
    expect(new Set(MUESTRAS.map((r) => r.id)).size).toBe(MUESTRAS.length);
    const fechas = MUESTRAS.map((r) => r.usado);
    expect(new Set(fechas).size).toBe(fechas.length);
    expect(fechas).toEqual([...fechas].sort((a, b) => b - a));
  });

  it('[PLAN 1.4] nada de src importa de pruebas/, así la versión final no las incluye', () => {
    const fuentes = import.meta.glob<string>('../../src/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(fuentes).length).toBeGreaterThan(0);
    const culpables = Object.entries(fuentes)
      .filter(([, texto]) => /(?:from|import)\s*\(?\s*['"][^'"]*pruebas\//.test(texto))
      .map(([ruta]) => ruta);
    expect(culpables).toEqual([]);
  });
});
