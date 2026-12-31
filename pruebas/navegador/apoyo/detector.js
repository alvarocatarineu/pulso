// Corre en el hilo de audio, así que mide lo que suena aunque la página esté frenada.
// Cuenta los bloques en orden: `currentFrame` a veces llega repetido y descolocaría un golpe. Solo
// sirve para adelantar la cuenta, que al abrir el audio empieza retrasada.
// Anota la muestra en la que empieza cada golpe: la primera con señal tras 20 ms de silencio.
const SILENCIO = 960;

class Detector extends AudioWorkletProcessor {
  callado = SILENCIO;
  pico = 0;
  siguiente = 0;

  process([entrada]) {
    const bloque = Math.max(this.siguiente, currentFrame);
    this.siguiente = bloque + 128;
    const muestras = entrada[0];
    if (!muestras) {
      this.callado += 128;
      return true;
    }
    for (let n = 0; n < muestras.length; n++) {
      const nivel = Math.abs(muestras[n]);
      if (nivel > this.pico) {
        this.pico = nivel;
        this.port.postMessage({ pico: nivel });
      }
      if (nivel < 1e-6) this.callado++;
      else {
        if (this.callado >= SILENCIO) this.port.postMessage({ golpe: bloque + n });
        this.callado = 0;
      }
    }
    return true;
  }
}

registerProcessor('detector', Detector);
