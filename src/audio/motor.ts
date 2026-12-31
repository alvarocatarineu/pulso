import type { Almacen } from '../estado/almacen.ts';
import { type Ajustes, type Ritmo, SONIDOS, type SonidoId } from '../estado/tipos.ts';
import type { EstadoMotor, Motor } from './contrato.ts';
import { type Paso, posicion, primerPaso, siguientePaso } from './secuencia.ts';
import { CORTE, CURVA_CORTE, FRECUENCIA, generarGolpe } from './sonidos.ts';

/** Avisa cada poco mientras suena el ritmo. */
export interface Reloj {
  arrancar(tic: () => void): void;
  parar(): void;
}

export interface Pagina {
  oculta(): boolean;
  alCambiar(avisar: () => void): void;
  /** Llama una vez, cuando el navegador vaya a dibujar. */
  alDibujar(fn: () => void): void;
}

export interface OpcionesMotor {
  readonly crearContexto?: () => AudioContext;
  readonly crearReloj?: (alFallar: () => void) => Reloj;
  readonly pagina?: Pagina;
}

/** Segundos que se programan por adelantado. */
const ANTELACION = 0.2;
/** Con la pestaña oculta, Chrome puede atender a Pulso con mucho retraso. */
const ANTELACION_OCULTA = 5;
const CADA_MS = 25;
/**
 * Desde que se pulsa Reproducir, o se abre el audio, hasta el primer golpe. Recién abierto, el audio
 * avanza a tirones, y a un golpe más pegado le faltaría el principio.
 */
const ARRANQUE = 0.05;
/** Lo que el navegador puede haber calculado ya: ese audio no se toca. */
const MARGEN = 0.01;
/** Sin altavoces o sin permiso, Chrome puede no contestar nunca. */
const ESPERA_MS = 3000;

const DURACION_CORTE = CORTE / FRECUENCIA;
const PARADO: EstadoMotor = { sonando: false, compas: null, casilla: null, fallo: false };

interface PasoProgramado extends Paso {
  /** Muestra entera del reloj de audio en la que empieza. */
  readonly inicio: number;
}

/** Un golpe ya entregado al navegador. Posiciones en muestras del reloj de audio. */
interface Voz {
  readonly delRitmo: boolean;
  readonly inicio: number;
  /** Donde empieza el golpe siguiente del mismo sonido y se apaga este. */
  corte: number;
  readonly fin: number;
  readonly fuente: AudioBufferSourceNode;
  readonly ganancia: GainNode;
}

function crearRelojWorker(alFallar: () => void): Reloj {
  const worker = new Worker(new URL('./reloj.worker.ts', import.meta.url), { type: 'module' });
  worker.onerror = alFallar;
  return {
    arrancar(tic) {
      worker.onmessage = tic;
      worker.postMessage(CADA_MS);
    },
    parar() {
      worker.onmessage = null;
      worker.postMessage(0);
    },
  };
}

const paginaReal: Pagina = {
  oculta: () => document.hidden,
  alCambiar: (avisar) => document.addEventListener('visibilitychange', avisar),
  alDibujar: (fn) => requestAnimationFrame(fn),
};

async function conLimite(promesa: Promise<void>): Promise<void> {
  let espera: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    espera = setTimeout(() => rechazar(new Error('El audio no responde')), ESPERA_MS);
  });
  try {
    await Promise.race([promesa, limite]);
  } finally {
    clearTimeout(espera);
  }
}

export function crearMotor(almacen: Almacen, opciones: OpcionesMotor = {}): Motor {
  const {
    crearContexto = () => new AudioContext({ sampleRate: FRECUENCIA, latencyHint: 'interactive' }),
    crearReloj = crearRelojWorker,
    pagina = paginaReal,
  } = opciones;

  const oyentes = new Set<() => void>();
  const golpes = new Map<SonidoId, { ajustes: Ajustes; audio: AudioBuffer }>();
  const voces: Record<SonidoId, Voz[]> = { bombo: [], caja: [], platillo: [], palmada: [] };

  let estado = PARADO;
  let contexto: AudioContext | null = null;
  /** Por aquí pasa todo lo que suena. Al parar se apaga entera y se estrena otra. */
  let salida: GainNode | null = null;
  /** Muestra desde la que se fía del audio recién abierto, o null si aún no ha sonado nada. */
  let listoEn: number | null = null;
  let reloj: Reloj | null = null;
  /** El primer aviso tarda, porque hay que descargar el worker. */
  let relojEnMarcha = false;
  /** Cambia al reproducir y al parar: así un arranque lento sabe que ya no se le espera. */
  let turno = 0;
  /** Muestra en la que empezó el ritmo, o null si aún no ha empezado. */
  let origen: number | null = null;
  /** La casilla que se oye y todas las programadas detrás. */
  let pasos: PasoProgramado[] = [];

  let { actual, compasAbierto } = almacen.leer();
  let ritmo = ritmoAbierto();

  function ritmoAbierto(): Ritmo {
    const vista = almacen.leer();
    return vista.ritmos.find((r) => r.id === vista.actual) as Ritmo;
  }

  function publicar(cambio: Partial<EstadoMotor>): void {
    const nuevo = { ...estado, ...cambio };
    const claves = Object.keys(nuevo) as (keyof EstadoMotor)[];
    if (claves.every((clave) => nuevo[clave] === estado[clave])) return;
    estado = nuevo;
    for (const avisar of [...oyentes]) avisar();
  }

  /** Primera muestra que todavía se puede cambiar. */
  const primeraLibre = (ctx: AudioContext): number =>
    Math.ceil((ctx.currentTime + MARGEN + (ctx.baseLatency || 0)) * FRECUENCIA);

  const trasArrancar = (ctx: AudioContext): number =>
    primeraLibre(ctx) + Math.round(ARRANQUE * FRECUENCIA);

  // --- Contexto de audio ---

  function abrirContexto(): AudioContext {
    const ctx = crearContexto();
    ctx.addEventListener('statechange', () => {
      if (ctx === contexto && origen !== null && ctx.state !== 'running') fallar();
    });
    ctx.addEventListener('error', () => {
      if (ctx === contexto && estado.sonando) fallar();
    });
    return ctx;
  }

  /** Debe llamarse al pulsar algo: sin un gesto de la persona, Chrome no deja sonar. */
  async function despertar(): Promise<AudioContext | null> {
    let ctx = contexto;
    try {
      ctx ??= abrirContexto();
      contexto = ctx;
      if (ctx.state !== 'running') {
        listoEn = null;
        await conLimite(ctx.resume());
      }
      if (ctx.state !== 'running') throw new Error('El audio no arranca');
      return ctx;
    } catch {
      // Si ya se había descartado, otro intento avisó antes y quizá haya uno nuevo en marcha.
      if (ctx === contexto) fallar();
      return null;
    }
  }

  /** Un contexto que ha fallado no se reutiliza: el siguiente intento empieza de cero. */
  function descartarContexto(): void {
    contexto?.close().catch(() => {});
    contexto = null;
    salida = null;
    listoEn = null;
    for (const sonido of SONIDOS) voces[sonido] = [];
  }

  function fallar(): void {
    detener();
    descartarContexto();
    publicar({ ...PARADO, fallo: true });
  }

  // --- Golpes ---

  function audioDe(ctx: AudioContext, sonido: SonidoId): AudioBuffer {
    const ajustes = ritmo.sonidos[sonido];
    const guardado = golpes.get(sonido);
    if (
      guardado &&
      guardado.ajustes.tono === ajustes.tono &&
      guardado.ajustes.duracion === ajustes.duracion &&
      guardado.ajustes.brillo === ajustes.brillo &&
      guardado.ajustes.volumen === ajustes.volumen
    ) {
      return guardado.audio;
    }
    const muestras = generarGolpe(sonido, ajustes);
    // A volumen 0 no hay muestras, y un AudioBuffer no puede estar vacío: queda una, en silencio.
    const audio = ctx.createBuffer(1, Math.max(1, muestras.length), FRECUENCIA);
    audio.copyToChannel(muestras, 0);
    golpes.set(sonido, { ajustes, audio });
    return audio;
  }

  function sonar(ctx: AudioContext, sonido: SonidoId, inicio: number, delRitmo: boolean): void {
    if (!salida) {
      salida = ctx.createGain();
      salida.connect(ctx.destination);
    }
    const fuente = ctx.createBufferSource();
    const ganancia = ctx.createGain();
    fuente.buffer = audioDe(ctx, sonido);
    fuente.connect(ganancia).connect(salida);
    fuente.start(inicio / FRECUENCIA);
    // Ni el más corto se olvida antes de que el anterior acabe de apagarse.
    const fin = inicio + Math.max(CORTE, fuente.buffer.length);
    const voz = { delRitmo, inicio, corte: Number.POSITIVE_INFINITY, fin, fuente, ganancia };
    voces[sonido].push(voz);
    voces[sonido].sort((a, b) => a.inicio - b.inicio);
    enlazar(sonido);
  }

  /** Hace que cada golpe se apague justo donde empieza el siguiente del mismo sonido. */
  function enlazar(sonido: SonidoId): void {
    voces[sonido].forEach((voz, i, lista) => {
      const corte = lista[i + 1]?.inicio ?? Number.POSITIVE_INFINITY;
      if (corte === voz.corte) return;
      const { gain } = voz.ganancia;
      if (voz.corte !== Number.POSITIVE_INFINITY) {
        gain.cancelScheduledValues(Math.min(corte, voz.corte) / FRECUENCIA);
      }
      if (corte !== Number.POSITIVE_INFINITY) {
        gain.setValueCurveAtTime(CURVA_CORTE, corte / FRECUENCIA, DURACION_CORTE);
      }
      voz.corte = corte;
    });
  }

  function olvidarTerminadas(ctx: AudioContext): void {
    const ahora = ctx.currentTime * FRECUENCIA;
    for (const sonido of SONIDOS) {
      voces[sonido] = voces[sonido].filter((voz) => {
        const suena = Math.min(voz.fin, voz.corte + CORTE) > ahora;
        if (!suena) voz.ganancia.disconnect();
        return suena;
      });
    }
  }

  // --- Ritmo ---

  function programar(): void {
    if (!contexto || origen === null) return;
    const ctx = contexto;
    olvidarTerminadas(ctx);
    const rumbo = { modo: ritmo.modo, bpm: ritmo.bpm, compasAbierto };
    const lejos = pagina.oculta() || !relojEnMarcha;
    const ahora = ctx.currentTime * FRECUENCIA;
    const horizonte = ahora + (lejos ? ANTELACION_OCULTA : ANTELACION) * FRECUENCIA;
    for (;;) {
      const anterior = pasos.at(-1);
      const paso = anterior ? siguientePaso(anterior, rumbo) : primerPaso(rumbo, origen);
      const inicio = Math.round(posicion(paso));
      if (inicio > horizonte) break;
      pasos.push({ ...paso, inicio });
      // Si el aviso llegó tarde, lo pasado se calla: sonaría todo junto y a destiempo.
      if (inicio < ahora) continue;
      for (const sonido of SONIDOS) {
        if (ritmo.compases[paso.compas][sonido].includes(paso.casilla)) {
          sonar(ctx, sonido, inicio, true);
        }
      }
    }
  }

  /** Quita lo programado que aún no suena y lo vuelve a decidir con el ritmo como está ahora. */
  function reprogramar(): void {
    if (!contexto || origen === null) return;
    // Calcular un sonido lleva unos milisegundos: se hace antes de mirar la hora.
    for (const sonido of SONIDOS) audioDe(contexto, sonido);
    const limite = primeraLibre(contexto);
    pasos = pasos.filter((paso) => paso.inicio < limite);
    for (const sonido of SONIDOS) {
      voces[sonido] = voces[sonido].filter((voz) => {
        if (!voz.delRitmo || voz.inicio < limite) return true;
        voz.fuente.stop();
        voz.ganancia.disconnect();
        return false;
      });
      enlazar(sonido);
    }
    programar();
  }

  /** Lleva a la pantalla lo que sale ahora por los altavoces, que va algo por detrás del reloj. */
  function seguir(): void {
    if (!contexto || origen === null) return;
    const latencia = contexto.outputLatency || contexto.baseLatency || 0;
    const oido = (contexto.currentTime - latencia) * FRECUENCIA;
    while (pasos.length > 1 && pasos[1].inicio <= oido) pasos.shift();
    const paso = pasos[0];
    if (paso && paso.inicio <= oido) publicar({ compas: paso.compas, casilla: paso.casilla });
  }

  function dibujar(suTurno: number): void {
    if (suTurno !== turno) return;
    seguir();
    pagina.alDibujar(() => dibujar(suTurno));
  }

  function tic(): void {
    relojEnMarcha = true;
    programar();
    if (pagina.oculta()) seguir();
  }

  function detener(): void {
    turno++;
    reloj?.parar();
    if (contexto && salida && origen !== null) {
      const fin = primeraLibre(contexto) / FRECUENCIA;
      salida.gain.setValueCurveAtTime(CURVA_CORTE, fin, DURACION_CORTE);
      for (const sonido of SONIDOS) {
        for (const voz of voces[sonido]) voz.fuente.stop(fin + DURACION_CORTE);
        voces[sonido] = [];
      }
      salida = null;
    }
    origen = null;
    pasos = [];
  }

  function parar(): void {
    if (!estado.sonando) return;
    detener();
    publicar(PARADO);
  }

  async function reproducir(): Promise<void> {
    if (estado.sonando) return;
    const miTurno = ++turno;
    // Desde ya, para que pulsar otra vez durante el arranque pare.
    publicar({ sonando: true, fallo: false });
    try {
      const ctx = await despertar();
      if (!ctx || miTurno !== turno) return;
      reloj ??= crearReloj(() => {
        reloj = null;
        relojEnMarcha = false;
        if (estado.sonando) fallar();
      });
      for (const sonido of SONIDOS) audioDe(ctx, sonido);
      origen = trasArrancar(ctx);
      listoEn ??= origen;
      programar();
      reloj.arrancar(tic);
      dibujar(miTurno);
    } catch {
      if (miTurno === turno) fallar();
    }
  }

  async function escuchar(sonido: SonidoId): Promise<void> {
    publicar({ fallo: false });
    try {
      const ctx = await despertar();
      if (!ctx) return;
      audioDe(ctx, sonido);
      olvidarTerminadas(ctx);
      listoEn ??= trasArrancar(ctx);
      const inicio = Math.max(primeraLibre(ctx), listoEn);
      // Pegado a otro golpe igual no se distinguiría, y se apilarían tres mientras se cortan.
      if (voces[sonido].some((voz) => Math.abs(voz.inicio - inicio) < CORTE)) return;
      sonar(ctx, sonido, inicio, false);
    } catch {
      fallar();
    }
  }

  function preparar(gesto: boolean): void {
    try {
      contexto ??= abrirContexto();
      for (const sonido of SONIDOS) audioDe(contexto, sonido);
      if (gesto && contexto.state === 'suspended') contexto.resume().catch(() => {});
    } catch {
      // Al reproducir se vuelve a intentar, y entonces sí se avisa.
    }
  }

  almacen.suscribir(() => {
    const vista = almacen.leer();
    const nuevo = ritmoAbierto();
    if (nuevo === ritmo && vista.compasAbierto === compasAbierto) return;
    const esOtro = vista.actual !== actual;
    ({ actual, compasAbierto } = vista);
    ritmo = nuevo;
    if (esOtro) parar();
    else reprogramar();
  });

  pagina.alCambiar(programar);

  return {
    leer: () => estado,
    suscribir(avisar) {
      oyentes.add(avisar);
      return () => {
        oyentes.delete(avisar);
      };
    },
    preparar,
    reproducir,
    parar,
    escuchar,
  };
}
