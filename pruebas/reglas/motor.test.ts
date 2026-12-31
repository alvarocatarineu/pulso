import { afterEach, describe, expect, test, vi } from 'vitest';
import { crearMotor } from '../../src/audio/motor.ts';
import { CORTE, FRECUENCIA } from '../../src/audio/sonidos.ts';
import { crearAlmacen } from '../../src/estado/almacen.ts';
import { crearRitmoNuevo } from '../../src/estado/ritmos.ts';
import {
  type Compas,
  type Modo,
  type Ritmo,
  SONIDOS,
  type SonidoId,
} from '../../src/estado/tipos.ts';

const VACIO: Compas = { bombo: [], caja: [], platillo: [], palmada: [] };
/** Muestras de una casilla a 1 BPM, escritas aparte para no copiar el cálculo del motor. */
const A_1_BPM = 720_000;

/** Como el del navegador en lo que usa el motor, incluido el error si dos curvas se pisan. */
class ParametroFalso {
  curvas: { inicio: number; fin: number }[] = [];
  setValueCurveAtTime(_: Float32Array, inicio: number, dura: number) {
    const fin = inicio + dura;
    if (this.curvas.some((c) => inicio < c.fin && c.inicio < fin)) throw new Error('Se pisan');
    this.curvas.push({ inicio, fin });
  }
  cancelScheduledValues(desde: number) {
    this.curvas = this.curvas.filter((c) => c.fin <= desde && c.inicio < desde);
  }
}

class NodoFalso {
  gain = new ParametroFalso();
  destino: NodoFalso | null = null;
  connect(destino: NodoFalso) {
    this.destino = destino;
    return destino;
  }
  disconnect() {
    this.destino = null;
  }
}

class FuenteFalsa extends NodoFalso {
  buffer: { length: number } | null = null;
  inicio = Number.NaN;
  fin = Number.POSITIVE_INFINITY;
  pedidoEn = Number.NaN;
  ctx: ContextoFalso;
  constructor(ctx: ContextoFalso) {
    super();
    this.ctx = ctx;
  }
  start(cuando: number) {
    this.inicio = Math.round(cuando * FRECUENCIA);
    this.pedidoEn = this.ctx.currentTime * FRECUENCIA;
  }
  stop(cuando = 0) {
    this.fin = cuando * FRECUENCIA;
  }
}

class ContextoFalso extends EventTarget {
  currentTime = 0;
  baseLatency = 0.01;
  outputLatency = 0;
  state = 'suspended';
  destination = new NodoFalso();
  fuentes: FuenteFalsa[] = [];
  resume = vi.fn(async () => this.poner('running'));
  close = vi.fn(async () => this.poner('closed'));
  poner(estado: string) {
    this.state = estado;
    this.dispatchEvent(new Event('statechange'));
  }
  createGain() {
    return new NodoFalso();
  }
  createBuffer(_: number, length: number) {
    if (length < 1) throw new Error('Vacío');
    return { length, copyToChannel() {} };
  }
  createBufferSource() {
    const fuente = new FuenteFalsa(this);
    this.fuentes.push(fuente);
    return fuente;
  }
}

interface Preparacion {
  compases?: Partial<Record<number, Partial<Compas>>>;
  bpm?: number;
  modo?: Modo;
  compasAbierto?: number;
  volumen?: number;
}

function preparar({ compases = {}, bpm = 120, modo = 'todo', ...resto }: Preparacion = {}) {
  const base = crearRitmoNuevo('a', 1, []);
  const { volumen, compasAbierto = 0 } = resto;
  const ajustes = (sonido: SonidoId) => ({
    ...base.sonidos[sonido],
    volumen: volumen ?? base.sonidos[sonido].volumen,
  });
  const ritmo: Ritmo = {
    ...base,
    bpm,
    modo,
    compases: base.compases.map((_, i) => ({ ...VACIO, ...compases[i] })),
    sonidos: {
      bombo: ajustes('bombo'),
      caja: ajustes('caja'),
      platillo: ajustes('platillo'),
      palmada: ajustes('palmada'),
    },
  };
  const almacen = crearAlmacen({
    ritmos: [ritmo, { ...base, id: 'b', nombre: 'Otro' }],
    actual: 'a',
    compasAbierto,
  });
  const contextos: ContextoFalso[] = [];
  const alCrear = vi.fn((_: ContextoFalso) => {});
  let tic: (() => void) | null = null;
  let alCambiar = () => {};
  let dibujos: (() => void)[] = [];
  let oculta = false;
  const motor = crearMotor(almacen, {
    crearContexto: () => {
      const nuevo = new ContextoFalso();
      alCrear(nuevo);
      contextos.push(nuevo);
      return nuevo as unknown as AudioContext;
    },
    crearReloj: () => ({
      arrancar: (fn) => {
        tic = fn;
      },
      parar: () => {
        tic = null;
      },
    }),
    pagina: {
      oculta: () => oculta,
      alCambiar: (fn) => {
        alCambiar = fn;
      },
      alDibujar: (fn) => {
        dibujos.push(fn);
      },
    },
  });
  const ctx = () => contextos.at(-1) as ContextoFalso;
  const dibujar = () => {
    const ahora = dibujos;
    dibujos = [];
    for (const fn of ahora) fn();
  };
  return {
    motor,
    a: almacen.acciones,
    contextos,
    alCrear,
    ctx,
    dibujar,
    ocultar(valor: boolean) {
      oculta = valor;
      alCambiar();
    },
    /** Pasa el tiempo. Sin `cadaTic`, el temporizador avisa cada 25 ms. */
    avanzar(segundos: number, cadaTic = 0.025) {
      const fin = ctx().currentTime + segundos;
      while (ctx().currentTime < fin - 1e-9) {
        ctx().currentTime = Math.min(fin, ctx().currentTime + cadaTic);
        tic?.();
        if (!oculta) dibujar();
      }
    },
    /** Muestra en la que empieza cada golpe que ha llegado a sonar o va a sonar. */
    golpes: () =>
      ctx()
        .fuentes.filter((f) => f.fin > f.inicio)
        .map((f) => f.inicio)
        .sort((x, y) => x - y),
  };
}

const casillas = (...lista: number[]) => ({ bombo: lista });
const TODAS = casillas(...Array.from({ length: 16 }, (_, i) => i));

afterEach(() => {
  vi.useRealTimers();
});

describe('Tiempo exacto', () => {
  const patron = { 0: casillas(0, 3, 8), 2: casillas(15), 3: casillas(0, 1, 2), 7: casillas(5) };
  const enVuelta = Object.entries(patron).flatMap(([compas, { bombo }]) =>
    bombo.map((casilla) => Number(compas) * 16 + casilla),
  );

  test.each([60, 137, 180])(
    '[PRD 3.3] 5 minutos a %i BPM sin desviarse una muestra',
    async (bpm) => {
      const { motor, avanzar, golpes } = preparar({ compases: patron, bpm });
      await motor.reproducir();
      avanzar(300);
      const lista = golpes();
      const origen = lista[0];
      const vueltas = (300 * FRECUENCIA * bpm) / A_1_BPM / 128;
      expect(lista.length).toBeGreaterThanOrEqual(Math.floor(vueltas) * enVuelta.length);
      lista.forEach((inicio, i) => {
        const paso = Math.floor(i / enVuelta.length) * 128 + enVuelta[i % enVuelta.length];
        // Se comparan enteros: así la prueba no tiene redondeos propios.
        expect(Math.abs((inicio - origen) * bpm - paso * A_1_BPM)).toBeLessThanOrEqual(bpm);
      });
    },
  );

  test('[PRD 3.3] cambiar la velocidad a mitad no repite ni salta casillas', async () => {
    const { motor, a, avanzar, golpes, ctx } = preparar({ compases: { 0: TODAS }, modo: 'compas' });
    await motor.reproducir();
    avanzar(1.03);
    const cambio = ctx().currentTime * FRECUENCIA;
    a.fijarBpm(180);
    avanzar(2);
    const saltos = golpes().map((g, i, l) => g - (l[i - 1] ?? g));
    const primeroNuevo = saltos.findIndex((s, i) => i > 0 && s < 5000);
    saltos.slice(1).forEach((s, i) => {
      const ideal = i + 1 < primeroNuevo ? 6000 : 4000;
      expect(Math.abs(s - ideal)).toBeLessThanOrEqual(1);
    });
    // La casilla que sonaba acaba a su velocidad y la siguiente ya dura lo nuevo.
    const siguiente = golpes().find((g) => g > cambio) as number;
    expect(golpes()[primeroNuevo - 1]).toBe(siguiente);
  });

  test('[PRD 3.3] arrastrar la velocidad mientras suena mantiene una casilla tras otra', async () => {
    const { motor, a, avanzar, golpes, dibujar } = preparar({
      compases: { 0: TODAS },
      modo: 'compas',
      bpm: 60,
    });
    const vistas: number[] = [];
    motor.suscribir(() => {
      const { casilla } = motor.leer();
      if (casilla !== null && casilla !== vistas.at(-1)) vistas.push(casilla);
    });
    await motor.reproducir();
    for (let bpm = 61; bpm <= 180; bpm++) {
      a.moverBpm(bpm);
      avanzar(0.016, 0.016);
      dibujar();
    }
    vistas.forEach((casilla, i) => {
      expect(casilla).toBe(i % 16);
    });
    const saltos = golpes().map((g, i, l) => g - (l[i - 1] ?? g));
    for (const salto of saltos.slice(1)) {
      expect(salto).toBeGreaterThanOrEqual(3999);
      expect(salto).toBeLessThanOrEqual(12001);
    }
  });
});

describe('Qué compás suena', () => {
  /** Compases que se van oyendo, sin repetir seguidos, y cuántas casillas dura cada uno. */
  function seguirCompases(motor: ReturnType<typeof preparar>['motor']) {
    const oidos: { compas: number; casillas: number }[] = [];
    let anterior = '';
    motor.suscribir(() => {
      const { compas, casilla } = motor.leer();
      const ahora = `${compas}.${casilla}`;
      if (compas === null || ahora === anterior) return;
      anterior = ahora;
      if (oidos.at(-1)?.compas === compas) (oidos.at(-1) as { casillas: number }).casillas++;
      else oidos.push({ compas, casillas: 1 });
    });
    return oidos;
  }

  test('[PRD 3.3] «Todo el ritmo» empieza por el compás abierto y da la vuelta', async () => {
    const { motor, avanzar } = preparar({ compasAbierto: 5, bpm: 180 });
    const oidos = seguirCompases(motor);
    await motor.reproducir();
    avanzar(12);
    expect(oidos.map((o) => o.compas)).toEqual([5, 6, 7, 0, 1, 2, 3, 4, 5]);
    expect(oidos.slice(0, -1).every((o) => o.casillas === 16)).toBe(true);
  });

  test('[PRD 3.3] «Este compás» repite el abierto y el nuevo entra al acabar el actual', async () => {
    const { motor, a, avanzar } = preparar({ compasAbierto: 2, modo: 'compas' });
    const oidos = seguirCompases(motor);
    await motor.reproducir();
    avanzar(5);
    a.abrirCompas(6);
    avanzar(3);
    expect(oidos).toEqual([
      { compas: 2, casillas: 48 },
      { compas: 6, casillas: 16 },
    ]);
  });

  test('[PRD 3.3] abrir otro compás justo antes de acabar el actual llega a tiempo', async () => {
    const { motor, a, avanzar } = preparar({ modo: 'compas' });
    const oidos = seguirCompases(motor);
    await motor.reproducir();
    // El compás dura 2 s y empieza unos 70 ms después de pulsar: el 1 ya está programado otra vez.
    avanzar(2.025);
    a.abrirCompas(3);
    avanzar(1);
    expect(oidos.map((o) => o.compas)).toEqual([0, 3]);
    expect(oidos[0].casillas).toBe(16);
  });

  test('[PRD 3.3] se cambia de una forma de repetir a otra al acabar el compás', async () => {
    const { motor, a, avanzar } = preparar({ modo: 'compas', compasAbierto: 1 });
    const oidos = seguirCompases(motor);
    await motor.reproducir();
    avanzar(3);
    a.cambiarModo('todo');
    avanzar(4);
    a.cambiarModo('compas');
    avanzar(2.5);
    expect(oidos.map((o) => o.compas)).toEqual([1, 2, 3, 1]);
    expect(oidos.slice(0, 3).map((o) => o.casillas)).toEqual([32, 16, 16]);
  });
});

describe('Cambios sin parar', () => {
  test('[PRD 3.2] un cambio de sonido se oye en el siguiente golpe', async () => {
    const { motor, a, avanzar, ctx } = preparar({ compases: { 0: TODAS }, modo: 'compas' });
    await motor.reproducir();
    avanzar(1);
    const antes = ctx().fuentes[0].buffer;
    const ahora = ctx().currentTime * FRECUENCIA;
    a.moverAjuste('bombo', 'tono', 90);
    const suenan = ctx().fuentes.filter((f) => f.fin > f.inicio);
    const nuevos = suenan.filter((f) => f.buffer !== antes);
    expect(nuevos.length).toBeGreaterThan(0);
    // Queda como mucho una casilla (125 ms) hasta el siguiente golpe.
    expect(nuevos[0].inicio - ahora).toBeLessThanOrEqual(0.15 * FRECUENCIA);
    expect(
      suenan.filter((f) => f.buffer === antes && f.inicio > ahora + 0.02 * FRECUENCIA),
    ).toEqual([]);
  });

  test('[PRD 3.3] tras volver de una pestaña oculta los cambios se oyen enseguida', async () => {
    const { motor, a, avanzar, ocultar, golpes, ctx } = preparar({
      compases: { 0: TODAS },
      modo: 'compas',
    });
    await motor.reproducir();
    avanzar(1);
    ocultar(true);
    expect((golpes().at(-1) as number) / FRECUENCIA - ctx().currentTime).toBeGreaterThan(4);
    avanzar(2);
    ocultar(false);
    a.vaciarCompas();
    expect((golpes().at(-1) as number) / FRECUENCIA - ctx().currentTime).toBeLessThan(0.15);
    const callados = golpes().length;
    avanzar(1);
    expect(golpes().length).toBe(callados);
    a.alternarCasilla('bombo', 0);
    avanzar(3);
    expect(golpes().length).toBeGreaterThan(callados);
  });

  test('[PRD 3.2] solo se vuelve a calcular el sonido que cambia', async () => {
    const { motor, a, avanzar, ctx } = preparar({ compases: { 0: TODAS }, modo: 'compas' });
    await motor.reproducir();
    const crear = vi.spyOn(ctx(), 'createBuffer');
    avanzar(5);
    a.alternarCasilla('caja', 3);
    a.fijarBpm(90);
    expect(crear).not.toHaveBeenCalled();
    a.moverAjuste('caja', 'brillo', 1);
    expect(crear).toHaveBeenCalledTimes(1);
  });

  test('[PRD 3.3] cada golpe corta el anterior del mismo sonido donde empieza', async () => {
    const { motor, a, avanzar, ctx, golpes } = preparar({ compases: { 0: TODAS }, modo: 'compas' });
    await motor.reproducir();
    for (let i = 0; i < 40; i++) {
      avanzar(0.061);
      // Quitar y poner obliga a deshacer cortes ya programados.
      a.alternarCasilla('bombo', i % 16);
      if (i % 3 === 0) a.deshacer();
    }
    const inicios = golpes();
    const vivas = ctx().fuentes.filter((f) => f.fin > f.inicio && f.destino);
    for (const f of vivas) {
      const curvas = (f.destino as NodoFalso).gain.curvas.map((c) =>
        Math.round(c.inicio * FRECUENCIA),
      );
      const siguiente = inicios.find((g) => g > f.inicio);
      expect(curvas).toEqual(siguiente === undefined ? [] : [siguiente]);
    }
  });
});

describe('Pestaña oculta y temporizador lento', () => {
  test('[PRD 3.3] oculta y con avisos cada 4 segundos no pierde golpes', async () => {
    const { motor, avanzar, ocultar, golpes, ctx } = preparar({
      compases: { 0: casillas(0) },
      bpm: 60,
      modo: 'compas',
    });
    await motor.reproducir();
    avanzar(1);
    ocultar(true);
    avanzar(400, 4);
    const sonados = golpes().filter((g) => g <= ctx().currentTime * FRECUENCIA);
    expect(sonados.length).toBe(101);
    sonados.forEach((g, i) => {
      expect(g - sonados[0]).toBe(i * 4 * FRECUENCIA);
    });
  });

  test('[PRD 3.3] si el aviso llega muy tarde, lo atrasado no suena amontonado', async () => {
    const { motor, avanzar, ctx, golpes } = preparar({ compases: { 0: TODAS }, modo: 'compas' });
    await motor.reproducir();
    avanzar(1);
    avanzar(9, 9);
    avanzar(1);
    for (const f of ctx().fuentes) expect(f.inicio).toBeGreaterThanOrEqual(f.pedidoEn);
    // Y al volver sigue en su sitio.
    for (const g of golpes()) expect((g - golpes()[0]) % 6000).toBe(0);
    expect(golpes().length).toBeGreaterThan(16);
  });
});

describe('Parar y arrancar', () => {
  test('[PRD 3.3] parar apaga con un fundido y anula lo programado', async () => {
    const { motor, avanzar, ctx, ocultar } = preparar({ compases: { 0: TODAS } });
    await motor.reproducir();
    avanzar(0.5);
    ocultar(true);
    const ahora = ctx().currentTime * FRECUENCIA;
    motor.parar();
    expect(motor.leer()).toEqual({ sonando: false, compas: null, casilla: null, fallo: false });
    const cuantos = ctx().fuentes.length;
    const salida = ctx().fuentes.at(-1)?.destino?.destino as NodoFalso;
    expect(salida.gain.curvas.length).toBe(1);
    expect(salida.gain.curvas[0].fin * FRECUENCIA - ahora).toBeLessThan(0.05 * FRECUENCIA);
    avanzar(1);
    expect(ctx().fuentes.length).toBe(cuantos);
    const limite = ahora + 0.05 * FRECUENCIA;
    expect(ctx().fuentes.some((f) => f.inicio > limite && f.fin > f.inicio)).toBe(false);
  });

  test('[PRD 3.3] abrir otro ritmo para; renombrar el abierto no', async () => {
    const { motor, a, avanzar } = preparar();
    await motor.reproducir();
    avanzar(0.5);
    a.renombrarRitmo('a', 'Nuevo nombre');
    expect(motor.leer().sonando).toBe(true);
    a.abrirRitmo('b');
    expect(motor.leer().sonando).toBe(false);
  });

  test('[PRD 3.3] reproducir dos veces no duplica los golpes', async () => {
    const { motor, avanzar, golpes } = preparar({ compases: { 0: TODAS } });
    await Promise.all([motor.reproducir(), motor.reproducir()]);
    await motor.reproducir();
    avanzar(1);
    expect(new Set(golpes()).size).toBe(golpes().length);
  });

  test('[PRD 3.3] parar durante el arranque gana', async () => {
    const { motor, ctx, golpes } = preparar({ compases: { 0: TODAS } });
    const arranque = motor.reproducir();
    motor.parar();
    await arranque;
    expect(motor.leer().sonando).toBe(false);
    expect(ctx().state).toBe('running');
    expect(golpes()).toEqual([]);
  });

  test('[PRD 5] un ritmo vacío o a volumen cero se reproduce en silencio', async () => {
    const vacio = preparar();
    await vacio.motor.reproducir();
    vacio.avanzar(3);
    expect(vacio.motor.leer()).toMatchObject({ sonando: true, compas: 1, fallo: false });
    const mudo = preparar({ compases: { 0: TODAS }, volumen: 0 });
    await mudo.motor.reproducir();
    mudo.avanzar(1);
    expect(mudo.motor.leer()).toMatchObject({ sonando: true, fallo: false });
    expect(mudo.ctx().fuentes.every((f) => f.buffer?.length === 1)).toBe(true);
  });
});

describe('Aviso a la pantalla', () => {
  test('[PRD 3.3] la casilla sigue a lo que sale por los altavoces y solo avisa si cambia', async () => {
    const { motor, avanzar, ctx, golpes, contextos } = preparar({ compases: { 0: TODAS } });
    await motor.reproducir();
    contextos[0].outputLatency = 0.2;
    let avisos = 0;
    motor.suscribir(() => {
      avisos++;
      const oido = (ctx().currentTime - 0.2) * FRECUENCIA;
      const oidos = golpes().filter((g) => g <= oido).length;
      expect(motor.leer().casilla).toBe(oidos - 1);
    });
    avanzar(0.2);
    expect(motor.leer()).toMatchObject({ sonando: true, casilla: null });
    avanzar(1, 0.005);
    expect(avisos).toBe((motor.leer().casilla as number) + 1);
    expect(motor.leer()).toBe(motor.leer());
  });
});

describe('Escuchar un sonido suelto', () => {
  const suenaEn = (ctx: ContextoFalso, muestra: number) =>
    ctx.fuentes.filter((f) => {
      const corte = (f.destino as NodoFalso | null)?.gain.curvas[0]?.fin ?? 0;
      const fin = corte ? corte * FRECUENCIA : f.inicio + (f.buffer?.length ?? 0);
      return f.destino && f.inicio <= muestra && muestra < Math.min(fin - 0.5, f.fin);
    }).length;

  test('[PRD 3.2] suena parado, sin poner en marcha el ritmo', async () => {
    const { motor, golpes } = preparar({ compases: { 0: TODAS } });
    await motor.escuchar('caja');
    expect(golpes().length).toBe(1);
    expect(motor.leer()).toEqual({ sonando: false, compas: null, casilla: null, fallo: false });
  });

  test.each(['suspended', 'running'])(
    '[PRD 3.2] el primero deja arrancar el audio (%s); los siguientes suenan enseguida',
    async (estado) => {
      const { motor, ctx, alCrear } = preparar();
      // Tras un clic, Chrome da el audio por arrancado nada más crearlo, y no lo está.
      alCrear.mockImplementation((nuevo) => nuevo.poner(estado));
      await motor.escuchar('caja');
      const primero = ctx().fuentes[0].inicio / FRECUENCIA;
      expect(primero).toBeGreaterThanOrEqual(0.05);
      expect(primero).toBeLessThan(0.08);
      ctx().currentTime = 0.5;
      await motor.escuchar('caja');
      expect(ctx().fuentes[1].inicio / FRECUENCIA - 0.5).toBeLessThan(0.03);
    },
  );

  test('[PRD 3.2] pulsar muy seguido no apila más de dos golpes', async () => {
    const { motor, ctx } = preparar();
    for (let i = 0; i < 60; i++) {
      await Promise.all([motor.escuchar('bombo'), motor.escuchar('bombo')]);
      ctx().currentTime += 0.002;
    }
    const ultimo = ctx().fuentes.at(-1)?.inicio ?? 0;
    expect(ctx().fuentes.length).toBeGreaterThan(10);
    for (let m = ctx().currentTime * FRECUENCIA; m < ultimo + 2 * CORTE; m += 7) {
      expect(suenaEn(ctx(), m)).toBeLessThanOrEqual(2);
    }
  });

  test('[PRD 3.2] en marcha se mezcla sin quitar golpes al ritmo', async () => {
    const { motor, ctx, avanzar, golpes } = preparar({ compases: { 0: TODAS }, modo: 'compas' });
    await motor.reproducir();
    for (let i = 0; i < 20; i++) {
      avanzar(0.09);
      await motor.escuchar('bombo');
    }
    const origen = golpes()[0];
    const delRitmo = new Set(golpes().filter((g) => (g - origen) % 6000 === 0));
    const esperados = Math.floor((ctx().currentTime * FRECUENCIA - origen) / 6000) + 1;
    expect(delRitmo.size).toBeGreaterThanOrEqual(esperados);
    expect(golpes().length).toBeGreaterThan(delRitmo.size + 10);
  });

  test.each(SONIDOS)('[PRD 3.2] con volumen 0, %s calla sin error', async (sonido) => {
    const { motor, ctx } = preparar({ volumen: 0 });
    await motor.escuchar(sonido);
    expect(ctx().fuentes[0].buffer?.length).toBe(1);
    expect(motor.leer().fallo).toBe(false);
  });
});

describe('Adelantar el audio', () => {
  test('sin un gesto lo crea sin encenderlo, y reproducir usa ese mismo', async () => {
    const { motor, contextos, ctx, avanzar, golpes } = preparar({ compases: { 0: casillas(0) } });
    motor.preparar(false);
    expect(ctx().state).toBe('suspended');
    motor.preparar(true);
    expect(ctx().state).toBe('running');
    expect(motor.leer()).toEqual({ sonando: false, compas: null, casilla: null, fallo: false });
    await motor.reproducir();
    avanzar(0.5);
    expect(contextos).toHaveLength(1);
    expect(golpes()).toHaveLength(1);
  });

  test('si falla, calla; al reproducir se intenta otra vez', async () => {
    const { motor, alCrear, contextos } = preparar();
    alCrear.mockImplementationOnce(() => {
      throw new Error('Sin audio');
    });
    motor.preparar(false);
    expect(motor.leer().fallo).toBe(false);
    await motor.reproducir();
    expect(motor.leer()).toMatchObject({ sonando: true, fallo: false });
    expect(contextos).toHaveLength(1);
  });
});

describe('Si el audio falla', () => {
  const FALLO = { sonando: false, compas: null, casilla: null, fallo: true };

  test('[PRD 5] avisa si no puede crear el audio y deja reintentar', async () => {
    const { motor, alCrear, avanzar, golpes } = preparar({ compases: { 0: TODAS } });
    alCrear.mockImplementationOnce(() => {
      throw new Error('Sin audio');
    });
    await motor.reproducir();
    expect(motor.leer()).toEqual(FALLO);
    const intento = motor.reproducir();
    expect(motor.leer()).toMatchObject({ sonando: true, fallo: false });
    await intento;
    avanzar(1);
    expect(motor.leer()).toMatchObject({ sonando: true, fallo: false });
    expect(golpes().length).toBeGreaterThan(5);
  });

  test('[PRD 5] avisa si el audio rechaza arrancar, también al escuchar un sonido', async () => {
    const { motor, alCrear } = preparar();
    alCrear.mockImplementationOnce((ctx) => {
      ctx.resume.mockRejectedValueOnce(new Error('No'));
    });
    await motor.escuchar('bombo');
    expect(motor.leer()).toEqual(FALLO);
    await motor.escuchar('bombo');
    expect(motor.leer().fallo).toBe(false);
  });

  test('[PRD 5] avisa si el audio no contesta', async () => {
    vi.useFakeTimers();
    const { motor, alCrear } = preparar();
    alCrear.mockImplementationOnce((ctx) => {
      ctx.resume.mockReturnValueOnce(new Promise(() => {}));
    });
    const intento = motor.reproducir();
    await vi.advanceTimersByTimeAsync(5000);
    await intento;
    expect(motor.leer()).toEqual(FALLO);
  });

  test('[PRD 5] si el audio se interrumpe, para, avisa y se puede volver a empezar', async () => {
    const { motor, ctx, contextos, avanzar } = preparar({ compases: { 0: TODAS } });
    await motor.reproducir();
    avanzar(1);
    ctx().poner('interrupted');
    expect(motor.leer()).toEqual(FALLO);
    await motor.reproducir();
    avanzar(1);
    expect(motor.leer()).toMatchObject({ sonando: true, fallo: false });
    expect(contextos.length).toBe(2);
  });
});
