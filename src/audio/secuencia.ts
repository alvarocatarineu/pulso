import { CASILLAS, COMPASES, type Modo } from '../estado/tipos.ts';
import { FRECUENCIA } from './sonidos.ts';

/** Cuatro casillas por pulso: las muestras de una casilla son esto dividido entre los BPM. */
const MUESTRAS_A_1_BPM = (FRECUENCIA * 60) / 4;

/** Una casilla del ritmo colocada en el tiempo. */
export interface Paso {
  readonly compas: number;
  readonly casilla: number;
  readonly bpm: number;
  /**
   * Su sitio exacto es `ancla` más `desde` casillas a esa velocidad. El ancla solo se mueve al
   * cambiar de velocidad: si cada casilla se sumara a la anterior, se acumularía el redondeo.
   */
  readonly ancla: number;
  readonly desde: number;
}

/** Lo que decide por dónde sigue el ritmo. */
export interface Rumbo {
  readonly modo: Modo;
  readonly bpm: number;
  readonly compasAbierto: number;
}

/** Posición ideal en muestras, con decimales. */
export const posicion = ({ ancla, desde, bpm }: Paso): number =>
  ancla + (desde * MUESTRAS_A_1_BPM) / bpm;

export const primerPaso = ({ bpm, compasAbierto }: Rumbo, inicio: number): Paso => ({
  compas: compasAbierto,
  casilla: 0,
  bpm,
  ancla: inicio,
  desde: 0,
});

/** La casilla que va detrás. La anterior conserva la duración con la que empezó. */
export function siguientePaso(anterior: Paso, { modo, bpm, compasAbierto }: Rumbo): Paso {
  const casilla = (anterior.casilla + 1) % CASILLAS;
  let { compas } = anterior;
  if (casilla === 0) compas = modo === 'todo' ? (compas + 1) % COMPASES : compasAbierto;
  const seguido = { ...anterior, compas, casilla, desde: anterior.desde + 1 };
  return bpm === anterior.bpm ? seguido : { ...seguido, bpm, ancla: posicion(seguido), desde: 0 };
}
