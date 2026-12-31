export const SONIDOS = ['bombo', 'caja', 'platillo', 'palmada'] as const;
export type SonidoId = (typeof SONIDOS)[number];

/** Los cuatro controles de un sonido, en números enteros de 0 a 100. */
export interface Ajustes {
  readonly tono: number;
  readonly duracion: number;
  readonly brillo: number;
  readonly volumen: number;
}

/** Casillas marcadas de cada sonido: números del 0 al 15, ordenados y sin repetir. */
export type Compas = Readonly<Record<SonidoId, readonly number[]>>;

export type Modo = 'todo' | 'compas';

export interface Ritmo {
  readonly id: string;
  readonly nombre: string;
  /** Siempre 8. */
  readonly compases: readonly Compas[];
  readonly sonidos: Readonly<Record<SonidoId, Ajustes>>;
  readonly bpm: number;
  readonly modo: Modo;
  /** Última vez que se abrió o se dejó por otro, en milisegundos (Date.now). */
  readonly usado: number;
  /** Nombre que tenía en la copia de seguridad, si al recuperarlo hubo que cambiarlo. */
  readonly nombreOriginal?: string;
}

export const COMPASES = 8;
export const CASILLAS = 16;
export const BPM_MIN = 60;
export const BPM_MAX = 180;
export const BPM_INICIAL = 120;
export const NOMBRE_MAX = 60;
export const PASOS_HISTORIAL = 50;
