import * as reglas from './ritmos.ts';
import {
  type Ajustes,
  type Modo,
  PASOS_HISTORIAL,
  type Ritmo,
  SONIDOS,
  type SonidoId,
} from './tipos.ts';

/** Lo que se guarda. */
export interface Estado {
  /** El usado más recientemente, primero. */
  readonly ritmos: readonly Ritmo[];
  /** Id del ritmo abierto. */
  readonly actual: string;
  /** De 0 a 7. */
  readonly compasAbierto: number;
  readonly sonidoElegido: SonidoId;
}

/** Lo que ve la pantalla: el estado más lo que se puede deshacer en el ritmo abierto. */
export interface Vista extends Estado {
  readonly puedeDeshacer: boolean;
  readonly puedeRehacer: boolean;
}

/** Sin compás ni sonido, se abre por el compás 1 y el bombo. */
export type EstadoInicial = Pick<Estado, 'ritmos' | 'actual'> &
  Partial<Pick<Estado, 'compasAbierto' | 'sonidoElegido'>>;

export interface Opciones {
  readonly ahora?: () => number;
  readonly nuevoId?: () => string;
}

export interface Acciones {
  alternarCasilla(sonido: SonidoId, casilla: number): void;
  /** Copia el compás abierto. */
  copiarCompas(destinos: readonly number[]): void;
  vaciarCompas(): void;
  vaciarRitmo(): void;
  moverAjuste(sonido: SonidoId, control: keyof Ajustes, valor: number): void;
  moverBpm(valor: number): void;
  soltarControl(): void;
  fijarBpm(valor: number): void;
  restablecerSonido(sonido: SonidoId): void;
  cambiarModo(modo: Modo): void;
  abrirCompas(compas: number): void;
  elegirSonido(sonido: SonidoId): void;
  deshacer(): void;
  rehacer(): void;
  nuevoRitmo(): void;
  abrirRitmo(id: string): void;
  renombrarRitmo(id: string, nombre: string): void;
  duplicarRitmo(id: string): void;
  borrarRitmo(id: string): void;
  /** Si un nombre ya existe, lo numera y apunta en `nombreOriginal` el primero que tuvo. */
  anadirRitmos(lista: readonly Ritmo[]): void;
}

export interface Almacen {
  leer(): Vista;
  suscribir(fn: () => void): () => void;
  readonly acciones: Acciones;
}

type Contenido = Pick<Ritmo, 'compases' | 'sonidos' | 'bpm'>;
/** Qué hay que enseñar al deshacer o rehacer. */
type Foco = Partial<Pick<Estado, 'compasAbierto' | 'sonidoElegido'>>;

interface Paso {
  readonly contenido: Contenido;
  readonly foco: Foco;
}

interface Historial {
  readonly pasado: readonly Paso[];
  readonly futuro: readonly Paso[];
}

interface Arrastre {
  readonly control: string;
  readonly inicio: Paso;
  readonly valor: (contenido: Contenido) => number;
}

const SIN_HISTORIAL: Historial = { pasado: [], futuro: [] };
const AL_ABRIR = { compasAbierto: 0, sonidoElegido: SONIDOS[0] } as const;

const contenidoDe = ({ compases, sonidos, bpm }: Ritmo): Contenido => ({ compases, sonidos, bpm });

/** Cuando cambian varios compases, se enseña el primero. */
const primerCambio =
  (antes: Ritmo) =>
  (nuevo: Ritmo): Foco => ({
    compasAbierto: nuevo.compases.findIndex((c, i) => c !== antes.compases[i]),
  });

const nombresDe = (ritmos: readonly Ritmo[]) => ritmos.map((r) => r.nombre);

/** El abierto va primero, porque se está usando ahora; los demás, por fecha. */
const ordenar = (ritmos: readonly Ritmo[], actual: string): readonly Ritmo[] =>
  [...ritmos].sort(
    (a, b) => Number(b.id === actual) - Number(a.id === actual) || b.usado - a.usado,
  );

export function crearAlmacen(estadoInicial?: EstadoInicial, opciones: Opciones = {}): Almacen {
  const ahora = opciones.ahora ?? Date.now;
  const nuevoId = opciones.nuevoId ?? (() => crypto.randomUUID());
  const oyentes = new Set<() => void>();
  const historiales = new Map<string, Historial>();
  // El paso de un arrastre no entra en el historial hasta que termina: si acaba donde empezó,
  // no debe haber gastado un paso ni borrado lo que se podía rehacer.
  let arrastre: Arrastre | null = null;

  let estado = preparar(
    estadoInicial ?? { ritmos: [reglas.crearRitmoEjemplo(nuevoId(), ahora())], actual: '' },
  );
  let vista = crearVista();

  function preparar(inicial: EstadoInicial): Estado {
    const ritmos = inicial.ritmos.length
      ? inicial.ritmos
      : [reglas.crearRitmoNuevo(nuevoId(), ahora(), [])];
    const actual = ritmos.some((r) => r.id === inicial.actual)
      ? inicial.actual
      : ordenar(ritmos, '')[0].id;
    return {
      ritmos: ordenar(ritmos, actual),
      actual,
      compasAbierto: inicial.compasAbierto ?? AL_ABRIR.compasAbierto,
      sonidoElegido: inicial.sonidoElegido ?? AL_ABRIR.sonidoElegido,
    };
  }

  function ritmoActual(): Ritmo {
    // Siempre existe: preparar, abrir y borrar lo garantizan.
    return estado.ritmos.find((r) => r.id === estado.actual) as Ritmo;
  }

  function historial(): Historial {
    return historiales.get(estado.actual) ?? SIN_HISTORIAL;
  }

  function arrastreConCambio(): boolean {
    if (!arrastre) return false;
    return arrastre.valor(arrastre.inicio.contenido) !== arrastre.valor(ritmoActual());
  }

  function crearVista(): Vista {
    const { pasado, futuro } = historial();
    const enCurso = arrastreConCambio();
    return {
      ...estado,
      puedeDeshacer: enCurso || pasado.length > 0,
      puedeRehacer: !enCurso && futuro.length > 0,
    };
  }

  function publicar(): void {
    const nueva = crearVista();
    const claves = Object.keys(nueva) as (keyof Vista)[];
    if (claves.every((clave) => nueva[clave] === vista[clave])) return;
    vista = nueva;
    for (const fn of [...oyentes]) fn();
  }

  function poner(ritmo: Ritmo): void {
    const anterior = estado.ritmos.find((r) => r.id === ritmo.id);
    if (anterior === ritmo) return;
    estado = { ...estado, ritmos: estado.ritmos.map((r) => (r.id === ritmo.id ? ritmo : r)) };
  }

  function apuntar(paso: Paso): void {
    const pasado = [...historial().pasado, paso].slice(-PASOS_HISTORIAL);
    historiales.set(estado.actual, { pasado, futuro: [] });
  }

  function terminarArrastre(): void {
    if (arrastre && arrastreConCambio()) apuntar(arrastre.inicio);
    arrastre = null;
  }

  function cambiar(regla: (ritmo: Ritmo) => Ritmo, foco: Foco | ((nuevo: Ritmo) => Foco)): void {
    terminarArrastre();
    const antes = ritmoActual();
    const nuevo = regla(antes);
    if (nuevo !== antes) {
      apuntar({
        contenido: contenidoDe(antes),
        foco: typeof foco === 'function' ? foco(nuevo) : foco,
      });
      poner(nuevo);
    }
    publicar();
  }

  function mover(
    control: string,
    regla: (ritmo: Ritmo) => Ritmo,
    valor: Arrastre['valor'],
    foco: Foco,
  ): void {
    const antes = ritmoActual();
    const nuevo = regla(antes);
    if (nuevo === antes) return;
    if (arrastre?.control !== control) {
      terminarArrastre();
      arrastre = { control, inicio: { contenido: contenidoDe(antes), foco }, valor };
    }
    poner(nuevo);
    publicar();
  }

  function viajar(de: keyof Historial, a: keyof Historial): void {
    terminarArrastre();
    const pasos = historial();
    const paso = pasos[de].at(-1);
    if (paso) {
      const ritmo = ritmoActual();
      const vuelta: Paso = { contenido: contenidoDe(ritmo), foco: paso.foco };
      historiales.set(estado.actual, {
        ...pasos,
        [de]: pasos[de].slice(0, -1),
        [a]: [...pasos[a], vuelta],
      });
      poner({ ...ritmo, ...paso.contenido });
      estado = { ...estado, ...paso.foco };
    }
    publicar();
  }

  /** Abre un ritmo, esté ya en la lista o no. */
  function abrir(ritmo: Ritmo): void {
    terminarArrastre();
    const usado = ahora();
    // El que se deja se estaba usando hasta este momento.
    const demas = estado.ritmos
      .filter((r) => r.id !== ritmo.id)
      .map((r) => (r.id === estado.actual ? { ...r, usado } : r));
    estado = { ...AL_ABRIR, ritmos: [{ ...ritmo, usado }, ...demas], actual: ritmo.id };
    publicar();
  }

  const acciones: Acciones = {
    alternarCasilla(sonido, casilla) {
      const compas = estado.compasAbierto;
      cambiar((r) => reglas.alternarCasilla(r, compas, sonido, casilla), { compasAbierto: compas });
    },
    copiarCompas(destinos) {
      cambiar(
        (r) => reglas.copiarCompas(r, estado.compasAbierto, destinos),
        primerCambio(ritmoActual()),
      );
    },
    vaciarCompas() {
      const compas = estado.compasAbierto;
      cambiar((r) => reglas.vaciarCompas(r, compas), { compasAbierto: compas });
    },
    vaciarRitmo() {
      cambiar(reglas.vaciarRitmo, primerCambio(ritmoActual()));
    },
    moverAjuste(sonido, control, valor) {
      mover(
        `${sonido}.${control}`,
        (r) => reglas.cambiarAjuste(r, sonido, control, valor),
        (contenido) => contenido.sonidos[sonido][control],
        { sonidoElegido: sonido },
      );
    },
    moverBpm(valor) {
      mover(
        'bpm',
        (r) => reglas.cambiarBpm(r, valor),
        (contenido) => contenido.bpm,
        {},
      );
    },
    soltarControl() {
      terminarArrastre();
      publicar();
    },
    fijarBpm(valor) {
      cambiar((r) => reglas.cambiarBpm(r, valor), {});
    },
    restablecerSonido(sonido) {
      cambiar((r) => reglas.restablecerSonido(r, sonido), { sonidoElegido: sonido });
    },
    cambiarModo(modo) {
      poner(reglas.cambiarModo(ritmoActual(), modo));
      publicar();
    },
    abrirCompas(compas) {
      if (reglas.esCompas(compas)) estado = { ...estado, compasAbierto: compas };
      publicar();
    },
    elegirSonido(sonido) {
      estado = { ...estado, sonidoElegido: sonido };
      publicar();
    },
    deshacer() {
      viajar('pasado', 'futuro');
    },
    rehacer() {
      viajar('futuro', 'pasado');
    },
    nuevoRitmo() {
      abrir(reglas.crearRitmoNuevo(nuevoId(), ahora(), nombresDe(estado.ritmos)));
    },
    abrirRitmo(id) {
      const ritmo = estado.ritmos.find((r) => r.id === id);
      if (ritmo) abrir(ritmo);
    },
    renombrarRitmo(id, texto) {
      const ritmo = estado.ritmos.find((r) => r.id === id);
      const limpio = reglas.limpiarNombre(texto);
      if (!ritmo || !limpio) return;
      const otros = new Set(nombresDe(estado.ritmos.filter((r) => r.id !== id)));
      const nombre = reglas.nombreLibre(limpio, otros);
      // Salir del campo sin cambiar nada no es renombrar.
      if (nombre === ritmo.nombre) return;
      const { nombreOriginal: _, ...resto } = ritmo;
      poner({ ...resto, nombre });
      publicar();
    },
    duplicarRitmo(id) {
      const ritmo = estado.ritmos.find((r) => r.id === id);
      if (!ritmo) return;
      const { nombreOriginal: _, ...resto } = ritmo;
      const nombre = reglas.nombreLibre(ritmo.nombre, new Set(nombresDe(estado.ritmos)));
      abrir({ ...resto, id: nuevoId(), nombre });
    },
    borrarRitmo(id) {
      const quedan = estado.ritmos.filter((r) => r.id !== id);
      if (quedan.length === estado.ritmos.length) return;
      const eraActual = id === estado.actual;
      if (eraActual) arrastre = null;
      historiales.delete(id);
      estado = { ...estado, ritmos: quedan };
      if (eraActual) abrir(quedan[0] ?? reglas.crearRitmoNuevo(nuevoId(), ahora(), []));
      else publicar();
    },
    anadirRitmos(lista) {
      const ritmos = [...estado.ritmos];
      const nombres = new Set(nombresDe(ritmos));
      const numeros = new Map<string, number>();
      const ids = new Set(ritmos.map((r) => r.id));
      const hoy = ahora();
      for (const ritmo of lista) {
        const nombre = reglas.nombreLibre(ritmo.nombre, nombres, numeros);
        const id = ids.has(ritmo.id) ? nuevoId() : ritmo.id;
        nombres.add(nombre);
        ids.add(id);
        ritmos.push({
          ...ritmo,
          id,
          // Con el reloj del otro ordenador adelantado, se quedaría siempre arriba en la lista.
          usado: Math.min(ritmo.usado, hoy),
          ...(nombre !== ritmo.nombre && {
            nombre,
            nombreOriginal: ritmo.nombreOriginal ?? ritmo.nombre,
          }),
        });
      }
      if (lista.length) estado = { ...estado, ritmos: ordenar(ritmos, estado.actual) };
      publicar();
    },
  };

  return {
    leer: () => vista,
    suscribir(fn) {
      oyentes.add(fn);
      return () => {
        oyentes.delete(fn);
      };
    },
    acciones,
  };
}
