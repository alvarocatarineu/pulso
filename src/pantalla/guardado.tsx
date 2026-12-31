import { createContext, type ReactNode, use, useSyncExternalStore } from 'react';
import type { EstadoGuardado, Guardado } from '../guardado/guardado.ts';

const Contexto = createContext<Guardado | null>(null);

export function ProveedorGuardado({
  guardado,
  children,
}: {
  guardado: Guardado;
  children: ReactNode;
}) {
  return <Contexto value={guardado}>{children}</Contexto>;
}

export function useGuardado(): EstadoGuardado {
  const guardado = use(Contexto);
  if (!guardado) throw new Error('Falta el ProveedorGuardado de Pulso');
  return useSyncExternalStore(guardado.suscribir, guardado.leer);
}
