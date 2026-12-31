import { useCallback, useEffect, useRef, useState } from 'react';
import type { SonidoId } from '../estado/tipos.ts';
import { usePulso } from './contexto.tsx';

const LUZ_MS = 180;

/** Hace sonar un golpe suelto y dice si hay que iluminar lo que lo ha provocado. */
export function useGolpeSuelto(sonido: SonidoId): readonly [boolean, () => void] {
  const { motor } = usePulso();
  const [iluminado, setIluminado] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(espera.current), []);

  const sonar = useCallback(() => {
    void motor.escuchar(sonido);
    clearTimeout(espera.current);
    setIluminado(true);
    espera.current = setTimeout(() => setIluminado(false), LUZ_MS);
  }, [motor, sonido]);

  return [iluminado, sonar];
}
