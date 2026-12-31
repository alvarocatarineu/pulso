import { useEffect, useEffectEvent, useRef, useState } from 'react';

/**
 * Lo que se está escribiendo en un campo y aún no se ha fijado, o null si no se está escribiendo.
 * Al cerrar o recargar la página se fija solo, para no perderlo.
 */
export function useBorrador(aplicar: (texto: string) => void) {
  const [borrador, setBorrador] = useState<string | null>(null);
  // Puede hacer falta en el mismo instante en que cambia, antes de que React actualice `borrador`.
  const pendiente = useRef<string | null>(null);

  function escribir(texto: string | null): void {
    pendiente.current = texto;
    setBorrador(texto);
  }

  function fijar(): void {
    const texto = pendiente.current;
    escribir(null);
    if (texto !== null) aplicar(texto);
  }

  const alSalir = useEffectEvent(fijar);
  useEffect(() => {
    const salir = () => alSalir();
    // Con `capture` va antes que el guardado, que en este mismo suceso escribe por última vez.
    window.addEventListener('pagehide', salir, { capture: true });
    return () => window.removeEventListener('pagehide', salir, { capture: true });
  }, []);

  return { borrador, escribir, fijar };
}
