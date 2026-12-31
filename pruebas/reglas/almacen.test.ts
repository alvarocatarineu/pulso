import { describe, expect, test, vi } from 'vitest';
import { crearAlmacen, type EstadoInicial } from '../../src/estado/almacen.ts';
import { AJUSTES_INICIALES } from '../../src/estado/iniciales.ts';
import { compasVacio, crearRitmoEjemplo, crearRitmoNuevo } from '../../src/estado/ritmos.ts';
import { type Ritmo, SONIDOS } from '../../src/estado/tipos.ts';

function preparar(inicial?: EstadoInicial) {
  let hora = 1000;
  let id = 0;
  const almacen = crearAlmacen(inicial ?? { ritmos: [crearRitmoNuevo('a', 1, [])], actual: 'a' }, {
    ahora: () => ++hora,
    nuevoId: () => `id${++id}`,
  });
  const ritmo = () => {
    const { ritmos, actual } = almacen.leer();
    return ritmos.find((r) => r.id === actual) as Ritmo;
  };
  const nombres = () => almacen.leer().ritmos.map((r) => r.nombre);
  return { ...almacen, a: almacen.acciones, ritmo, nombres };
}

/** Deshace todo y devuelve cuántos pasos había. */
function contarPasos({ leer, a }: ReturnType<typeof preparar>): number {
  let pasos = 0;
  while (leer().puedeDeshacer) {
    a.deshacer();
    pasos++;
  }
  return pasos;
}

describe('Avisar a la pantalla', () => {
  test('[PLAN 1.1] leer devuelve lo mismo y no avisa si nada cambia', () => {
    const { leer, suscribir, a } = preparar();
    const fn = vi.fn();
    const baja = suscribir(fn);
    const antes = leer();
    a.vaciarCompas();
    a.vaciarRitmo();
    a.fijarBpm(120);
    a.moverBpm(120);
    a.soltarControl();
    a.cambiarModo('compas');
    a.abrirCompas(0);
    a.abrirCompas(8);
    a.elegirSonido('bombo');
    a.deshacer();
    a.rehacer();
    a.renombrarRitmo('a', 'Ritmo 1');
    a.abrirRitmo('no existe');
    a.borrarRitmo('no existe');
    a.anadirRitmos([]);
    expect(leer()).toBe(antes);
    expect(fn).not.toHaveBeenCalled();
    a.alternarCasilla('bombo', 0);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(leer()).not.toBe(antes);
    baja();
    a.alternarCasilla('bombo', 0);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('Deshacer y rehacer', () => {
  test('[PRD 3.1] 200 cambios al azar, deshacer 50 y rehacer 50 lo deja idéntico', () => {
    const p = preparar();
    let semilla = 20261230;
    const azar = (n: number) => {
      semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0;
      return Math.floor((semilla / 2 ** 32) * n);
    };
    const contenido = () => {
      const { compases, sonidos, bpm } = p.ritmo();
      return structuredClone({ compases, sonidos, bpm });
    };
    const estados = [contenido()];
    while (estados.length <= 200) {
      p.a.abrirCompas(azar(8));
      const sonido = SONIDOS[azar(4)];
      const antes = p.ritmo();
      [
        () => p.a.alternarCasilla(sonido, azar(16)),
        () => p.a.alternarCasilla(sonido, azar(16)),
        () => p.a.copiarCompas([azar(8), azar(8)]),
        () => p.a.vaciarCompas(),
        () => azar(4) === 0 && p.a.vaciarRitmo(),
        () => p.a.fijarBpm(60 + azar(121)),
        () => p.a.restablecerSonido(sonido),
        () => {
          const control = (['tono', 'duracion', 'brillo', 'volumen'] as const)[azar(4)];
          for (let i = 0; i < 3; i++) p.a.moverAjuste(sonido, control, azar(101));
          p.a.soltarControl();
        },
      ][azar(8)]();
      if (p.ritmo() !== antes) estados.push(contenido());
    }
    for (let i = 199; i >= 150; i--) {
      p.a.deshacer();
      expect(contenido()).toEqual(estados[i]);
    }
    expect(p.leer().puedeDeshacer).toBe(false);
    for (let i = 151; i <= 200; i++) {
      p.a.rehacer();
      expect(contenido()).toEqual(estados[i]);
    }
    expect(p.leer().puedeRehacer).toBe(false);
  });

  test('[PRD 3.1] casillas, copias, vaciados, sonidos y velocidad se deshacen', () => {
    const p = preparar();
    p.a.alternarCasilla('bombo', 0);
    p.a.copiarCompas([1, 2, 3]);
    p.a.vaciarCompas();
    p.a.vaciarRitmo();
    p.a.moverAjuste('caja', 'tono', 9);
    p.a.soltarControl();
    p.a.restablecerSonido('caja');
    p.a.fijarBpm(90);
    expect(contarPasos(p)).toBe(7);
    expect(p.ritmo()).toEqual(crearRitmoNuevo('a', 1, []));
  });

  test('[PRD 3.1] mover un control de un tirón es un solo paso', () => {
    const p = preparar();
    for (const n of [21, 40, 70]) p.a.moverAjuste('bombo', 'tono', n);
    expect(p.leer().puedeDeshacer).toBe(true);
    p.a.soltarControl();
    for (const n of [121, 130]) p.a.moverBpm(n);
    p.a.soltarControl();
    p.a.deshacer();
    expect(p.ritmo().bpm).toBe(120);
    expect(p.ritmo().sonidos.bombo.tono).toBe(70);
    p.a.deshacer();
    expect(p.ritmo().sonidos.bombo.tono).toBe(AJUSTES_INICIALES.bombo.tono);
    expect(p.leer().puedeDeshacer).toBe(false);
  });

  test('[PRD 3.1] dos tirones del mismo control son dos pasos', () => {
    const p = preparar();
    p.a.moverBpm(130);
    p.a.soltarControl();
    p.a.moverBpm(140);
    p.a.soltarControl();
    expect(contarPasos(p)).toBe(2);
  });

  test('[PRD 3.1] dos controles sin soltar son dos pasos', () => {
    const p = preparar();
    p.a.moverAjuste('bombo', 'tono', 50);
    p.a.moverAjuste('bombo', 'brillo', 50);
    p.a.moverAjuste('caja', 'brillo', 50);
    expect(contarPasos(p)).toBe(3);
  });

  test('[PRD 3.1] deshacer sin haber soltado recupera el valor de partida', () => {
    const p = preparar();
    p.a.moverBpm(130);
    p.a.moverBpm(150);
    p.a.deshacer();
    expect(p.ritmo().bpm).toBe(120);
    p.a.rehacer();
    expect(p.ritmo().bpm).toBe(150);
  });

  test('[PRD 3.1] un tirón que acaba donde empezó no deja paso ni borra lo rehacible', () => {
    const p = preparar();
    p.a.alternarCasilla('bombo', 0);
    p.a.deshacer();
    p.a.moverBpm(150);
    expect(p.leer()).toMatchObject({ puedeDeshacer: true, puedeRehacer: false });
    p.a.moverBpm(120);
    p.a.soltarControl();
    expect(p.leer()).toMatchObject({ puedeDeshacer: false, puedeRehacer: true });
  });

  test('[PRD 3.1] un cambio nuevo borra lo rehacible', () => {
    const p = preparar();
    p.a.alternarCasilla('bombo', 0);
    p.a.deshacer();
    p.a.alternarCasilla('bombo', 1);
    expect(p.leer().puedeRehacer).toBe(false);
  });

  test('[PRD 3.1] deshacer y rehacer abren el compás o el sonido afectado', () => {
    const p = preparar();
    p.a.abrirCompas(5);
    p.a.alternarCasilla('caja', 0);
    p.a.moverAjuste('palmada', 'tono', 1);
    p.a.soltarControl();
    p.a.abrirCompas(1);
    p.a.deshacer();
    expect(p.leer()).toMatchObject({ compasAbierto: 1, sonidoElegido: 'palmada' });
    p.a.elegirSonido('caja');
    p.a.deshacer();
    expect(p.leer()).toMatchObject({ compasAbierto: 5, sonidoElegido: 'caja' });
    p.a.abrirCompas(0);
    p.a.rehacer();
    expect(p.leer().compasAbierto).toBe(5);
    p.a.rehacer();
    expect(p.leer().sonidoElegido).toBe('palmada');
  });

  test('[PRD 3.1] una copia vuelve entera y abre el primer compás afectado', () => {
    const p = preparar();
    p.a.abrirCompas(6);
    p.a.alternarCasilla('bombo', 0);
    p.a.copiarCompas([7, 6, 4, 2]);
    p.a.deshacer();
    expect(p.leer().compasAbierto).toBe(2);
    expect(p.ritmo().compases.filter((c) => !compasVacio(c))).toHaveLength(1);
  });

  test('[PRD 3.1] deshacer un vaciado completo abre el primer compás que cambió', () => {
    const p = preparar();
    p.a.abrirCompas(6);
    p.a.alternarCasilla('bombo', 0);
    p.a.copiarCompas([3]);
    p.a.vaciarRitmo();
    p.a.deshacer();
    expect(p.leer().compasAbierto).toBe(3);
    expect(p.ritmo().compases[6].bombo).toEqual([0]);
    p.a.abrirCompas(0);
    p.a.rehacer();
    expect(p.leer().compasAbierto).toBe(3);
  });

  test('[PRD 3.1] modo, nombre, compás abierto y sonido elegido no entran en el historial', () => {
    const p = preparar();
    p.a.alternarCasilla('bombo', 0);
    p.a.cambiarModo('todo');
    p.a.renombrarRitmo('a', 'Verano');
    p.a.abrirCompas(3);
    p.a.elegirSonido('caja');
    expect(contarPasos(p)).toBe(1);
    expect(p.ritmo()).toMatchObject({ modo: 'todo', nombre: 'Verano' });
    expect(p.leer().sonidoElegido).toBe('caja');
  });

  test('[PRD 3.1] cada ritmo tiene su propio historial', () => {
    const p = preparar();
    p.a.moverBpm(150);
    p.a.nuevoRitmo();
    expect(p.leer().puedeDeshacer).toBe(false);
    p.a.alternarCasilla('caja', 3);
    p.a.abrirRitmo('a');
    expect(contarPasos(p)).toBe(1);
    expect(p.ritmo().bpm).toBe(120);
    p.a.abrirRitmo('id1');
    expect(p.ritmo().compases[0].caja).toEqual([3]);
    expect(p.leer().puedeDeshacer).toBe(true);
  });
});

describe('Lista de ritmos', () => {
  test('[PRD 4.5] sin nada guardado se abre el ritmo de ejemplo', () => {
    const { leer } = crearAlmacen();
    expect(leer().ritmos.map((r) => r.nombre)).toEqual(['Ritmo de ejemplo']);
    expect(leer()).toMatchObject({ actual: leer().ritmos[0].id, compasAbierto: 0 });
  });

  test('[PRD 3.4] un ritmo nuevo se abre primero, en el compás 1 y con el bombo', () => {
    const p = preparar();
    p.a.abrirCompas(4);
    p.a.elegirSonido('caja');
    p.a.nuevoRitmo();
    expect(p.nombres()).toEqual(['Ritmo 2', 'Ritmo 1']);
    expect(p.leer()).toMatchObject({ actual: 'id1', compasAbierto: 0, sonidoElegido: 'bombo' });
  });

  test('[PRD 3.4] abrir un ritmo lo pone primero, en el compás 1 y con el bombo', () => {
    const p = preparar();
    p.a.nuevoRitmo();
    p.a.abrirCompas(4);
    p.a.elegirSonido('caja');
    const usado = p.leer().ritmos[1].usado;
    p.a.abrirRitmo('a');
    expect(p.nombres()).toEqual(['Ritmo 1', 'Ritmo 2']);
    expect(p.leer()).toMatchObject({ actual: 'a', compasAbierto: 0, sonidoElegido: 'bombo' });
    expect(p.ritmo().usado).toBeGreaterThan(usado);
  });

  test('[PRD 3.4] el que se deja cuenta como usado hasta ahora y queda segundo', () => {
    const viejo = (id: string, usado: number) => ({
      ...crearRitmoNuevo(id, usado, []),
      nombre: id,
    });
    const dejar = {
      abrir: (p: ReturnType<typeof preparar>) => p.a.abrirRitmo('c'),
      crear: (p: ReturnType<typeof preparar>) => p.a.nuevoRitmo(),
      duplicar: (p: ReturnType<typeof preparar>) => p.a.duplicarRitmo('c'),
    };
    for (const accion of Object.values(dejar)) {
      const p = preparar({ ritmos: [viejo('a', 1), viejo('b', 3), viejo('c', 2)], actual: 'a' });
      accion(p);
      const { ritmos, actual } = p.leer();
      expect(ritmos[0].id).toBe(actual);
      expect(ritmos[1].id).toBe('a');
      expect(ritmos[1].usado).toBeGreaterThan(1000);
      expect(ritmos[1].usado).toBeLessThanOrEqual(ritmos[0].usado);
      expect(ritmos.find((r) => r.id === 'b')?.usado).toBe(3);
      // Al volver a Pulso, el orden es el mismo.
      const vuelta = preparar({ ritmos, actual });
      expect(vuelta.nombres()).toEqual(p.nombres());
    }
  });

  test('[PRD 3.4] duplicar abre una copia igual, sin historial y con número', () => {
    const original = {
      ...crearRitmoEjemplo('a', 1),
      nombre: 'Verano',
      nombreOriginal: 'Otoño',
      bpm: 90,
    };
    const p = preparar({ ritmos: [original], actual: 'a' });
    p.a.moverAjuste('caja', 'tono', 7);
    p.a.duplicarRitmo('a');
    const { compases, sonidos, bpm, modo } = p.leer().ritmos[1];
    expect(p.ritmo()).toMatchObject({ nombre: 'Verano (2)', compases, sonidos, bpm, modo });
    expect(p.ritmo()).not.toHaveProperty('nombreOriginal');
    expect(p.leer()).toMatchObject({ actual: 'id1', puedeDeshacer: false });
    p.a.moverAjuste('caja', 'tono', 60);
    p.a.alternarCasilla('caja', 0);
    expect(p.leer().ritmos[1]).toMatchObject({ compases, sonidos });
  });

  test('[PRD 3.4] borrar el abierto abre el más reciente', () => {
    const p = preparar();
    p.a.nuevoRitmo();
    p.a.nuevoRitmo();
    p.a.abrirCompas(4);
    p.a.borrarRitmo('id2');
    expect(p.leer()).toMatchObject({ actual: 'id1', compasAbierto: 0 });
    expect(p.nombres()).toEqual(['Ritmo 2', 'Ritmo 1']);
  });

  test('[PRD 3.4] borrar otro no cambia lo abierto', () => {
    const p = preparar();
    p.a.nuevoRitmo();
    p.a.abrirCompas(4);
    p.a.borrarRitmo('a');
    expect(p.leer()).toMatchObject({ actual: 'id1', compasAbierto: 4 });
  });

  test('[PRD 3.4] borrar el último crea «Ritmo 1» vacío', () => {
    const p = preparar({ ritmos: [crearRitmoEjemplo('e', 1)], actual: 'e' });
    p.a.moverBpm(90);
    p.a.borrarRitmo('e');
    expect(p.nombres()).toEqual(['Ritmo 1']);
    expect(p.ritmo()).toMatchObject({ bpm: 120, modo: 'compas', sonidos: AJUSTES_INICIALES });
    expect(p.ritmo().compases.every(compasVacio)).toBe(true);
    expect(p.leer().puedeDeshacer).toBe(false);
  });

  test('[PRD 3.4] renombrar recorta, numera y olvida el nombre original', () => {
    const recuperado = { ...crearRitmoNuevo('b', 0, []), nombre: 'Sol', nombreOriginal: 'Luna' };
    const p = preparar({ ritmos: [crearRitmoNuevo('a', 1, []), recuperado], actual: 'a' });
    p.a.renombrarRitmo('b', '  Ritmo 1 ');
    expect(p.nombres()).toEqual(['Ritmo 1', 'Ritmo 1 (2)']);
    expect(p.leer().ritmos[1]).not.toHaveProperty('nombreOriginal');
    p.a.renombrarRitmo('b', 'Ritmo 1 (2)');
    expect(p.nombres()).toEqual(['Ritmo 1', 'Ritmo 1 (2)']);
  });

  test('[PRD 5] un nombre en blanco conserva el anterior', () => {
    const p = preparar();
    p.a.renombrarRitmo('a', '   ');
    expect(p.nombres()).toEqual(['Ritmo 1']);
  });

  test('[PRD 3.4] recuperar añade sin sustituir ni cambiar el abierto', () => {
    const p = preparar();
    p.a.abrirCompas(4);
    const abierto = p.ritmo();
    p.a.anadirRitmos([
      { ...crearRitmoEjemplo('a', 5), nombre: 'Ritmo 1' },
      { ...crearRitmoEjemplo('z', 9999), nombre: 'Verano' },
    ]);
    expect(p.ritmo()).toBe(abierto);
    expect(p.leer()).toMatchObject({ actual: 'a', compasAbierto: 4 });
    expect(p.nombres()).toEqual(['Ritmo 1', 'Verano', 'Ritmo 1 (2)']);
    expect(p.leer().ritmos[2]).toMatchObject({ id: 'id1', nombreOriginal: 'Ritmo 1' });
    expect(p.leer().ritmos[1]).not.toHaveProperty('nombreOriginal');
  });

  test('[PRD 3.4] un ritmo recuperado no queda como usado en el futuro', () => {
    const p = preparar();
    p.a.anadirRitmos([{ ...crearRitmoEjemplo('z', 9e12), nombre: 'Verano' }]);
    expect(p.leer().ritmos[1].usado).toBe(1001);
    p.a.nuevoRitmo();
    p.a.abrirRitmo('a');
    expect(p.nombres()).toEqual(['Ritmo 1', 'Ritmo 2', 'Verano']);
  });

  test('[PRD 3.4] recuperar 6500 ritmos con el mismo nombre tarda menos de 1 segundo', () => {
    const p = preparar();
    const ritmo = { ...crearRitmoEjemplo('z', 1), nombre: 'x' };
    const lista = Array.from({ length: 6500 }, () => ritmo);
    const inicio = performance.now();
    p.a.anadirRitmos(lista);
    expect(performance.now() - inicio).toBeLessThan(1000);
    expect(new Set(p.nombres()).size).toBe(6501);
    expect(new Set(p.leer().ritmos.map((r) => r.id)).size).toBe(6501);
    expect(p.nombres()).toContain('x (6500)');
  });
});
