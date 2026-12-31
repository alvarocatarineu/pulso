import { useLayoutEffect, useRef, useState } from 'react';
import { NOMBRE_MAX, type Ritmo } from '../estado/tipos.ts';
import { useBorrador } from './borrador.ts';
import { usePulso, useVista } from './contexto.tsx';
import { useCopia } from './copia.ts';
import { Dialogo } from './Dialogo.tsx';
import { IconoCerrar, IconoDuplicar, IconoLapiz, IconoMas, IconoPapelera } from './Iconos.tsx';
import styles from './MisRitmos.module.css';

interface Props {
  alCerrar: () => void;
}

/** «hoy», «ayer» o la fecha; el año solo se dice si no es el actual. */
function cuando(usado: number): string {
  const fecha = new Date(usado);
  const ahora = new Date();
  const ayer = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1);
  if (fecha.toDateString() === ahora.toDateString()) return 'hoy';
  if (fecha.toDateString() === ayer.toDateString()) return 'ayer';
  const texto = fecha.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: fecha.getFullYear() === ahora.getFullYear() ? undefined : 'numeric',
  });
  return `el ${texto}`;
}

export function MisRitmos({ alCerrar }: Props) {
  const { almacen } = usePulso();
  const { ritmos, actual } = useVista();
  const { guardarCopia, recuperarCopia } = useCopia();
  const [porBorrar, setPorBorrar] = useState<Ritmo | null>(null);
  const selector = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  /** Posición del ritmo recién borrado, para dejar el teclado en el que ocupa su sitio. */
  const hueco = useRef<number | null>(null);

  // Va después de que la pregunta devuelva el foco a su botón, que ya no existe.
  useLayoutEffect(() => {
    if (hueco.current === null || porBorrar) return;
    const filas = lista.current?.children;
    const fila = filas?.[Math.min(hueco.current, filas.length - 1)];
    fila?.querySelector('button')?.focus();
    hueco.current = null;
  });

  function yCerrar(accion: () => void) {
    accion();
    alCerrar();
  }

  function borrar(id: string) {
    hueco.current = ritmos.findIndex((r) => r.id === id);
    almacen.acciones.borrarRitmo(id);
    setPorBorrar(null);
  }

  return (
    <Dialogo forma="panel" nombre="Mis ritmos" alCerrar={alCerrar} className={styles.panel}>
      <div className={styles.titulo}>
        <h2>Mis ritmos</h2>
        <button type="button" aria-label="Cerrar" title="Cerrar" onClick={alCerrar}>
          <IconoCerrar />
        </button>
      </div>
      <button
        type="button"
        className={styles.nuevo}
        onClick={() => yCerrar(almacen.acciones.nuevoRitmo)}
      >
        <IconoMas />
        Nuevo ritmo
      </button>
      <ul ref={lista} className={styles.lista}>
        {ritmos.map((ritmo) => (
          <Fila
            key={ritmo.id}
            ritmo={ritmo}
            abierto={ritmo.id === actual}
            // Elegir el que ya está abierto no debe pararlo ni llevarlo al compás 1.
            alAbrir={() =>
              ritmo.id === actual
                ? alCerrar()
                : yCerrar(() => almacen.acciones.abrirRitmo(ritmo.id))
            }
            alDuplicar={() => yCerrar(() => almacen.acciones.duplicarRitmo(ritmo.id))}
            alBorrar={() => setPorBorrar(ritmo)}
          />
        ))}
      </ul>
      <div className={styles.copia}>
        <p>
          La copia de seguridad sirve para no perder tus ritmos o pasarlos a otro navegador. Para
          compartir el audio, usa «Descargar audio».
        </p>
        <div>
          <button type="button" className="boton" onClick={() => yCerrar(guardarCopia)}>
            Guardar copia de seguridad
          </button>
          <button type="button" className="boton" onClick={() => selector.current?.click()}>
            Recuperar copia
          </button>
        </div>
        <input
          ref={selector}
          type="file"
          accept=".json"
          aria-label="Archivo de la copia"
          hidden
          tabIndex={-1}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            // Sin esto, volver a elegir el mismo archivo no haría nada.
            e.target.value = '';
            // Salga bien o mal se cierra el panel: el aviso está en la cabecera, y con el panel
            // abierto no se podría llegar a él con el teclado.
            if (archivo) recuperarCopia(archivo).then(alCerrar);
          }}
        />
      </div>
      {porBorrar && (
        <Dialogo
          forma="centro"
          alerta
          nombre="Borrar ritmo"
          alCerrar={() => setPorBorrar(null)}
          className={styles.pregunta}
        >
          <h2>¿Borrar «{porBorrar.nombre}»?</h2>
          <p>Se borrará con sus sonidos y no se puede deshacer.</p>
          <div>
            <button type="button" className="boton" onClick={() => setPorBorrar(null)}>
              Cancelar
            </button>
            <button type="button" className={styles.borrar} onClick={() => borrar(porBorrar.id)}>
              Borrar ritmo
            </button>
          </div>
        </Dialogo>
      )}
    </Dialogo>
  );
}

interface PropsFila {
  ritmo: Ritmo;
  abierto: boolean;
  alAbrir: () => void;
  alDuplicar: () => void;
  alBorrar: () => void;
}

function Fila({ ritmo, abierto, alAbrir, alDuplicar, alBorrar }: PropsFila) {
  const { almacen } = usePulso();
  const { id, nombre, bpm, usado } = ritmo;
  const { borrador, escribir, fijar } = useBorrador((texto) =>
    almacen.acciones.renombrarRitmo(id, texto),
  );
  const campo = useRef<HTMLInputElement>(null);
  const lapiz = useRef<HTMLButtonElement>(null);
  const editando = borrador !== null;

  useLayoutEffect(() => {
    if (editando) campo.current?.select();
  }, [editando]);

  return (
    <li className={styles.fila} data-abierto={abierto || undefined}>
      {editando ? (
        <input
          ref={campo}
          aria-label="Nombre nuevo"
          maxLength={NOMBRE_MAX}
          value={borrador}
          onChange={(e) => escribir(e.target.value)}
          onBlur={fijar}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            // Que Esc no cierre el panel y que Intro no pulse el lápiz al que pasa el foco.
            e.preventDefault();
            if (e.key === 'Escape') escribir(null);
            lapiz.current?.focus();
          }}
        />
      ) : (
        <button type="button" className={styles.abrir} aria-current={abierto} onClick={alAbrir}>
          <span>{nombre}</span>
          <span>
            {abierto ? 'Abierto ahora' : `Usado ${cuando(usado)}`}, {bpm} BPM
          </span>
        </button>
      )}
      <button
        ref={lapiz}
        type="button"
        className={styles.icono}
        aria-label={`Cambiar el nombre de ${nombre}`}
        title="Cambiar el nombre"
        onClick={() => escribir(nombre)}
      >
        <IconoLapiz />
      </button>
      <button
        type="button"
        className={styles.icono}
        aria-label={`Duplicar ${nombre}`}
        title="Duplicar"
        onClick={alDuplicar}
      >
        <IconoDuplicar />
      </button>
      <button
        type="button"
        className={styles.icono}
        aria-label={`Borrar ${nombre}`}
        title="Borrar"
        onClick={alBorrar}
      >
        <IconoPapelera />
      </button>
    </li>
  );
}
