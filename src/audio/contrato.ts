import type { SonidoId } from '../estado/tipos.ts';

export interface EstadoMotor {
  readonly sonando: boolean;
  /** Compás y casilla que se oyen ahora mismo, desde 0. Sin sonido, null. */
  readonly compas: number | null;
  readonly casilla: number | null;
  /** Último fallo al preparar o reproducir el audio. Se borra al volver a intentarlo. */
  readonly fallo: boolean;
}

/** Lo que la pantalla necesita del sonido. Sirve tal cual para useSyncExternalStore. */
export interface Motor {
  leer(): EstadoMotor;
  suscribir(avisar: () => void): () => void;
  /**
   * Adelanta el trabajo lento del primer sonido. Con `gesto`, la persona acaba de pulsar algo y ya
   * se puede encender el audio. Si falla, calla: ya avisará `reproducir`.
   */
  preparar(gesto: boolean): void;
  /** Empieza por el compás abierto. No rechaza: si algo falla, lo indica en `fallo`. */
  reproducir(): Promise<void>;
  parar(): void;
  /** Hace sonar un golpe suelto con los ajustes actuales. */
  escuchar(sonido: SonidoId): Promise<void>;
}
