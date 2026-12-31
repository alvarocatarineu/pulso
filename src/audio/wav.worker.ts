// El archivo más largo tarda en calcularse lo bastante como para dejar la música sin golpes en un
// ordenador lento. Por eso se prepara fuera de la página.

import type { Ritmo } from '../estado/tipos.ts';
import { crearWav, type Repeticiones } from './wav.ts';

export interface PedidoWav {
  readonly ritmo: Ritmo;
  readonly repeticiones: Repeticiones;
}

self.onmessage = ({ data }: MessageEvent<PedidoWav>) => {
  const wav = crearWav(data.ritmo, data.repeticiones);
  self.postMessage(wav, { transfer: [wav.buffer] });
};
