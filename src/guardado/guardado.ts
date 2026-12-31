import type { Almacen, Estado, EstadoInicial } from '../estado/almacen.ts';
import type { Ritmo } from '../estado/tipos.ts';
import { interpretar, VERSION } from './formato.ts';

export const CLAVE = 'pulso';
export const PREFIJO_APARTADO = 'pulso-apartado-';

/** Al arrastrar un control hay decenas de cambios por segundo: se escribe uno de cada tantos. */
const PAUSA_MS = 200;

export interface Almacenamiento extends Pick<Storage, 'getItem' | 'setItem'> {
  claves(): readonly string[];
}

export interface EstadoGuardado {
  /** Si el último cambio ha quedado guardado. */
  readonly guarda: boolean;
  /** Si se han encontrado datos que no se entienden y se han apartado sin borrarlos. */
  readonly apartado: boolean;
}

export interface Guardado {
  leer(): EstadoGuardado;
  suscribir(fn: () => void): () => void;
}

/**
 * El almacén del navegador. Si está bloqueado falla con solo nombrarlo, así que se nombra en
 * cada uso: el fallo llega siempre dentro de una lectura o una escritura, donde se controla.
 */
export const almacenamientoLocal: Almacenamiento = {
  getItem: (clave) => localStorage.getItem(clave),
  setItem: (clave, valor) => localStorage.setItem(clave, valor),
  claves: () => Object.keys(localStorage),
};

type Guardable = Pick<Estado, 'ritmos' | 'actual'>;

const serializar = ({ ritmos, actual }: Guardable): string =>
  JSON.stringify({ version: VERSION, actual, ritmos });

/** Para comparar sin que cuente el orden: el almacén ordena los ritmos al abrirse. */
const sinOrden = ({ ritmos, actual }: Guardable): string =>
  serializar({ actual, ritmos: [...ritmos].sort((a, b) => (a.id < b.id ? -1 : 1)) });

/** Los ritmos que se entienden, y si además se entiende todo lo que había. */
function rescatar(texto: string): { estado: Guardable; integro: boolean } {
  const contenido = interpretar(texto);
  if (!contenido) return { estado: { ritmos: [], actual: '' }, integro: false };
  const porId = new Map<string, Ritmo>();
  for (const ritmo of contenido.ritmos) if (!porId.has(ritmo.id)) porId.set(ritmo.id, ritmo);
  const { actual } = contenido.datos;
  return {
    estado: { ritmos: [...porId.values()], actual: typeof actual === 'string' ? actual : '' },
    integro: contenido.descartados === 0 && porId.size === contenido.ritmos.length,
  };
}

/**
 * Con qué abrir Pulso, para `crearAlmacen`. Sin datos guardados devuelve undefined, que trae el
 * ritmo de ejemplo; si los hay pero no se entienden, se empieza con un ritmo vacío. Solo lee: de
 * apartar lo que no se entiende se encarga `conectarGuardado`.
 */
export function cargarGuardado(almacenamiento: Almacenamiento): EstadoInicial | undefined {
  try {
    const texto = almacenamiento.getItem(CLAVE);
    return texto === null ? undefined : rescatar(texto).estado;
  } catch {
    return undefined;
  }
}

/**
 * Guarda ahora y en cada cambio. Hay que llamarla justo después de crear el almacén con
 * `cargarGuardado`, sin cambios de por medio: si lo guardado no coincide con lo que tiene el
 * almacén, entiende que no se pudo leer entero y lo aparta antes de escribir encima.
 */
export function conectarGuardado(
  almacen: Almacen,
  almacenamiento: Almacenamiento,
  pagina: EventTarget = window,
): Guardado {
  const oyentes = new Set<() => void>();
  const alConectar = sinOrden(almacen.leer());
  let estado: EstadoGuardado = { guarda: true, apartado: false };
  /** Lo último que se intentó guardar, saliera bien o no. */
  let intentado: Guardable | null = null;
  let revisado = false;
  let pausa: ReturnType<typeof setTimeout> | undefined;

  function poner(nuevo: EstadoGuardado): void {
    if (nuevo.guarda === estado.guarda && nuevo.apartado === estado.apartado) return;
    estado = nuevo;
    for (const fn of [...oyentes]) fn();
  }

  /** Si falla, no se llega a escribir encima de los datos que había. */
  function apartarLoAjeno(): boolean {
    const texto = almacenamiento.getItem(CLAVE);
    if (texto === null) return false;
    const { estado: rescatado, integro } = rescatar(texto);
    if (integro && sinOrden(rescatado) === alConectar) return false;
    const yaApartado = almacenamiento
      .claves()
      .some((c) => c.startsWith(PREFIJO_APARTADO) && almacenamiento.getItem(c) === texto);
    if (!yaApartado) {
      almacenamiento.setItem(PREFIJO_APARTADO + new Date().toISOString(), texto);
    }
    return true;
  }

  function guardar(): void {
    clearTimeout(pausa);
    pausa = setTimeout(() => {
      pausa = undefined;
      alCambiar();
    }, PAUSA_MS);

    const { ritmos, actual } = almacen.leer();
    intentado = { ritmos, actual };
    let { apartado } = estado;
    let guarda = true;
    try {
      if (!revisado) {
        apartado = apartarLoAjeno();
        revisado = true;
      }
      almacenamiento.setItem(CLAVE, serializar(intentado));
    } catch {
      guarda = false;
    }
    poner({ guarda, apartado });
  }

  function hayCambios(): boolean {
    const { ritmos, actual } = almacen.leer();
    return ritmos !== intentado?.ritmos || actual !== intentado.actual;
  }

  function alCambiar(): void {
    if (pausa === undefined && hayCambios()) guardar();
  }

  /** Al ocultar o cerrar la página ya no se puede esperar a que acabe la pausa. */
  function alSalir(): void {
    if (hayCambios() || !estado.guarda) guardar();
  }

  almacen.suscribir(alCambiar);
  pagina.addEventListener('pagehide', alSalir);
  pagina.addEventListener('visibilitychange', alSalir);
  // También sin cambios: así se sabe desde el principio si el navegador deja guardar.
  guardar();

  return {
    leer: () => estado,
    suscribir(fn) {
      oyentes.add(fn);
      return () => {
        oyentes.delete(fn);
      };
    },
  };
}
