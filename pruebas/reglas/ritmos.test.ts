import { describe, expect, test } from 'vitest';
import { AJUSTES_INICIALES } from '../../src/estado/iniciales.ts';
import * as reglas from '../../src/estado/ritmos.ts';
import { SONIDOS } from '../../src/estado/tipos.ts';

const vacio = reglas.crearRitmoNuevo('v', 1, []);
const ejemplo = reglas.crearRitmoEjemplo('e', 1);

describe('Componer', () => {
  test('[PRD 3.1] una casilla se marca y se desmarca, y quedan ordenadas', () => {
    let r = reglas.alternarCasilla(vacio, 2, 'caja', 10);
    r = reglas.alternarCasilla(r, 2, 'caja', 3);
    expect(r.compases[2].caja).toEqual([3, 10]);
    expect(reglas.alternarCasilla(r, 2, 'caja', 10).compases[2].caja).toEqual([3]);
    expect(reglas.contarVacios(r)).toBe(7);
    expect(reglas.contarVacios(vacio)).toBe(8);
  });

  test('[PRD 3.1] fuera de la cuadrícula no cambia nada', () => {
    expect(reglas.alternarCasilla(vacio, 0, 'caja', 16)).toBe(vacio);
    expect(reglas.alternarCasilla(vacio, 8, 'caja', 0)).toBe(vacio);
  });

  test('[PRD 3.1] copiar sustituye solo los compases elegidos', () => {
    let r = reglas.alternarCasilla(vacio, 0, 'bombo', 1);
    r = reglas.alternarCasilla(r, 3, 'palmada', 5);
    const copia = reglas.copiarCompas(r, 0, [3, 7]);
    expect(copia.compases[3]).toEqual(r.compases[0]);
    expect(copia.compases[7]).toEqual(r.compases[0]);
    expect(reglas.contarVacios(copia)).toBe(5);
    expect(r.compases[3].palmada).toEqual([5]);
  });

  test('[PRD 3.1] vaciar un compás o todo no cambia los sonidos', () => {
    const r = reglas.cambiarAjuste(ejemplo, 'caja', 'tono', 99);
    const uno = reglas.vaciarCompas(r, 4);
    expect(uno.compases.map(reglas.compasVacio).indexOf(true)).toBe(4);
    expect(reglas.contarVacios(uno)).toBe(1);
    const todo = reglas.vaciarRitmo(r);
    expect(reglas.contarVacios(todo)).toBe(8);
    expect(todo.sonidos).toBe(r.sonidos);
  });

  test('[PRD 3.1] un cambio que no cambia nada devuelve el mismo ritmo', () => {
    expect(reglas.copiarCompas(ejemplo, 0, [1, 2])).toBe(ejemplo);
    expect(reglas.vaciarCompas(vacio, 0)).toBe(vacio);
    expect(reglas.vaciarRitmo(vacio)).toBe(vacio);
    expect(reglas.cambiarAjuste(vacio, 'bombo', 'tono', AJUSTES_INICIALES.bombo.tono)).toBe(vacio);
    expect(reglas.restablecerSonido(vacio, 'bombo')).toBe(vacio);
    expect(reglas.cambiarBpm(vacio, 120)).toBe(vacio);
    expect(reglas.cambiarModo(vacio, 'compas')).toBe(vacio);
  });
});

describe('Sonidos', () => {
  test('[PRD 3.2] un ajuste cambia solo ese control, entero y de 0 a 100', () => {
    const r = reglas.cambiarAjuste(vacio, 'caja', 'brillo', 33.4);
    expect(r.sonidos).toEqual({
      ...AJUSTES_INICIALES,
      caja: { ...AJUSTES_INICIALES.caja, brillo: 33 },
    });
    expect(reglas.cambiarAjuste(vacio, 'caja', 'tono', 500).sonidos.caja.tono).toBe(100);
    expect(reglas.cambiarAjuste(vacio, 'caja', 'tono', -5).sonidos.caja.tono).toBe(0);
  });

  test('[PRD 3.2] restablecer afecta solo a ese sonido', () => {
    let r = vacio;
    for (const sonido of SONIDOS) r = reglas.cambiarAjuste(r, sonido, 'tono', 1);
    r = reglas.restablecerSonido(r, 'platillo');
    expect(r.sonidos.platillo).toEqual(AJUSTES_INICIALES.platillo);
    expect(r.sonidos.bombo.tono).toBe(1);
  });
});

describe('Escuchar', () => {
  test('[PRD 3.3] la velocidad es entera y usa el límite más cercano', () => {
    expect(reglas.cambiarBpm(vacio, 20).bpm).toBe(60);
    expect(reglas.cambiarBpm(vacio, 999).bpm).toBe(180);
    expect(reglas.cambiarBpm(vacio, 137.6).bpm).toBe(138);
    expect(reglas.cambiarBpm(vacio, Number.NaN)).toBe(vacio);
  });

  test('[PRD 3.3] se cambia la forma de repetir', () => {
    expect(reglas.cambiarModo(vacio, 'todo').modo).toBe('todo');
  });

  test('[PRD 3.5] los 8 compases duran 16, 32 y 64 segundos a 120 BPM', () => {
    expect([1, 2, 4].map((n) => reglas.duracionSegundos(vacio, n))).toEqual([16, 32, 64]);
    expect(reglas.duracionSegundos(reglas.cambiarBpm(vacio, 60))).toBe(32);
  });
});

describe('Nombres', () => {
  test('[PRD 3.4] un ritmo nuevo está vacío, a 120, con sonidos iniciales y nombre libre', () => {
    expect(vacio).toMatchObject({
      nombre: 'Ritmo 1',
      bpm: 120,
      modo: 'compas',
      sonidos: AJUSTES_INICIALES,
    });
    expect(vacio.compases).toHaveLength(8);
    expect(reglas.crearRitmoNuevo('x', 1, ['Ritmo 1', 'Ritmo 3']).nombre).toBe('Ritmo 2');
  });

  test('[PRD 5] un nombre repetido lleva el primer número libre', () => {
    expect(reglas.nombreLibre('Verano', new Set(['Otro']))).toBe('Verano');
    expect(reglas.nombreLibre('Verano', new Set(['Verano']))).toBe('Verano (2)');
    expect(reglas.nombreLibre('Verano (2)', new Set(['Verano', 'Verano (2)']))).toBe('Verano (3)');
  });

  test('[PRD 5] un número que es parte del nombre no se cambia', () => {
    const boda = 'Boda (2024)';
    expect(reglas.nombreLibre(boda, new Set([boda]))).toBe('Boda (2024) (2)');
    expect(reglas.nombreLibre(boda, new Set([boda, 'Boda (2024) (2)']))).toBe('Boda (2024) (3)');
    const largo = `${'a'.repeat(53)} (2024)`;
    expect(reglas.nombreLibre(largo, new Set([largo])).length).toBeLessThanOrEqual(60);
  });

  test.each(['\u200b', '\u200d\u2060', '\ufe0f', '\u3164', ' \u00ad ', `${'\u200b'.repeat(60)}a`])(
    '[PRD 5] un nombre sin nada visible cuenta como en blanco (%j)',
    (nombre) => {
      expect(reglas.limpiarNombre(nombre)).toBe('');
    },
  );

  test('[PRD 5] el nombre no pasa de 60 caracteres ni al numerarlo', () => {
    const largo = reglas.limpiarNombre(`  ${'a'.repeat(80)} `);
    expect(largo).toBe('a'.repeat(60));
    expect(reglas.nombreLibre(largo, new Set([largo]))).toBe(`${'a'.repeat(56)} (2)`);
    expect(reglas.limpiarNombre('   ')).toBe('');
    expect(reglas.limpiarNombre(`${'a'.repeat(59)}🥁`)).toBe('a'.repeat(59));
  });
});

test('[PRD 4.5] el ritmo de ejemplo es el del PRD en los 8 compases', () => {
  expect(ejemplo).toMatchObject({ nombre: 'Ritmo de ejemplo', bpm: 120, modo: 'todo' });
  expect(ejemplo.compases).toHaveLength(8);
  for (const compas of ejemplo.compases) {
    expect(compas).toEqual({
      bombo: [0, 4, 8, 12],
      caja: [],
      platillo: [2, 6, 10, 14],
      palmada: [4, 12],
    });
  }
});

test('[PRD 5] un ritmo mudo dice por qué lo es', () => {
  expect(reglas.causaMudo(vacio)).toBe('sin-casillas');
  expect(reglas.causaMudo(ejemplo)).toBeNull();
  let r = ejemplo;
  // La caja conserva su volumen, pero no tiene casillas: tampoco suena.
  for (const sonido of ['bombo', 'platillo', 'palmada'] as const) {
    expect(reglas.causaMudo(r)).toBeNull();
    r = reglas.cambiarAjuste(r, sonido, 'volumen', 0);
  }
  expect(reglas.causaMudo(r)).toBe('volumen-cero');
});
