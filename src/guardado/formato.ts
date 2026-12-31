import { limpiarNombre } from '../estado/ritmos.ts';
import {
  type Ajustes,
  BPM_MAX,
  BPM_MIN,
  CASILLAS,
  COMPASES,
  type Compas,
  type Ritmo,
  SONIDOS,
  type SonidoId,
} from '../estado/tipos.ts';

// Lo que llega del navegador o de un archivo puede estar cortado o tocado a mano. Aquí se
// comprueba todo y se construye de nuevo, campo a campo, para que no entre nada desconocido.

export const VERSION = 1;

export interface Contenido {
  readonly ritmos: readonly Ritmo[];
  /** Cuántos ritmos había que no son válidos. */
  readonly descartados: number;
  /** El objeto completo, por si quien lo pide necesita algún campo más. */
  readonly datos: Readonly<Record<string, unknown>>;
}

function esObjeto(dato: unknown): dato is Record<string, unknown> {
  return typeof dato === 'object' && dato !== null && !Array.isArray(dato);
}

const enteroEntre = (dato: unknown, min: number, max: number): dato is number =>
  Number.isInteger(dato) && (dato as number) >= min && (dato as number) <= max;

/** Un valor por cada sonido, o null si falta alguno o no es válido. */
function porSonido<T>(
  dato: unknown,
  validar: (parte: unknown) => T | null,
): Record<SonidoId, T> | null {
  if (!esObjeto(dato)) return null;
  const resultado: Partial<Record<SonidoId, T>> = {};
  for (const sonido of SONIDOS) {
    const parte = validar(dato[sonido]);
    if (parte === null) return null;
    resultado[sonido] = parte;
  }
  return resultado as Record<SonidoId, T>;
}

function validarCasillas(dato: unknown): number[] | null {
  if (!Array.isArray(dato) || !dato.every((n) => enteroEntre(n, 0, CASILLAS - 1))) return null;
  return [...new Set<number>(dato)].sort((a, b) => a - b);
}

function validarAjustes(dato: unknown): Ajustes | null {
  if (!esObjeto(dato)) return null;
  const { tono, duracion, brillo, volumen } = dato;
  const vale = (n: unknown) => enteroEntre(n, 0, 100);
  return vale(tono) && vale(duracion) && vale(brillo) && vale(volumen)
    ? ({ tono, duracion, brillo, volumen } as Ajustes)
    : null;
}

function validarCompases(dato: unknown): Compas[] | null {
  if (!Array.isArray(dato) || dato.length !== COMPASES) return null;
  const compases = Array.from(dato, (compas) => porSonido(compas, validarCasillas));
  return compases.every((compas) => compas !== null) ? compases : null;
}

/** El nombre sin espacios sobrantes y con 60 caracteres como máximo, o null si no hay nombre. */
const validarNombre = (dato: unknown): string | null =>
  typeof dato === 'string' ? limpiarNombre(dato) || null : null;

/** Un ritmo nuevo con lo que hay en `dato`, o null si algo falta o no puede ser. */
export function validarRitmo(dato: unknown): Ritmo | null {
  if (!esObjeto(dato)) return null;
  const { id, bpm, modo, usado } = dato;
  const nombre = validarNombre(dato.nombre);
  const compases = validarCompases(dato.compases);
  const sonidos = porSonido(dato.sonidos, validarAjustes);
  if (typeof id !== 'string' || id.trim() === '') return null;
  if (!nombre || !compases || !sonidos) return null;
  if (!enteroEntre(bpm, BPM_MIN, BPM_MAX)) return null;
  if (modo !== 'todo' && modo !== 'compas') return null;
  if (typeof usado !== 'number' || !Number.isFinite(usado)) return null;

  const ritmo: Ritmo = { id, nombre, compases, sonidos, bpm, modo, usado };
  if (dato.nombreOriginal === undefined) return ritmo;
  const nombreOriginal = validarNombre(dato.nombreOriginal);
  return nombreOriginal ? { ...ritmo, nombreOriginal } : null;
}

/** Lee un texto con ritmos. Devuelve null si está cortado, es de otra cosa o de otra versión. */
export function interpretar(texto: string): Contenido | null {
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!esObjeto(datos) || datos.version !== VERSION || !Array.isArray(datos.ritmos)) return null;
  const ritmos = datos.ritmos.map(validarRitmo).filter((r) => r !== null);
  return { ritmos, descartados: datos.ritmos.length - ritmos.length, datos };
}
