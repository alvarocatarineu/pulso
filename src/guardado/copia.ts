import { huellaMusical } from '../estado/ritmos.ts';
import type { Ritmo } from '../estado/tipos.ts';
import { interpretar, VERSION } from './formato.ts';

/** Distingue la copia de otros archivos que también lleven una lista de ritmos. */
const TIPO = 'copia-de-pulso';

/** Más de lo que el navegador deja guardar: un archivo mayor no puede ser una copia. */
export const COPIA_MAX_BYTES = 5 * 1024 * 1024;

export interface Comparacion {
  readonly nuevos: readonly Ritmo[];
  /** Cuántos no hace falta añadir. */
  readonly yaEstaban: number;
}

const dosCifras = (n: number): string => String(n).padStart(2, '0');

export function crearCopia(
  ritmos: readonly Ritmo[],
  fecha: Date,
): { readonly nombre: string; readonly texto: string } {
  // Con toISOString, de madrugada saldría el día anterior.
  const dia = [fecha.getFullYear(), dosCifras(fecha.getMonth() + 1), dosCifras(fecha.getDate())];
  return {
    nombre: `Copia de Pulso ${dia.join('-')}.json`,
    texto: JSON.stringify({ tipo: TIPO, version: VERSION, ritmos }),
  };
}

const fechaPosible = ({ usado }: Ritmo): boolean => !Number.isNaN(new Date(usado).getTime());

/** Los ritmos de una copia, o null si no es una copia de Pulso entera y correcta. */
export function leerCopia(texto: string): readonly Ritmo[] | null {
  const contenido = interpretar(texto);
  if (contenido?.datos.tipo !== TIPO || contenido.descartados > 0) return null;
  const { ritmos } = contenido;
  return ritmos.length > 0 && ritmos.every(fechaPosible) ? ritmos : null;
}

/** Si es una copia de una versión posterior, que esta no sabe leer pero no está dañada. */
export function copiaMasNueva(texto: string): boolean {
  try {
    const datos = JSON.parse(texto);
    return datos?.tipo === TIPO && Number.isInteger(datos.version) && datos.version > VERSION;
  } catch {
    return false;
  }
}

export function compararCopia(actuales: readonly Ritmo[], copia: readonly Ritmo[]): Comparacion {
  // Pudo cambiar de nombre al recuperarlo, aquí o en el otro navegador: también vale el original.
  const claves = (ritmo: Ritmo): string[] => {
    const huella = huellaMusical(ritmo);
    return [ritmo.nombre, ritmo.nombreOriginal ?? ritmo.nombre].map((n) => huella + n);
  };
  const estaban = new Set(actuales.flatMap(claves));
  // Dentro de la copia solo cuenta el nombre a la vista: «Verano» y «Verano (2)» eran dos
  // ritmos de la lista de la persona, aunque suenen igual, y no debe perder ninguno.
  const anadidos = new Set<string>();
  const nuevos: Ritmo[] = [];
  for (const ritmo of copia) {
    const [aLaVista, original] = claves(ritmo);
    if (estaban.has(aLaVista) || estaban.has(original) || anadidos.has(aLaVista)) continue;
    anadidos.add(aLaVista);
    nuevos.push(ritmo);
  }
  return { nuevos, yaEstaban: copia.length - nuevos.length };
}
