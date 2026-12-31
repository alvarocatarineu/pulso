import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogoAbierto } from './contexto.tsx';
import styles from './Dialogo.module.css';

const ENFOCABLES = 'a[href], button, input, select, textarea, [tabindex]';

/** Las ventanas abiertas, en el orden en que se abrieron: el teclado es de la última. */
const pila: HTMLElement[] = [];

interface Props {
  /** 'junto': bajo su botón, sin velo. 'centro': con velo. 'panel': lateral izquierdo con velo. */
  forma: 'junto' | 'centro' | 'panel';
  /** Nombre accesible. */
  nombre: string;
  /** Cancelar: Esc, pulsar el velo o, en 'junto', pulsar fuera. */
  alCerrar: () => void;
  /** Para las preguntas que piden una decisión. */
  alerta?: boolean;
  /** No se deja cancelar: mientras se prepara algo o si es obligatorio. */
  fijo?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * La base de todas las ventanas de Pulso. Está abierta mientras se dibuja: para cerrarla, se deja
 * de dibujar. Una 'junto' va dentro de un contenedor con `position: relative`, junto a su botón.
 * No usa <dialog> porque Chrome deja cerrarlo con un segundo Esc aunque se intente impedir.
 */
export function Dialogo(props: Props) {
  const { forma, nombre, alCerrar, alerta, fijo, className, children } = props;
  const caja = useRef<HTMLDivElement>(null);
  // Se anota al primer dibujo, antes de que nada de dentro se lleve el foco.
  const [origen] = useState(() => document.activeElement as HTMLElement | null);
  const cancelar = useRef(() => {});
  useDialogoAbierto(true);

  useLayoutEffect(() => {
    cancelar.current = () => {
      if (!fijo) alCerrar();
    };
  });

  useLayoutEffect(() => {
    const nodo = caja.current as HTMLDivElement;
    pila.push(nodo);
    if (!nodo.contains(document.activeElement)) nodo.focus();
    return () => {
      pila.splice(pila.indexOf(nodo), 1);
      // Cuando se ejecuta esto, el navegador todavía no ha quitado la ventana.
      const foco = document.activeElement;
      if (foco && foco !== document.body && !nodo.contains(foco)) return;
      origen?.focus();
      if (document.activeElement !== origen) {
        document.querySelector<HTMLElement>('[data-pantalla]')?.focus();
      }
    };
  }, [origen]);

  useEffect(() => {
    const nodo = caja.current as HTMLDivElement;
    const esLaDeArriba = () => pila.at(-1) === nodo;

    function tecla(e: KeyboardEvent) {
      // Si un campo de dentro ya ha usado la tecla, no es para la ventana.
      if (e.defaultPrevented || !esLaDeArriba()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelar.current();
      } else if (e.key === 'Tab') {
        const paradas = [...nodo.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
          (el) => el.tabIndex >= 0 && !el.matches(':disabled'),
        );
        const aqui = paradas.indexOf(document.activeElement as HTMLElement);
        const enElBorde = e.shiftKey ? aqui <= 0 : aqui === -1 || aqui === paradas.length - 1;
        if (!enElBorde) return;
        e.preventDefault();
        (paradas.at(e.shiftKey ? -1 : 0) ?? nodo).focus();
      }
    }

    // Su propio botón queda fuera: es él quien la cierra, y si no volvería a abrirse.
    function fuera(e: PointerEvent) {
      const destino = e.target as Node;
      if (esLaDeArriba() && !nodo.contains(destino) && !origen?.contains(destino)) {
        cancelar.current();
      }
    }

    document.addEventListener('keydown', tecla);
    if (forma === 'junto') document.addEventListener('pointerdown', fuera);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('pointerdown', fuera);
    };
  }, [forma, origen]);

  const ventana = (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: el papel es dialog o alertdialog.
    <div
      ref={caja}
      role={alerta ? 'alertdialog' : 'dialog'}
      aria-label={nombre}
      aria-modal={forma !== 'junto' || undefined}
      tabIndex={-1}
      className={[styles.ventana, styles[forma], className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
  if (forma === 'junto') return ventana;

  return createPortal(
    <div className={styles.fondo}>
      <div aria-hidden="true" className={styles.velo} onClick={() => cancelar.current()} />
      {ventana}
    </div>,
    document.body,
  );
}
