import type { Ajustes, SonidoId } from '../estado/tipos.ts';

export const NOMBRES: Readonly<Record<SonidoId, string>> = {
  bombo: 'Bombo',
  caja: 'Caja',
  platillo: 'Platillo',
  palmada: 'Palmada',
};

export interface Control {
  readonly id: keyof Ajustes;
  readonly nombre: string;
  readonly min: string;
  readonly max: string;
  readonly ayuda: string;
}

export const CONTROLES: readonly Control[] = [
  {
    id: 'tono',
    nombre: 'Tono',
    min: 'Grave',
    max: 'Agudo',
    ayuda: 'Hace el sonido más grave o más agudo',
  },
  {
    id: 'duracion',
    nombre: 'Duración',
    min: 'Corto',
    max: 'Largo',
    ayuda: 'Hace que el golpe dure menos o más',
  },
  {
    id: 'brillo',
    nombre: 'Brillo',
    min: 'Apagado',
    max: 'Brillante',
    ayuda: 'Hace el sonido más apagado o más brillante',
  },
  {
    id: 'volumen',
    nombre: 'Volumen',
    min: 'No suena',
    max: 'Fuerte',
    ayuda: 'A cero, el sonido no suena',
  },
];

/** Cuántos ritmos de la copia se han añadido y cuántos ya estaban. */
export function resumenCopia(nuevos: number, yaEstaban: number): string {
  if (nuevos === 0) {
    return yaEstaban === 1
      ? 'No se ha añadido nada: su ritmo ya estaba.'
      : `No se ha añadido nada: sus ${yaEstaban} ritmos ya estaban.`;
  }
  const anadidos = nuevos === 1 ? 'Se ha añadido 1 ritmo.' : `Se han añadido ${nuevos} ritmos.`;
  if (yaEstaban === 0) return anadidos;
  return `${anadidos} ${yaEstaban === 1 ? 'Otro ya estaba.' : `Otros ${yaEstaban} ya estaban.`}`;
}
