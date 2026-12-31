// Solo una pestaña puede tener Pulso abierto: si dos guardaran a la vez, cada una borraría los
// cambios de la otra. El navegador da el turno a una y lo libera al cerrarla, aunque se cuelgue.

const NOMBRE = 'pulso';
const INTENTOS = 8;
const ENTRE_INTENTOS_MS = 50;
/** Lo último que guardó la otra pestaña puede llegar a esta un poco después que el turno. */
const ASENTAR_MS = 100;

/**
 * - 'mio': se puede editar y guardar.
 * - 'ocupado': lo tiene otra pestaña.
 * - 'imposible': el navegador no sabe o no deja repartir turnos. No hay forma de saber si hay otra
 *   pestaña, así que se puede componer pero no se debe escribir nada guardado.
 */
export type Turno = 'mio' | 'ocupado' | 'imposible';

let habiaOtra = false;
/** Cómo llama el navegador a esta página en la lista de turnos. */
let cliente: string | undefined;

const esperar = (ms: number) => new Promise<void>((seguir) => setTimeout(seguir, ms));

async function apuntarCliente(): Promise<void> {
  const { held } = await navigator.locks.query();
  cliente = held?.find((turno) => turno.name === NOMBRE)?.clientId;
}

function intentar(): Promise<Turno> {
  return new Promise((resolver) => {
    // Sin la API, nombrarla ya falla; con el almacén bloqueado, falla la petición.
    try {
      navigator.locks
        .request(NOMBRE, { ifAvailable: true }, (turno) => {
          if (!turno) return resolver('ocupado');
          apuntarCliente().catch(() => {});
          resolver('mio');
          // No termina nunca: el turno dura lo que dure la página.
          return new Promise<never>(() => {});
        })
        .catch(() => resolver('imposible'));
    } catch {
      resolver('imposible');
    }
  });
}

/**
 * Pide el turno. Insiste un momento antes de darlo por ocupado, porque al recargar o al cerrar la
 * otra pestaña el navegador puede tardar unas décimas en liberarlo.
 */
export async function pedirTurno(): Promise<Turno> {
  let turno = await intentar();
  for (let i = 1; turno === 'ocupado' && i < INTENTOS; i++) {
    habiaOtra = true;
    await esperar(ENTRE_INTENTOS_MS);
    turno = await intentar();
  }
  if (turno === 'mio' && habiaOtra) await esperar(ASENTAR_MS);
  return turno;
}

/**
 * Al volver con Atrás o Adelante, el navegador puede devolver la página tal como estaba, y
 * mientras tanto otra pestaña puede haber tomado el turno y cambiado los ritmos. Solo hace falta
 * vigilarlo en la página que tiene el turno, que es la única que escribe.
 */
export function vigilarRegreso(): void {
  window.addEventListener('pageshow', async (e) => {
    if (!e.persisted) return;
    try {
      const { held } = await navigator.locks.query();
      if (cliente && held?.some((t) => t.name === NOMBRE && t.clientId === cliente)) return;
    } catch {
      // Si no se puede comprobar, se recarga igualmente.
    }
    location.reload();
  });
}
