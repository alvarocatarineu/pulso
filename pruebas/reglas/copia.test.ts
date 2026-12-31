import { describe, expect, test } from 'vitest';
import { crearAlmacen } from '../../src/estado/almacen.ts';
import { alternarCasilla } from '../../src/estado/ritmos.ts';
import type { Ritmo } from '../../src/estado/tipos.ts';
import { compararCopia, copiaMasNueva, crearCopia, leerCopia } from '../../src/guardado/copia.ts';
import { resumenCopia } from '../../src/pantalla/textos.ts';
import { CABECERA, CREDITOS, MUESTRAS, RECETA } from '../muestras/ritmos.ts';

const FECHA = new Date(2026, 11, 30, 0, 5);
const VERANO: Ritmo = { ...CABECERA, id: 'verano', nombre: 'Verano' };
/** Otro ritmo con el mismo nombre. */
const VERANO_OTRO: Ritmo = { ...CREDITOS, id: 'otro', nombre: 'Verano' };

/** Un navegador con estos ritmos, que guarda y recupera como la pantalla. */
function navegador(ritmos: readonly Ritmo[]) {
  let id = 0;
  const almacen = crearAlmacen(
    { ritmos, actual: ritmos[0].id },
    { ahora: () => 1, nuevoId: () => `${ritmos[0].id}-${++id}` },
  );
  return {
    almacen,
    nombres: () =>
      almacen
        .leer()
        .ritmos.map((r) => r.nombre)
        .sort(),
    guardar: () => crearCopia(almacen.leer().ritmos, FECHA).texto,
    recuperar(texto: string) {
      const { nuevos, yaEstaban } = compararCopia(almacen.leer().ritmos, leerCopia(texto) ?? []);
      almacen.acciones.anadirRitmos(nuevos);
      return [nuevos.length, yaEstaban];
    },
  };
}

describe('Archivo de la copia', () => {
  test('[PRD 3.4] se llama «Copia de Pulso» con la fecha de este ordenador', () => {
    expect(crearCopia([VERANO], FECHA).nombre).toBe('Copia de Pulso 2026-12-30.json');
    expect(crearCopia([VERANO], new Date(2027, 0, 2, 23, 59)).nombre).toBe(
      'Copia de Pulso 2027-01-02.json',
    );
  });

  test('[PRD 8.6] lo guardado se lee igual', () => {
    const ritmos = [...MUESTRAS, { ...VERANO, nombre: 'Verano (2)', nombreOriginal: 'Verano' }];
    expect(leerCopia(crearCopia(ritmos, FECHA).texto)).toEqual(ritmos);
  });

  test('[PLAN 3.4] la copia de muestra está al día (se rehace con: npx vitest run copia -u)', async () => {
    await expect(crearCopia(MUESTRAS, FECHA).texto).toMatchFileSnapshot(
      '../muestras/Copia de Pulso (muestras).json',
    );
  });

  const { texto } = crearCopia(MUESTRAS, FECHA);
  const con = (cambios: object) => JSON.stringify({ ...JSON.parse(texto), ...cambios });
  const conRitmo = (cambios: object) => con({ ritmos: [RECETA, { ...VERANO, ...cambios }] });
  test.each([
    ['vacío', ''],
    ['cortado', texto.slice(0, -40)],
    ['texto suelto', 'hola'],
    ['nulo', 'null'],
    ['lista', '[]'],
    ['de otra aplicación', '{"version":1,"canciones":[]}'],
    ['sin la marca de copia', con({ tipo: undefined })],
    ['de otra versión', con({ version: 2 })],
    ['sin ritmos', con({ ritmos: [] })],
    ['ritmos que no son lista', con({ ritmos: { length: 1 } })],
    ['un ritmo nulo', con({ ritmos: [VERANO, null] })],
    ['velocidad imposible', conRitmo({ bpm: 999 })],
    ['velocidad de texto', conRitmo({ bpm: '120' })],
    ['siete compases', conRitmo({ compases: VERANO.compases.slice(1) })],
    ['casilla 16', conRitmo({ compases: VERANO.compases.map((c) => ({ ...c, bombo: [16] })) })],
    ['sin palmada', conRitmo({ sonidos: { ...VERANO.sonidos, palmada: undefined } })],
    ['nombre en blanco', conRitmo({ nombre: '  ' })],
    ['fecha que no existe', conRitmo({ usado: 1e300 })],
  ])('[PRD 5] se rechaza entero: %s', (_, malo) => {
    expect(leerCopia(malo)).toBeNull();
  });

  test.each([
    ['más nueva', con({ version: 2 }), true],
    ['de ahora', texto, false],
    ['anterior', con({ version: 0 }), false],
    ['con la versión en texto', con({ version: '2' }), false],
    ['de otra aplicación', con({ tipo: 'otra', version: 2 }), false],
    ['cortada', con({ version: 2 }).slice(0, -5), false],
    ['nula', 'null', false],
  ])('[PRD 5] sabe si una copia es de una versión posterior: %s', (_, copia, esperado) => {
    expect(copiaMasNueva(copia)).toBe(esperado);
  });

  test('[PRD 5] lo desconocido no entra y un nombre larguísimo se recorta', () => {
    const malo = conRitmo({ nombre: 'a'.repeat(1000), extra: 1 }).replace(
      '"extra":1',
      '"__proto__":{"roto":1}',
    );
    const leido = leerCopia(malo)?.[1];
    expect(leido).toEqual({ ...VERANO, nombre: 'a'.repeat(60) });
    expect(leido).not.toHaveProperty('roto');
  });
});

describe('Recuperar', () => {
  test('[PRD 8.6] dos veces no repite', () => {
    const b = navegador([VERANO]);
    const copia = navegador(MUESTRAS).guardar();
    expect(b.recuperar(copia)).toEqual([4, 0]);
    expect(b.recuperar(copia)).toEqual([0, 4]);
    expect(b.nombres()).toHaveLength(5);
  });

  test('[PRD 3.4] una copia con 6500 ritmos del mismo nombre se recupera en menos de 1 segundo', () => {
    // Cada uno con unas casillas distintas: las del número escrito en binario.
    const ritmos = Array.from({ length: 6500 }, (_, i) => ({
      ...VERANO,
      nombre: 'x',
      compases: VERANO.compases.map((c, n) =>
        n === 7 ? { ...c, bombo: [...Array(13).keys()].filter((k) => (i >> k) & 1) } : c,
      ),
    }));
    const { nuevos } = compararCopia([], ritmos);
    const { almacen } = navegador([RECETA]);
    const inicio = performance.now();
    almacen.acciones.anadirRitmos(compararCopia([RECETA], ritmos).nuevos);
    expect(performance.now() - inicio).toBeLessThan(1000);
    expect(nuevos).toHaveLength(6500);
    expect(almacen.leer().ritmos).toHaveLength(6501);
  }, 120_000);

  test('[PRD 8.6] ni aunque hubiera que cambiar el nombre', () => {
    const b = navegador([VERANO_OTRO]);
    const copia = navegador([VERANO]).guardar();
    expect(b.recuperar(copia)).toEqual([1, 0]);
    expect(b.nombres()).toEqual(['Verano', 'Verano (2)']);
    expect(b.recuperar(copia)).toEqual([0, 1]);
    expect(b.recuperar(b.guardar())).toEqual([0, 2]);
  });

  test('[PRD 8.6] reconoce el nombre original al pasar por varios navegadores', () => {
    const a = navegador([VERANO]);
    const b = navegador([VERANO_OTRO]);
    b.recuperar(a.guardar());
    // De vuelta, «Verano (2)» es el «Verano» que ya había; solo es nuevo el otro.
    expect(a.recuperar(b.guardar())).toEqual([1, 1]);

    // En el tercero, los dos nombres ya son de otros ritmos.
    const c = navegador([
      { ...RECETA, id: 'c1', nombre: 'Verano' },
      { ...RECETA, id: 'c2', nombre: 'Verano (2)', bpm: 61 },
    ]);
    expect(c.recuperar(b.guardar())).toEqual([2, 0]);
    expect(c.nombres()).toEqual(['Verano', 'Verano (2)', 'Verano (3)', 'Verano (4)']);
    expect(c.recuperar(b.guardar())).toEqual([0, 2]);
    expect(c.recuperar(navegador([VERANO]).guardar())).toEqual([0, 1]);
  });

  test('[PRD 3.4] no cuentan el id, la fecha ni la forma de repetir, ni el orden de los datos', () => {
    const sonidos = Object.fromEntries(Object.entries(VERANO.sonidos).reverse());
    const igual = { ...VERANO, id: 'x', usado: 5, modo: 'compas', sonidos } as Ritmo;
    expect(compararCopia([VERANO], [igual])).toEqual({ nuevos: [], yaEstaban: 1 });
  });

  test('[PRD 3.4] con algún cambio sí se añade, con id nuevo y sin tocar el que había', () => {
    const { bombo } = VERANO.sonidos;
    for (const cambiado of [
      alternarCasilla(VERANO, 7, 'palmada', 1),
      { ...VERANO, bpm: 121 },
      { ...VERANO, sonidos: { ...VERANO.sonidos, bombo: { ...bombo, brillo: 99 } } },
      { ...VERANO, nombre: 'Otoño' },
    ]) {
      const b = navegador([VERANO]);
      expect(b.recuperar(crearCopia([cambiado], FECHA).texto)).toEqual([1, 0]);
      const { ritmos, actual } = b.almacen.leer();
      expect(ritmos[0]).toBe(VERANO);
      expect(actual).toBe(VERANO.id);
      expect(ritmos[1].id).not.toBe(VERANO.id);
    }
  });

  test('[PRD 3.4] repetidos dentro de la copia: el idéntico sobra; el distinto, no', () => {
    const b = navegador([RECETA]);
    const copia = crearCopia([VERANO, VERANO, VERANO_OTRO], FECHA).texto;
    expect(b.recuperar(copia)).toEqual([2, 1]);
    expect(b.nombres()).toEqual(['Receta en 30 segundos', 'Verano', 'Verano (2)']);
    expect(b.recuperar(copia)).toEqual([0, 3]);
  });

  test('[PRD 3.4] dos ritmos de la lista que suenan igual se conservan los dos', () => {
    const segundo = { ...VERANO, id: 'v2', nombre: 'Verano (2)', nombreOriginal: 'Verano' };
    const copia = crearCopia([VERANO, segundo], FECHA).texto;
    const b = navegador([RECETA]);
    expect(b.recuperar(copia)).toEqual([2, 0]);
    expect(b.recuperar(copia)).toEqual([0, 2]);
  });
});

test.each([
  [1, 3, 'Se ha añadido 1 ritmo. Otros 3 ya estaban.'],
  [2, 1, 'Se han añadido 2 ritmos. Otro ya estaba.'],
  [4, 0, 'Se han añadido 4 ritmos.'],
  [0, 1, 'No se ha añadido nada: su ritmo ya estaba.'],
  [0, 4, 'No se ha añadido nada: sus 4 ritmos ya estaban.'],
])('[PRD flujo 9] aviso con %i añadidos y %i que ya estaban', (nuevos, yaEstaban, texto) => {
  expect(resumenCopia(nuevos, yaEstaban)).toBe(texto);
});
