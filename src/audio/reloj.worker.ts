// Va aparte de la página porque Chrome frena los temporizadores de las pestañas ocultas,
// pero no los de un worker.

let intervalo: ReturnType<typeof setInterval> | undefined;

/** Recibe cada cuántos milisegundos debe avisar, o 0 para callar. */
self.onmessage = ({ data }: MessageEvent<number>) => {
  clearInterval(intervalo);
  if (data > 0) intervalo = setInterval(() => self.postMessage(null), data);
};
