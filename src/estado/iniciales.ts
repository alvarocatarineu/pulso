import type { Ajustes, SonidoId } from './tipos.ts';

/** Sonidos que trae Pulso. Son los que recupera «Restablecer». */
export const AJUSTES_INICIALES: Readonly<Record<SonidoId, Ajustes>> = {
  bombo: { tono: 20, duracion: 45, brillo: 40, volumen: 85 },
  caja: { tono: 45, duracion: 30, brillo: 75, volumen: 75 },
  platillo: { tono: 65, duracion: 20, brillo: 75, volumen: 60 },
  palmada: { tono: 55, duracion: 35, brillo: 72, volumen: 75 },
};
