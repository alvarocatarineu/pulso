import { useEffect, useRef, useState } from 'react';
import type { Motor } from '../audio/contrato.ts';
import { crearMotor } from '../audio/motor.ts';
import { type Almacen, crearAlmacen } from '../estado/almacen.ts';
import {
  type Almacenamiento,
  almacenamientoLocal,
  cargarGuardado,
  conectarGuardado,
  type EstadoGuardado,
  type Guardado,
} from '../guardado/guardado.ts';
import { pedirTurno, vigilarRegreso } from '../guardado/turno.ts';
import { App } from './App.tsx';
import styles from './Arranque.module.css';
import { Proveedor } from './contexto.tsx';
import { Dialogo } from './Dialogo.tsx';
import { ProveedorGuardado } from './guardado.tsx';

interface Sesion {
  readonly almacen: Almacen;
  readonly motor: Motor;
  readonly guardado: Guardado;
}

/** Al fallar cada escritura, sale el aviso de que no se guarda y se propone hacer una copia. */
const soloLectura: Almacenamiento = {
  ...almacenamientoLocal,
  setItem() {
    throw new Error('Sin turno no se escribe');
  },
};

/**
 * En Windows, abrir el audio puede llevar un segundo. Se crea en cuanto la pantalla está quieta y se
 * enciende en el primer gesto, sea cual sea: antes, el navegador no deja.
 */
function adelantarAudio(motor: Motor): void {
  requestIdleCallback(() => motor.preparar(false), { timeout: 1000 });
  const quitar = new AbortController();
  for (const gesto of ['pointerdown', 'keydown'] as const) {
    window.addEventListener(
      gesto,
      () => {
        quitar.abort();
        motor.preparar(true);
      },
      { capture: true, signal: quitar.signal },
    );
  }
}

/**
 * Pide el turno y, si lo consigue, pone Pulso en marcha; si lo tiene otra pestaña, devuelve null.
 * Se llama fuera del dibujo: así hay un solo motor aunque React monte la pantalla dos veces.
 */
export async function abrirSesion(): Promise<Sesion | null> {
  const turno = await pedirTurno();
  if (turno === 'ocupado') return null;
  if (turno === 'mio') vigilarRegreso();
  const almacenamiento = turno === 'mio' ? almacenamientoLocal : soloLectura;
  // Seguidos, sin esperas de por medio: lo pide `conectarGuardado`.
  const almacen = crearAlmacen(cargarGuardado(almacenamiento));
  const guardado = conectarGuardado(almacen, almacenamiento);
  const motor = crearMotor(almacen);
  adelantarAudio(motor);
  return { almacen, guardado, motor };
}

/** Lo guardado, solo para verlo: ni suena ni se conecta al guardado. */
function crearMuestra(): Sesion {
  const parado = { sonando: false, compas: null, casilla: null, fallo: false };
  const guarda: EstadoGuardado = { guarda: true, apartado: false };
  const suscribir = () => () => {};
  return {
    almacen: crearAlmacen(cargarGuardado(almacenamientoLocal)),
    motor: {
      leer: () => parado,
      suscribir,
      preparar() {},
      reproducir: async () => {},
      parar() {},
      escuchar: async () => {},
    },
    guardado: { leer: () => guarda, suscribir },
  };
}

/** Cuántas veces más se pide el turno después de avisar de que sigue ocupado: unos 3 segundos. */
const REPETICIONES = 8;

export function Arranque({ inicial }: { inicial: Sesion | null }) {
  const [sesion, setSesion] = useState(inicial);
  if (!sesion) return <OtraPestana alAbrir={setSesion} />;
  return (
    <ProveedorGuardado guardado={sesion.guardado}>
      <App almacen={sesion.almacen} motor={sesion.motor} />
    </ProveedorGuardado>
  );
}

function OtraPestana({ alAbrir }: { alAbrir: (sesion: Sesion) => void }) {
  const [muestra] = useState(crearMuestra);
  const [aviso, setAviso] = useState('');
  const pidiendo = useRef(false);
  const abierta = useRef(false);

  // Las teclas generales de la pantalla de detrás escuchan en `window`. Se cortan justo antes,
  // en `document`, donde la ventana ya las ha recibido.
  useEffect(() => {
    const cortar = (e: KeyboardEvent) => e.stopPropagation();
    document.addEventListener('keydown', cortar);
    document.addEventListener('keyup', cortar);
    return () => {
      document.removeEventListener('keydown', cortar);
      document.removeEventListener('keyup', cortar);
    };
  }, []);

  async function reintentar() {
    if (pidiendo.current) return;
    pidiendo.current = true;
    // Se borra para que, si se repite, se vea y se lea otra vez.
    setAviso('');
    let sesion = await abrirSesion();
    pidiendo.current = false;
    if (!sesion) setAviso('Pulso sigue abierto en la otra pestaña.');
    // Con el ordenador cargado, el turno de una pestaña recién cerrada tarda más en liberarse.
    for (let i = 0; !sesion && !abierta.current && i < REPETICIONES; i++) {
      sesion = await abrirSesion();
    }
    if (!sesion) return;
    abierta.current = true;
    alAbrir(sesion);
  }

  return (
    <>
      <div inert>
        <ProveedorGuardado guardado={muestra.guardado}>
          <App almacen={muestra.almacen} motor={muestra.motor} />
        </ProveedorGuardado>
      </div>
      <Proveedor almacen={muestra.almacen} motor={muestra.motor}>
        <Dialogo
          forma="centro"
          alerta
          fijo
          nombre="Pulso ya está abierto en otra pestaña"
          alCerrar={() => {}}
          className={styles.ventana}
        >
          <h2>Pulso ya está abierto en otra pestaña</h2>
          <p>
            Sigue allí, o cierra esa pestaña y pulsa «Reintentar» para continuar en esta. Así no se
            pierden cambios.
          </p>
          <div className={styles.pie}>
            <p role="status">{aviso}</p>
            <button type="button" onClick={reintentar}>
              Reintentar
            </button>
          </div>
        </Dialogo>
      </Proveedor>
    </>
  );
}
