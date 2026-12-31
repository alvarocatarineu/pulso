import { AJUSTES_INICIALES } from './iniciales.ts';
import {
  type Ajustes,
  BPM_INICIAL,
  BPM_MAX,
  BPM_MIN,
  CASILLAS,
  COMPASES,
  type Compas,
  type Modo,
  NOMBRE_MAX,
  type Ritmo,
  SONIDOS,
  type SonidoId,
} from './tipos.ts';

// Las funciones que cambian un ritmo devuelven el mismo objeto si no hay nada que cambiar:
// así el almacén sabe si debe crear un paso en el historial.

export type CausaMudo = 'sin-casillas' | 'volumen-cero';

const COMPAS_VACIO: Compas = { bombo: [], caja: [], platillo: [], palmada: [] };
const COMPAS_EJEMPLO: Compas = {
  bombo: [0, 4, 8, 12],
  caja: [],
  platillo: [2, 6, 10, 14],
  palmada: [4, 12],
};

const ochoVeces = (compas: Compas): readonly Compas[] =>
  Array.from({ length: COMPASES }, () => compas);

export function crearRitmoNuevo(
  id: string,
  usado: number,
  nombresUsados: readonly string[],
): Ritmo {
  let n = 1;
  while (nombresUsados.includes(`Ritmo ${n}`)) n++;
  return {
    id,
    nombre: `Ritmo ${n}`,
    compases: ochoVeces(COMPAS_VACIO),
    sonidos: AJUSTES_INICIALES,
    bpm: BPM_INICIAL,
    modo: 'compas',
    usado,
  };
}

export function crearRitmoEjemplo(id: string, usado: number): Ritmo {
  return {
    id,
    nombre: 'Ritmo de ejemplo',
    compases: ochoVeces(COMPAS_EJEMPLO),
    sonidos: AJUSTES_INICIALES,
    bpm: BPM_INICIAL,
    modo: 'todo',
    usado,
  };
}

const enRango = (n: number, total: number) => Number.isInteger(n) && n >= 0 && n < total;

export const esCompas = (n: number): boolean => enRango(n, COMPASES);

export const compasVacio = (compas: Compas): boolean =>
  SONIDOS.every((sonido) => compas[sonido].length === 0);

export const contarVacios = (ritmo: Ritmo): number => ritmo.compases.filter(compasVacio).length;

const mismoCompas = (a: Compas, b: Compas): boolean =>
  SONIDOS.every(
    (sonido) =>
      a[sonido].length === b[sonido].length &&
      a[sonido].every((casilla, i) => casilla === b[sonido][i]),
  );

const mismosAjustes = (a: Ajustes, b: Ajustes): boolean =>
  a.tono === b.tono &&
  a.duracion === b.duracion &&
  a.brillo === b.brillo &&
  a.volumen === b.volumen;

/** Un texto que solo coincide en los ritmos que suenan igual: casillas, sonidos y velocidad. */
export const huellaMusical = ({ bpm, sonidos, compases }: Ritmo): string =>
  JSON.stringify([
    bpm,
    SONIDOS.map((id) => {
      const { tono, duracion, brillo, volumen } = sonidos[id];
      return [tono, duracion, brillo, volumen];
    }),
    compases.map((compas) => SONIDOS.map((id) => compas[id])),
  ]);

function ponerCompas(ritmo: Ritmo, contenido: Compas, destinos: readonly number[]): Ritmo {
  const compases = ritmo.compases.map((compas, i) =>
    destinos.includes(i) && !mismoCompas(compas, contenido) ? contenido : compas,
  );
  return compases.every((compas, i) => compas === ritmo.compases[i])
    ? ritmo
    : { ...ritmo, compases };
}

export function alternarCasilla(
  ritmo: Ritmo,
  compas: number,
  sonido: SonidoId,
  casilla: number,
): Ritmo {
  if (!esCompas(compas) || !enRango(casilla, CASILLAS)) return ritmo;
  const antes = ritmo.compases[compas];
  const marcadas = antes[sonido].includes(casilla)
    ? antes[sonido].filter((c) => c !== casilla)
    : [...antes[sonido], casilla].sort((a, b) => a - b);
  return ponerCompas(ritmo, { ...antes, [sonido]: marcadas }, [compas]);
}

export const copiarCompas = (ritmo: Ritmo, origen: number, destinos: readonly number[]): Ritmo =>
  esCompas(origen) ? ponerCompas(ritmo, ritmo.compases[origen], destinos) : ritmo;

export const vaciarCompas = (ritmo: Ritmo, compas: number): Ritmo =>
  ponerCompas(ritmo, COMPAS_VACIO, [compas]);

export const vaciarRitmo = (ritmo: Ritmo): Ritmo =>
  ponerCompas(ritmo, COMPAS_VACIO, [...ritmo.compases.keys()]);

/** Entero más cercano dentro de los límites, o el valor anterior si no es un número. */
function ajustar(valor: number, min: number, max: number, anterior: number): number {
  return Number.isNaN(valor) ? anterior : Math.min(max, Math.max(min, Math.round(valor)));
}

export function cambiarAjuste(
  ritmo: Ritmo,
  sonido: SonidoId,
  control: keyof Ajustes,
  valor: number,
): Ritmo {
  const ajustes = ritmo.sonidos[sonido];
  const nuevo = ajustar(valor, 0, 100, ajustes[control]);
  if (nuevo === ajustes[control]) return ritmo;
  return { ...ritmo, sonidos: { ...ritmo.sonidos, [sonido]: { ...ajustes, [control]: nuevo } } };
}

export function restablecerSonido(ritmo: Ritmo, sonido: SonidoId): Ritmo {
  const inicial = AJUSTES_INICIALES[sonido];
  return mismosAjustes(ritmo.sonidos[sonido], inicial)
    ? ritmo
    : { ...ritmo, sonidos: { ...ritmo.sonidos, [sonido]: inicial } };
}

export function cambiarBpm(ritmo: Ritmo, valor: number): Ritmo {
  const bpm = ajustar(valor, BPM_MIN, BPM_MAX, ritmo.bpm);
  return bpm === ritmo.bpm ? ritmo : { ...ritmo, bpm };
}

export const cambiarModo = (ritmo: Ritmo, modo: Modo): Ritmo =>
  modo === ritmo.modo ? ritmo : { ...ritmo, modo };

function recortar(texto: string, max: number): string {
  // Un emoji ocupa dos posiciones: si el corte cae en medio, se quita entero.
  return texto
    .slice(0, max)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd();
}

/** Algo que se dibuje: ni espacios, ni caracteres de control o de formato, ni los de relleno. */
const VISIBLE = /[^\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;

/** Quita los espacios de los extremos y limita la longitud. Si no se ve nada, devuelve ''. */
export function limpiarNombre(texto: string): string {
  const nombre = recortar(texto.trim(), NOMBRE_MAX);
  return VISIBLE.test(nombre) ? nombre : '';
}

/**
 * El mismo nombre si está libre o, si no, con el primer número libre: «Verano (2)». Al nombrar
 * muchos seguidos, `numeros` recuerda por cuál iba cada nombre, para no contar otra vez desde 2.
 */
export function nombreLibre(
  nombre: string,
  usados: ReadonlySet<string>,
  numeros = new Map<string, number>(),
): string {
  if (!usados.has(nombre)) return nombre;
  // El número solo es de Pulso si también está el nombre sin él; el de «Boda (2024)» no lo es.
  const sinNumero = nombre.replace(/ \(\d+\)$/, '');
  const base = usados.has(sinNumero) ? sinNumero : nombre;
  for (let n = numeros.get(base) ?? 2; ; n++) {
    const numero = ` (${n})`;
    const candidato = recortar(base, NOMBRE_MAX - numero.length) + numero;
    if (usados.has(candidato)) continue;
    numeros.set(base, n);
    return candidato;
  }
}

/** Por qué no sonaría nada, o null si algo suena. */
export function causaMudo(ritmo: Ritmo): CausaMudo | null {
  const usados = SONIDOS.filter((sonido) => ritmo.compases.some((c) => c[sonido].length > 0));
  if (usados.length === 0) return 'sin-casillas';
  return usados.every((sonido) => ritmo.sonidos[sonido].volumen === 0) ? 'volumen-cero' : null;
}

/** Lo que duran los 8 compases, de 4 pulsos cada uno. */
export const duracionSegundos = (ritmo: Ritmo, repeticiones = 1): number =>
  (COMPASES * 4 * 60 * repeticiones) / ritmo.bpm;
