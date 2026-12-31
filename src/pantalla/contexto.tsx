import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import type { EstadoMotor, Motor } from '../audio/contrato.ts';
import type { Almacen, Vista } from '../estado/almacen.ts';

interface Pulso {
  readonly almacen: Almacen;
  readonly motor: Motor;
  /** Cuántos diálogos hay abiertos. Es una referencia: consultarlo no debe redibujar nada. */
  readonly dialogos: { current: number };
}

const Contexto = createContext<Pulso | null>(null);

export function Proveedor({
  almacen,
  motor,
  children,
}: {
  almacen: Almacen;
  motor: Motor;
  children: ReactNode;
}) {
  const dialogos = useRef(0);
  const valor = useMemo(() => ({ almacen, motor, dialogos }), [almacen, motor]);
  return <Contexto value={valor}>{children}</Contexto>;
}

export function usePulso(): Pulso {
  const pulso = use(Contexto);
  if (!pulso) throw new Error('Falta el Proveedor de Pulso');
  return pulso;
}

export function useVista(): Vista {
  const { almacen } = usePulso();
  return useSyncExternalStore(almacen.suscribir, almacen.leer);
}

/**
 * Lo que suena. `elegir` debe devolver un valor suelto (número, sí o no): así el componente
 * solo se redibuja cuando cambia lo que de verdad usa, y no con cada casilla que avanza.
 */
export function useMotor<T extends number | boolean | null>(elegir: (estado: EstadoMotor) => T): T {
  const { motor } = usePulso();
  const suscribir = useCallback((avisar: () => void) => motor.suscribir(avisar), [motor]);
  return useSyncExternalStore(suscribir, () => elegir(motor.leer()));
}

/** Todo diálogo, panel o ventana lo llama, para que las teclas generales no actúen debajo. */
export function useDialogoAbierto(abierto: boolean): void {
  const { dialogos } = usePulso();
  useEffect(() => {
    if (!abierto) return;
    dialogos.current += 1;
    return () => {
      dialogos.current -= 1;
    };
  }, [abierto, dialogos]);
}
