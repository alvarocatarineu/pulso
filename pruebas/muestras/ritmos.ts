import { AJUSTES_INICIALES } from '../../src/estado/iniciales.ts';
import type { Ajustes, Compas, Modo, Ritmo, SonidoId } from '../../src/estado/tipos.ts';

/** El plan numera las casillas del 1 al 16 y el código del 0 al 15. */
const delPlan = (numeros: readonly number[]): number[] => numeros.map((n) => n - 1);

/** Un compás escrito con los números del plan, en el orden de sus columnas. */
const compas = (
  bombo: readonly number[],
  caja: readonly number[],
  platillo: readonly number[],
  palmada: readonly number[],
): Compas => ({
  bombo: delPlan(bombo),
  caja: delPlan(caja),
  platillo: delPlan(platillo),
  palmada: delPlan(palmada),
});

const ajustes = (tono: number, duracion: number, brillo: number, volumen: number): Ajustes => ({
  tono,
  duracion,
  brillo,
  volumen,
});

const iniciales: Readonly<Record<SonidoId, Ajustes>> = AJUSTES_INICIALES;

function ritmo(
  id: string,
  nombre: string,
  bpm: number,
  modo: Modo,
  usado: string,
  sonidos: Ritmo['sonidos'],
  compases: readonly Compas[],
): Ritmo {
  return { id, nombre, bpm, modo, usado: Date.parse(usado), sonidos, compases };
}

const TODAS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

const cabeceraBase = compas([1, 7, 11], [5, 13], [1, 3, 5, 7, 9, 11, 13, 15], []);

export const CABECERA = ritmo(
  'muestra-cabecera',
  'Cabecera',
  120,
  'todo',
  '2026-12-30T12:00:00Z',
  { ...iniciales, palmada: ajustes(55, 95, 65, 70) },
  [
    cabeceraBase,
    cabeceraBase,
    cabeceraBase,
    compas([1, 7, 11], [5, 13], [1, 3, 5, 7, 9, 11, 13, 15], [13, 15, 16]),
    cabeceraBase,
    cabeceraBase,
    cabeceraBase,
    compas([1, 7, 11, 13], [5, 13, 15], [1, 3, 5, 7, 9, 13], [13, 16]),
  ],
);

const camaraImpar = compas([1, 5, 9, 13], [5, 13], TODAS, []);
const camaraPar = compas([1, 4, 9, 12], [5, 13, 16], TODAS, [8, 16]);

export const CAMARA_RAPIDA = ritmo(
  'muestra-camara-rapida',
  'Cámara rápida',
  180,
  'compas',
  '2026-12-29T12:00:00Z',
  {
    bombo: ajustes(35, 20, 45, 85),
    caja: ajustes(65, 15, 75, 70),
    platillo: ajustes(95, 5, 95, 45),
    palmada: ajustes(70, 15, 80, 60),
  },
  [camaraImpar, camaraPar, camaraImpar, camaraPar, camaraImpar, camaraPar, camaraImpar, camaraPar],
);

const recetaBase = compas([1, 8, 11], [5, 13], [3, 7, 11, 15], [5, 13]);
const recetaRemate = compas([1, 8], [5, 13], [3, 7, 11, 14, 15, 16], [5, 12, 13]);

export const RECETA = ritmo(
  'muestra-receta',
  'Receta en 30 segundos',
  100,
  'todo',
  '2026-12-28T12:00:00Z',
  {
    bombo: ajustes(30, 35, 15, 75),
    caja: ajustes(45, 30, 60, 0),
    platillo: ajustes(60, 25, 40, 45),
    palmada: ajustes(40, 45, 30, 60),
  },
  [
    recetaBase,
    recetaBase,
    recetaBase,
    recetaRemate,
    recetaBase,
    recetaBase,
    recetaBase,
    recetaRemate,
  ],
);

const creditosEntrada = compas([1, 9], [5, 13], [1, 5, 9, 13], [13]);
const creditosSilencio = compas([], [], [], []);

export const CREDITOS = ritmo(
  'muestra-creditos',
  'Créditos',
  75,
  'todo',
  '2026-12-27T12:00:00Z',
  {
    bombo: ajustes(10, 90, 20, 85),
    caja: ajustes(25, 70, 25, 55),
    platillo: ajustes(70, 80, 50, 40),
    palmada: ajustes(50, 85, 45, 50),
  },
  [
    creditosEntrada,
    creditosEntrada,
    compas([1, 9], [13], [1, 9], []),
    compas([1, 9], [], [9], []),
    compas([1], [], [9], []),
    compas([1], [], [], []),
    creditosSilencio,
    creditosSilencio,
  ],
);

/** De la usada más recientemente a la más antigua. */
export const MUESTRAS: readonly Ritmo[] = [CABECERA, CAMARA_RAPIDA, RECETA, CREDITOS];
