import { useLayoutEffect } from 'react';
import { usePulso } from './contexto.tsx';

const SIN_ESCRITURA = ['range', 'button', 'checkbox', 'radio'];

/** En un campo de texto o de número, las teclas son del campo. */
function esCampo(destino: EventTarget | null): boolean {
  if (destino instanceof HTMLInputElement) return !SIN_ESCRITURA.includes(destino.type);
  if (destino instanceof HTMLTextAreaElement) return true;
  return destino instanceof HTMLElement && destino.isContentEditable;
}

export function alternarReproduccion({ motor }: Pick<ReturnType<typeof usePulso>, 'motor'>): void {
  if (motor.leer().sonando) motor.parar();
  else void motor.reproducir();
}

/** Las teclas que pueden cambiar de sitio el elemento elegido. */
const MUEVEN = /^(Tab|Enter|Escape|Arrow)/;

/**
 * Chrome no desplaza la página hacia lo elegido si ya asoma un poco, y en una ventana pequeña
 * (o con mucho zoom) podría quedar casi todo fuera.
 */
function traerALaVista(e: KeyboardEvent): void {
  if (!MUEVEN.test(e.key)) return;
  document.activeElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Barra espaciadora, Ctrl+Z y Ctrl+Y (PRD 4.4). */
export function useTeclasGenerales(): void {
  const { almacen, motor, dialogos } = usePulso();

  // Antes de que se vea la pantalla: así no se pierde una tecla pulsada en cuanto aparece.
  useLayoutEffect(() => {
    const ajena = (e: KeyboardEvent) =>
      e.defaultPrevented || e.altKey || dialogos.current > 0 || esCampo(e.target);

    function pulsar(e: KeyboardEvent) {
      if (ajena(e)) return;
      const mando = e.ctrlKey || e.metaKey;
      const tecla = e.key.toLowerCase();
      if (tecla === ' ' && !mando) {
        // Impide además que se active el botón que tenga el foco.
        e.preventDefault();
        if (!e.repeat) alternarReproduccion({ motor });
      } else if (mando && !e.shiftKey && (tecla === 'z' || tecla === 'y')) {
        e.preventDefault();
        if (tecla === 'z') almacen.acciones.deshacer();
        else almacen.acciones.rehacer();
      }
    }

    // Algunos navegadores pulsan el botón al soltar el espacio, no al apretarlo.
    function soltar(e: KeyboardEvent) {
      if (e.key === ' ' && !ajena(e)) e.preventDefault();
    }

    window.addEventListener('keydown', pulsar);
    window.addEventListener('keyup', soltar);
    window.addEventListener('keyup', traerALaVista);
    return () => {
      window.removeEventListener('keydown', pulsar);
      window.removeEventListener('keyup', soltar);
      window.removeEventListener('keyup', traerALaVista);
    };
  }, [almacen, motor, dialogos]);
}
