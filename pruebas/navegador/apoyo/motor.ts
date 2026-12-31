import { crearMotor } from '../../../src/audio/motor.ts';
import { crearAlmacen } from '../../../src/estado/almacen.ts';
import { crearRitmoNuevo } from '../../../src/estado/ritmos.ts';

const nuevo = crearRitmoNuevo('a', 1, []);
const almacen = crearAlmacen({ ritmos: [nuevo], actual: 'a' });
const golpes: number[] = [];
const medidas = { pico: 0, mayorPausa: 0, ocultaSiempre: true };
let contexto: AudioContext | undefined;

const detector = new URL('./detector.js', import.meta.url).href;

const motor = crearMotor(almacen, {
  crearContexto() {
    const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    contexto = ctx;
    // Todo lo que el motor manda a los altavoces pasa también por el detector.
    const espia = ctx.createGain();
    espia.connect(ctx.destination);
    Object.defineProperty(ctx, 'destination', { value: espia });
    preparado = ctx.audioWorklet.addModule(detector).then(() => {
      const nodo = new AudioWorkletNode(ctx, 'detector', { numberOfOutputs: 0 });
      nodo.port.onmessage = ({ data }) => {
        if (data.pico) medidas.pico = data.pico;
        else golpes.push(data.golpe);
      };
      espia.connect(nodo);
    });
    return ctx;
  },
});
let preparado: Promise<void> | undefined;

// Un temporizador normal de la página: enseña cuánto la frena Chrome mientras está oculta.
let ultimo = performance.now();
setInterval(() => {
  const ahora = performance.now();
  medidas.mayorPausa = Math.max(medidas.mayorPausa, ahora - ultimo);
  ultimo = ahora;
}, 200);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) medidas.ocultaSiempre = false;
});

const prueba = {
  motor,
  acciones: almacen.acciones,
  golpes,
  medidas,
  preparado: () => preparado,
  tiempo: () => contexto?.currentTime ?? 0,
  contexto: () => contexto,
};
export type Prueba = typeof prueba;
Object.assign(window, { prueba });

// Un primer sonido abre el audio con el gesto de la persona y conecta el detector antes de medir.
document.querySelector('button')?.addEventListener('click', () => motor.escuchar('bombo'));
