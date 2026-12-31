import { CASILLAS, COMPASES, type Ritmo, SONIDOS, type SonidoId } from '../estado/tipos.ts';
import { posicion, primerPaso, siguientePaso } from './secuencia.ts';
import { FRECUENCIA, generarGolpe, mezclarGolpe } from './sonidos.ts';

export type Repeticiones = 1 | 2 | 4;

/** Muestras (15 ms) en las que se apaga lo que sigue sonando al acabar el archivo. */
const FUNDIDO_FINAL = 720;

const CANALES = 2;
const BYTES_MUESTRA = 2;
const BYTES_CUADRO = CANALES * BYTES_MUESTRA;
const CABECERA = 44;

/** Copia de un golpe que no cabe entero: dura `largo` muestras y termina en 0. */
function apagar(golpe: Float32Array, largo: number): Float32Array {
  const salida = golpe.slice(0, largo);
  for (let quedan = 0; quedan < Math.min(FUNDIDO_FINAL, largo); quedan++) {
    salida[largo - 1 - quedan] *= 0.5 - 0.5 * Math.cos((Math.PI * quedan) / FUNDIDO_FINAL);
  }
  return salida;
}

/** Los 8 compases seguidos, en mono y a 48 kHz, aunque el ritmo esté repitiendo uno solo. */
export function mezclar(ritmo: Ritmo, repeticiones: Repeticiones): Float32Array<ArrayBuffer> {
  // Los pasos los da el mismo código que en el motor: así cada golpe cae en la misma muestra.
  const rumbo = { modo: 'todo', bpm: ritmo.bpm, compasAbierto: 0 } as const;
  const inicios: Record<SonidoId, number[]> = { bombo: [], caja: [], platillo: [], palmada: [] };
  let paso = primerPaso(rumbo, 0);
  for (let n = 0; n < COMPASES * CASILLAS * repeticiones; n++) {
    for (const sonido of SONIDOS) {
      if (ritmo.compases[paso.compas][sonido].includes(paso.casilla)) {
        inicios[sonido].push(Math.round(posicion(paso)));
      }
    }
    paso = siguientePaso(paso, rumbo);
  }

  // El archivo acaba donde empezaría la vuelta siguiente.
  const mezcla = new Float32Array(Math.round(posicion(paso)));
  for (const sonido of SONIDOS) {
    if (inicios[sonido].length === 0) continue;
    const golpe = generarGolpe(sonido, ritmo.sonidos[sonido]);
    inicios[sonido].forEach((inicio, i, lista) => {
      const corte = lista[i + 1];
      const cabe = mezcla.length - inicio;
      // Solo el último golpe de cada sonido puede llegar al final: a los demás los corta el siguiente.
      const entero = corte !== undefined || golpe.length <= cabe;
      mezclarGolpe(mezcla, entero ? golpe : apagar(golpe, cabe), inicio, corte);
    });
  }
  return mezcla;
}

/** El archivo WAV completo: estéreo con los dos canales iguales, 48 kHz y 16 bits. */
export function crearWav(ritmo: Ritmo, repeticiones: Repeticiones): Uint8Array<ArrayBuffer> {
  const mezcla = mezclar(ritmo, repeticiones);
  const datos = mezcla.length * BYTES_CUADRO;
  const vista = new DataView(new ArrayBuffer(CABECERA + datos));
  const texto = (donde: number, letras: string) => {
    for (let i = 0; i < letras.length; i++) vista.setUint8(donde + i, letras.charCodeAt(i));
  };
  texto(0, 'RIFF');
  vista.setUint32(4, CABECERA - 8 + datos, true);
  texto(8, 'WAVE');
  texto(12, 'fmt ');
  vista.setUint32(16, 16, true); // Lo que ocupa este bloque.
  vista.setUint16(20, 1, true); // PCM: muestras sin comprimir.
  vista.setUint16(22, CANALES, true);
  vista.setUint32(24, FRECUENCIA, true);
  vista.setUint32(28, FRECUENCIA * BYTES_CUADRO, true);
  vista.setUint16(32, BYTES_CUADRO, true);
  vista.setUint16(34, BYTES_MUESTRA * 8, true);
  texto(36, 'data');
  vista.setUint32(40, datos, true);
  for (let n = 0; n < mezcla.length; n++) {
    // 32768 es lo que usa el navegador al leerlo: así vuelve con el mismo volumen.
    const valor = Math.max(-32768, Math.min(32767, Math.round(mezcla[n] * 32768)));
    const donde = CABECERA + n * BYTES_CUADRO;
    vista.setInt16(donde, valor, true);
    vista.setInt16(donde + BYTES_MUESTRA, valor, true);
  }
  return new Uint8Array(vista.buffer);
}

/** Nombres que Windows guarda para sí, también si llevan detrás un punto y algo más. */
const RESERVADO = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(?=\s*(\.|$))/i;

/** El nombre del ritmo, sin extensión, como lo admite Windows. */
export function nombreBase(nombre: string): string {
  const admitido = nombre
    // El navegador cambiaría también los invisibles, salvo el que une emojis (U+200D), y los
    // puntos del principio: se hace aquí para que el archivo se llame como dice el aviso.
    .replace(/[\\/:*?"<>|\p{Cc}]|(?!\u200d)\p{Cf}/gu, '-')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .replace(RESERVADO, '$1-');
  // Un nombre hecho solo de puntos se quedaría en nada.
  return admitido || '-';
}

export const nombreArchivo = (nombre: string): string => `${nombreBase(nombre)}.wav`;
