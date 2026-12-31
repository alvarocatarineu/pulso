import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { crearAlmacen } from '../../src/estado/almacen.ts';
import { crearRitmoEjemplo } from '../../src/estado/ritmos.ts';
import type { Ritmo } from '../../src/estado/tipos.ts';
import { interpretar, validarRitmo } from '../../src/guardado/formato.ts';
import {
  type Almacenamiento,
  CLAVE,
  cargarGuardado,
  conectarGuardado,
  PREFIJO_APARTADO,
} from '../../src/guardado/guardado.ts';
import * as muestras from '../muestras/ritmos.ts';

const RITMOS = Object.values(muestras).flat().filter(esRitmo);
function esRitmo(dato: unknown): dato is Ritmo {
  return typeof dato === 'object' && dato !== null && 'compases' in dato;
}
const UNICOS = [...new Set(RITMOS)];

/** Un almacén del navegador de mentira, que se puede bloquear o llenar. */
function crearSimulado(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  const fallos = { leer: false, escribir: false, apartar: false };
  const almacenamiento = {
    claves: () => [...datos.keys()],
    getItem: vi.fn((clave: string) => {
      if (fallos.leer) throw new Error('bloqueado');
      return datos.get(clave) ?? null;
    }),
    setItem: vi.fn((clave: string, valor: string) => {
      if (fallos.escribir || (fallos.apartar && clave !== CLAVE)) throw new Error('lleno');
      datos.set(clave, valor);
    }),
  } satisfies Almacenamiento;
  const apartados = () =>
    [...datos].filter(([clave]) => clave.startsWith(PREFIJO_APARTADO)).map(([, texto]) => texto);
  return { datos, fallos, almacenamiento, apartados };
}

function abrir(
  { almacenamiento }: ReturnType<typeof crearSimulado>,
  inicial = cargarGuardado(almacenamiento),
) {
  const pagina = new EventTarget();
  const almacen = crearAlmacen(inicial);
  const guardado = conectarGuardado(almacen, almacenamiento, pagina);
  return { almacen, guardado, pagina };
}

const texto = (ritmos: readonly unknown[], mas: object = {}) =>
  JSON.stringify({ version: 1, actual: '', ritmos, ...mas });

const bpmGuardado = (s: ReturnType<typeof crearSimulado>) =>
  interpretar(s.datos.get(CLAVE) ?? '')?.ritmos[0].bpm;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('[PRD 5] datos que no son de fiar', () => {
  const bueno = crearRitmoEjemplo('a', 5);
  const compas = bueno.compases[0];
  const conCasillas = (bombo: unknown) => ({
    ...bueno,
    compases: [{ ...compas, bombo }, ...bueno.compases.slice(1)],
  });
  const conTono = (tono: unknown) => ({
    ...bueno,
    sonidos: { ...bueno.sonidos, caja: { ...bueno.sonidos.caja, tono } },
  });

  test.each<[string, unknown]>([
    ['nada', null],
    ['un número', 3],
    ['una lista', []],
    ['un objeto vacío', {}],
    ['id vacío', { ...bueno, id: ' ' }],
    ['id numérico', { ...bueno, id: 1 }],
    ['nombre en blanco', { ...bueno, nombre: '   ' }],
    ['nombre que no es texto', { ...bueno, nombre: { a: 1 } }],
    ['sin compases', { ...bueno, compases: undefined }],
    ['7 compases', { ...bueno, compases: bueno.compases.slice(1) }],
    ['9 compases', { ...bueno, compases: [...bueno.compases, compas] }],
    ['8 huecos', { ...bueno, compases: new Array(8) }],
    ['un compás nulo', { ...bueno, compases: [null, ...bueno.compases.slice(1)] }],
    ['un sonido sin casillas', conCasillas(undefined)],
    ['casillas que no son una lista', conCasillas({ length: 1, 0: 1 })],
    ['casilla 16', conCasillas([16])],
    ['casilla -1', conCasillas([-1])],
    ['casilla con decimales', conCasillas([1.5])],
    ['casilla en texto', conCasillas(['1'])],
    ['casilla nula', conCasillas([null])],
    ['sin sonidos', { ...bueno, sonidos: undefined }],
    ['falta un sonido', { ...bueno, sonidos: { ...bueno.sonidos, palmada: undefined } }],
    ['ajuste 101', conTono(101)],
    ['ajuste -1', conTono(-1)],
    ['ajuste con decimales', conTono(50.5)],
    ['ajuste en texto', conTono('50')],
    ['ajuste ausente', conTono(undefined)],
    ['59 BPM', { ...bueno, bpm: 59 }],
    ['181 BPM', { ...bueno, bpm: 181 }],
    ['BPM con decimales', { ...bueno, bpm: 120.5 }],
    ['BPM en texto', { ...bueno, bpm: '120' }],
    ['BPM no numérico', { ...bueno, bpm: Number.NaN }],
    ['modo desconocido', { ...bueno, modo: 'nada' }],
    ['usado infinito', { ...bueno, usado: Number.POSITIVE_INFINITY }],
    ['usado en texto', { ...bueno, usado: '5' }],
    ['nombre original en blanco', { ...bueno, nombreOriginal: '' }],
    ['nombre original nulo', { ...bueno, nombreOriginal: null }],
  ])('se rechaza: %s', (_, dato) => {
    expect(validarRitmo(dato)).toBeNull();
  });

  test('ordena casillas, quita repetidas y limpia el nombre', () => {
    const ritmo = validarRitmo({ ...conCasillas([9, 3, 15, 3, 0]), nombre: `  ${'a'.repeat(80)}` });
    expect(ritmo?.compases[0].bombo).toEqual([0, 3, 9, 15]);
    expect(ritmo?.nombre).toBe('a'.repeat(60));
  });

  test('construye objetos nuevos, solo con los campos conocidos', () => {
    const conExtras = JSON.parse(
      JSON.stringify({ ...bueno, extra: 1, sonidos: { ...bueno.sonidos, gong: {} } }).replace(
        '{',
        '{"__proto__":{"malo":true},"constructor":1,',
      ),
    );
    const ritmo = validarRitmo(conExtras);
    expect(ritmo).toStrictEqual(bueno);
    expect(ritmo).not.toHaveProperty('malo');
    expect(Object.keys(ritmo ?? {})).not.toContain('nombreOriginal');
    expect(ritmo?.compases).not.toBe(conExtras.compases);
    expect(ritmo?.sonidos.bombo).not.toBe(conExtras.sonidos.bombo);
  });

  test('conserva el nombre original', () => {
    const dato = { ...bueno, nombre: 'Verano (2)', nombreOriginal: 'Verano' };
    expect(validarRitmo(dato)).toStrictEqual(dato);
  });

  test.each([
    ['vacío', ''],
    ['cortado', texto([bueno]).slice(0, -20)],
    ['ajeno', '{"hola":1}'],
    ['una lista', '[]'],
    ['nulo', 'null'],
    ['de otra versión', texto([bueno], { version: 2 })],
    ['con la versión en texto', texto([bueno], { version: '1' })],
    ['sin lista de ritmos', JSON.stringify({ version: 1, ritmos: {} })],
  ])('no se interpreta un texto %s', (_, dato) => {
    expect(interpretar(dato)).toBeNull();
  });

  test('separa los ritmos válidos de los que no lo son', () => {
    expect(interpretar(texto([bueno, null, { ...bueno, bpm: 1 }]))).toMatchObject({
      ritmos: [bueno],
      descartados: 2,
    });
  });
});

describe('[PRD 3.4] guardado automático', () => {
  test('la primera vez trae el ritmo de ejemplo y queda guardado', () => {
    const s = crearSimulado();
    const { almacen, guardado } = abrir(s);
    expect(almacen.leer().ritmos.map((r) => r.nombre)).toEqual(['Ritmo de ejemplo']);
    expect(guardado.leer()).toEqual({ guarda: true, apartado: false });
    expect(abrir(s).almacen.leer()).toEqual(almacen.leer());
    expect(s.apartados()).toEqual([]);
  });

  test('el ritmo de ejemplo borrado no reaparece', () => {
    const s = crearSimulado();
    const { almacen, pagina } = abrir(s);
    almacen.acciones.borrarRitmo(almacen.leer().actual);
    pagina.dispatchEvent(new Event('pagehide'));
    expect(
      abrir(s)
        .almacen.leer()
        .ritmos.map((r) => r.nombre),
    ).toEqual(['Ritmo 1']);
  });

  test('las muestras vuelven idénticas y se abre el último usado, en el compás 1 y con el bombo', () => {
    expect(UNICOS.length).toBeGreaterThanOrEqual(4);
    const s = crearSimulado();
    const { almacen, pagina } = abrir(s, { ritmos: UNICOS, actual: UNICOS[1].id });
    almacen.acciones.abrirCompas(4);
    almacen.acciones.elegirSonido('caja');
    pagina.dispatchEvent(new Event('pagehide'));

    const vuelta = abrir(s);
    const vista = vuelta.almacen.leer();
    expect(vista.ritmos).toStrictEqual(almacen.leer().ritmos);
    expect(vista).toMatchObject({
      actual: UNICOS[1].id,
      compasAbierto: 0,
      sonidoElegido: 'bombo',
    });
    expect(vuelta.guardado.leer().apartado).toBe(false);
    expect(s.apartados()).toEqual([]);
  });

  test('abrir un compás o elegir un sonido no escribe', () => {
    const s = crearSimulado();
    const { almacen } = abrir(s);
    vi.runAllTimers();
    s.almacenamiento.setItem.mockClear();
    almacen.acciones.abrirCompas(4);
    almacen.acciones.elegirSonido('caja');
    vi.runAllTimers();
    expect(s.almacenamiento.setItem).not.toHaveBeenCalled();
  });

  test('un cambio suelto se guarda al momento; un arrastre se agrupa sin perder el final', () => {
    const s = crearSimulado();
    const { almacen } = abrir(s);
    vi.runAllTimers();
    s.almacenamiento.setItem.mockClear();
    almacen.acciones.moverBpm(121);
    expect(bpmGuardado(s)).toBe(121);
    for (let bpm = 122; bpm <= 170; bpm++) almacen.acciones.moverBpm(bpm);
    expect(s.almacenamiento.setItem).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(bpmGuardado(s)).toBe(170);
    expect(s.almacenamiento.setItem).toHaveBeenCalledTimes(2);
  });

  test.each(['pagehide', 'visibilitychange'])('%s guarda lo pendiente sin esperar', (suceso) => {
    const s = crearSimulado();
    const { almacen, pagina } = abrir(s);
    almacen.acciones.moverBpm(130);
    almacen.acciones.moverBpm(131);
    expect(bpmGuardado(s)).toBe(120);
    pagina.dispatchEvent(new Event(suceso));
    expect(bpmGuardado(s)).toBe(131);
  });
});

describe('[PRD 5] el navegador no deja guardar', () => {
  test('bloqueado: avisa, se puede componer y al recuperarse guarda', () => {
    const s = crearSimulado();
    s.fallos.leer = true;
    s.fallos.escribir = true;
    const { almacen, guardado } = abrir(s);
    const avisado = vi.fn();
    guardado.suscribir(avisado);
    expect(guardado.leer().guarda).toBe(false);
    almacen.acciones.moverBpm(130);
    vi.runAllTimers();
    expect(almacen.leer().ritmos[0].bpm).toBe(130);
    expect(avisado).not.toHaveBeenCalled();

    s.fallos.leer = false;
    s.fallos.escribir = false;
    almacen.acciones.moverBpm(131);
    expect(guardado.leer().guarda).toBe(true);
    expect(avisado).toHaveBeenCalledTimes(1);
    expect(bpmGuardado(s)).toBe(131);
  });

  test('lleno a mitad: conserva lo anterior y no reintenta sin cambios', () => {
    const s = crearSimulado();
    const { almacen, guardado, pagina } = abrir(s);
    vi.runAllTimers();
    s.fallos.escribir = true;
    almacen.acciones.moverBpm(130);
    expect(guardado.leer().guarda).toBe(false);
    expect(bpmGuardado(s)).toBe(120);
    const veces = s.almacenamiento.setItem.mock.calls.length;
    vi.runAllTimers();
    expect(s.almacenamiento.setItem).toHaveBeenCalledTimes(veces);

    s.fallos.escribir = false;
    pagina.dispatchEvent(new Event('pagehide'));
    expect(bpmGuardado(s)).toBe(130);
    expect(guardado.leer().guarda).toBe(true);
  });

  test('si no se pudieron leer ritmos buenos, no se pisan al recuperarse', () => {
    const antes = texto([muestras.CABECERA], { actual: muestras.CABECERA.id });
    const s = crearSimulado({ [CLAVE]: antes });
    s.fallos.leer = true;
    const { almacen, guardado } = abrir(s);
    expect(guardado.leer().guarda).toBe(false);
    expect(s.datos.get(CLAVE)).toBe(antes);
    vi.runAllTimers();
    s.fallos.leer = false;
    almacen.acciones.moverBpm(130);
    expect(s.apartados()).toEqual([antes]);
    expect(guardado.leer()).toEqual({ guarda: true, apartado: true });
  });
});

describe('[PRD 5] datos guardados que no se entienden', () => {
  test('se apartan sin borrarlos y se empieza de cero, una sola vez', () => {
    const s = crearSimulado({ [CLAVE]: '{"version":1,"ritm' });
    const { almacen, guardado, pagina } = abrir(s);
    expect(almacen.leer().ritmos.map((r) => r.nombre)).toEqual(['Ritmo 1']);
    expect(guardado.leer()).toEqual({ guarda: true, apartado: true });
    expect(s.apartados()).toEqual(['{"version":1,"ritm']);
    pagina.dispatchEvent(new Event('pagehide'));
    expect(abrir(s).guardado.leer().apartado).toBe(false);
    expect(s.apartados()).toHaveLength(1);
  });

  test('se conservan los ritmos válidos y se aparta el original', () => {
    const [uno, dos] = UNICOS;
    const roto = texto([uno, { ...dos, bpm: 999 }, { ...dos, id: uno.id }], { actual: dos.id });
    const s = crearSimulado({ [CLAVE]: roto });
    const { almacen, guardado } = abrir(s);
    expect(almacen.leer().ritmos).toEqual([uno]);
    expect(almacen.leer().actual).toBe(uno.id);
    expect(guardado.leer().apartado).toBe(true);
    expect(s.apartados()).toEqual([roto]);
  });

  test('el orden no cuenta: con un ritmo usado «en el futuro» no hay nada dañado', () => {
    const [uno, dos, tres] = UNICOS;
    const futuro = Date.now() + 1e9;
    const ritmos = [uno, { ...dos, usado: 5 }, { ...tres, usado: futuro }];
    const s = crearSimulado({ [CLAVE]: texto(ritmos, { actual: uno.id }) });
    const { almacen, guardado } = abrir(s);
    expect(almacen.leer().ritmos.map((r) => r.id)).toEqual([uno.id, tres.id, dos.id]);
    expect(guardado.leer().apartado).toBe(false);
    expect(s.apartados()).toEqual([]);
  });

  test('lo mismo no se aparta dos veces', () => {
    const s = crearSimulado({ [CLAVE]: 'roto' });
    abrir(s);
    vi.setSystemTime(Date.now() + 5000);
    s.datos.set(CLAVE, 'roto');
    expect(abrir(s).guardado.leer().apartado).toBe(true);
    expect(s.apartados()).toEqual(['roto']);
    s.datos.set(CLAVE, 'otro');
    vi.setSystemTime(Date.now() + 5000);
    abrir(s);
    expect(s.apartados()).toEqual(['roto', 'otro']);
  });

  test('si no se pueden apartar, no se escribe encima', () => {
    const s = crearSimulado({ [CLAVE]: 'roto' });
    s.fallos.apartar = true;
    const { almacen, guardado } = abrir(s);
    almacen.acciones.moverBpm(130);
    vi.runAllTimers();
    expect(guardado.leer()).toEqual({ guarda: false, apartado: false });
    expect(s.datos.get(CLAVE)).toBe('roto');

    s.fallos.apartar = false;
    almacen.acciones.moverBpm(131);
    expect(guardado.leer()).toEqual({ guarda: true, apartado: true });
    expect(s.apartados()).toEqual(['roto']);
    expect(bpmGuardado(s)).toBe(131);
  });
});
