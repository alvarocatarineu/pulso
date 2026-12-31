import { useEffect } from 'react';
import { useAvisar } from './avisos.tsx';
import { usePulso } from './contexto.tsx';
import { useGuardado } from './guardado.tsx';

/** Los avisos que no responden a un botón, sino a algo que ha fallado (PRD 5). */
export function useAvisosDeFallos(): void {
  const { motor } = usePulso();
  const { apartado } = useGuardado();
  const avisar = useAvisar();

  // Se escucha al motor directamente: un reintento que falla en el mismo instante borra y vuelve a
  // poner `fallo` antes de que React lo vea, y el aviso ya cerrado no volvería a salir.
  useEffect(() => {
    let habia = false;
    let quitar: (() => void) | undefined;
    function mirar() {
      const { fallo } = motor.leer();
      if (fallo === habia) return;
      habia = fallo;
      quitar?.();
      quitar = fallo
        ? avisar({
            error: true,
            titulo: 'No se puede reproducir el sonido',
            texto: 'Tu ritmo sigue igual. Vuelve a intentarlo; si no suena, recarga la página.',
          })
        : undefined;
    }
    mirar();
    const olvidar = motor.suscribir(mirar);
    return () => {
      olvidar();
      quitar?.();
    };
  }, [motor, avisar]);

  useEffect(() => {
    if (!apartado) return;
    avisar({
      error: true,
      titulo: 'Hay ritmos que no se han podido abrir',
      texto: 'No se ha borrado nada. Si tienes una copia, recupérala en «Mis ritmos».',
    });
  }, [apartado, avisar]);
}
