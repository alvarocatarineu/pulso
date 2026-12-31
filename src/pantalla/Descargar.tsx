import { useEffect, useRef, useState } from 'react';
import { nombreArchivo, nombreBase, type Repeticiones } from '../audio/wav.ts';
import type { PedidoWav } from '../audio/wav.worker.ts';
import { causaMudo, contarVacios, duracionSegundos } from '../estado/ritmos.ts';
import { NOMBRE_MAX, type Ritmo } from '../estado/tipos.ts';
import { useAvisar } from './avisos.tsx';
import { useBorrador } from './borrador.ts';
import { usePulso, useVista } from './contexto.tsx';
import styles from './Descargar.module.css';
import { Dialogo } from './Dialogo.tsx';
import { descargarArchivo } from './descargarArchivo.ts';

const VECES: readonly Repeticiones[] = [1, 2, 4];

/** 48 000 muestras por segundo, 2 canales y 2 bytes cada una. */
const MB_POR_SEGUNDO = 0.192;

/** En el aviso, un nombre más largo que esto se acorta. */
const NOMBRE_EN_AVISO = 26;

const CAUSAS = {
  'sin-casillas': 'Marca alguna casilla y vuelve a intentarlo.',
  'volumen-cero': 'Los sonidos que usas tienen el volumen a cero.',
};

/** «10,7 segundos», «1 min» o «1 min 4 s». */
function duracionEnTexto(segundos: number): string {
  // Se redondea antes de elegir la forma, para que 59,96 no salga como «60 segundos».
  const decimas = Math.round(segundos * 10) / 10;
  if (decimas < 60) return `${decimas.toLocaleString('es-ES')} segundos`;
  const total = Math.round(segundos);
  const resto = total % 60;
  return `${Math.floor(total / 60)} min${resto ? ` ${resto} s` : ''}`;
}

function textoResumen(ritmo: Ritmo, repeticiones: Repeticiones): string {
  const segundos = duracionSegundos(ritmo, repeticiones);
  const megas = Math.max(1, Math.round(segundos * MB_POR_SEGUNDO));
  const base = `Archivo WAV de ${duracionEnTexto(segundos)}, unos ${megas} MB.`;
  const vacios = contarVacios(ritmo);
  if (vacios === 0 || causaMudo(ritmo)) return base;
  return vacios === 1
    ? `${base} Hay 1 compás vacío, que será silencio.`
    : `${base} Hay ${vacios} compases vacíos, que serán silencio.`;
}

function acortar(nombre: string): string {
  if (nombre.length <= NOMBRE_EN_AVISO) return nombre;
  // Un emoji ocupa dos posiciones: si el corte cae en medio, se quita entero.
  return `${nombre.slice(0, NOMBRE_EN_AVISO - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

/** Espera a que el navegador haya dibujado lo que se acaba de cambiar. */
const trasDibujar = () =>
  new Promise<void>((seguir) => requestAnimationFrame(() => setTimeout(seguir)));

export function Descargar({ alCerrar }: { alCerrar: () => void }) {
  const { almacen } = usePulso();
  const { ritmos, actual } = useVista();
  const avisar = useAvisar();
  const [repeticiones, setRepeticiones] = useState<Repeticiones>(1);
  const [preparando, setPreparando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const trabajo = useRef<Worker | null>(null);
  const abierta = useRef(true);
  const cancelar = useRef<HTMLButtonElement>(null);

  const ritmo = ritmos.find((r) => r.id === actual) as Ritmo;
  const causa = causaMudo(ritmo);
  const { borrador, escribir, fijar } = useBorrador((texto) =>
    almacen.acciones.renombrarRitmo(ritmo.id, texto),
  );

  useEffect(() => {
    abierta.current = true;
    return () => {
      abierta.current = false;
      trabajo.current?.terminate();
    };
  }, []);

  function calcular(pedido: PedidoWav): Promise<Uint8Array<ArrayBuffer>> {
    return new Promise((resolver, rechazar) => {
      const worker = new Worker(new URL('../audio/wav.worker.ts', import.meta.url), {
        type: 'module',
      });
      trabajo.current = worker;
      worker.onmessage = ({ data }) => resolver(data);
      worker.onerror = rechazar;
      worker.onmessageerror = rechazar;
      worker.postMessage(pedido);
    });
  }

  async function descargar() {
    if (preparando) return;
    // Si antes se pasó por «Cancelar», el nombre escrito sigue sin fijar.
    fijar();
    setFallo(false);
    setPreparando(true);
    try {
      await trasDibujar();
      // Se lee del almacén: el nombre puede haber cambiado al pulsar este mismo botón.
      const vista = almacen.leer();
      const elegido = vista.ritmos.find((r) => r.id === vista.actual) as Ritmo;
      const wav = await calcular({ ritmo: elegido, repeticiones });
      if (!abierta.current) return;
      descargarArchivo(new Blob([wav], { type: 'audio/wav' }), nombreArchivo(elegido.nombre));
      alCerrar();
      avisar({
        titulo: 'Audio descargado',
        texto: `«${acortar(nombreBase(elegido.nombre))}.wav» está en la carpeta de descargas de tu navegador.`,
      });
    } catch {
      setPreparando(false);
      setFallo(true);
    } finally {
      trabajo.current?.terminate();
      trabajo.current = null;
    }
  }

  return (
    <Dialogo
      forma="centro"
      nombre="Descargar audio"
      alCerrar={alCerrar}
      fijo={preparando}
      className={styles.descargar}
    >
      <h2>Descargar audio</h2>
      <div className={styles.campo}>
        <label htmlFor="nombre-descarga">Nombre</label>
        <input
          id="nombre-descarga"
          aria-describedby="nombre-descarga-nota"
          maxLength={NOMBRE_MAX}
          readOnly={preparando}
          value={borrador ?? ritmo.nombre}
          onChange={(e) => escribir(e.target.value)}
          onBlur={(e) => {
            // Al cancelar, con el botón o con el velo, lo escrito se descarta.
            const a = e.relatedTarget;
            if (a instanceof HTMLButtonElement && a !== cancelar.current) fijar();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              fijar();
            } else if (e.key === 'Escape' && borrador !== null) {
              // El primer Esc deshace lo escrito; el siguiente cierra la ventana.
              e.preventDefault();
              escribir(null);
            }
          }}
        />
        <span id="nombre-descarga-nota">También cambia el nombre del ritmo.</span>
      </div>
      <fieldset className={styles.veces} disabled={preparando}>
        <legend>Cuántas veces se repite</legend>
        <div>
          {VECES.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === repeticiones}
              onClick={() => setRepeticiones(n)}
            >
              <strong>{n === 1 ? '1 vez' : `${n} veces`}</strong>
              {duracionEnTexto(duracionSegundos(ritmo, n))}
            </button>
          ))}
        </div>
      </fieldset>
      <p className={styles.resumen}>{textoResumen(ritmo, repeticiones)}</p>
      {causa && (
        <p role="alert" className={styles.problema}>
          <strong>No hay nada que descargar todavía.</strong> {CAUSAS[causa]}
        </p>
      )}
      {fallo && (
        <p role="alert" className={styles.problema}>
          <strong>No se ha podido preparar el audio.</strong> Tu ritmo sigue igual: pulsa
          «Descargar» para volver a intentarlo.
        </p>
      )}
      <div className={styles.acciones}>
        <button
          ref={cancelar}
          type="button"
          className="boton"
          disabled={preparando}
          onClick={alCerrar}
        >
          Cancelar
        </button>
        <button
          type="button"
          className={styles.principal}
          disabled={causa !== null}
          // Mientras prepara no se desactiva del todo, para que el teclado no lo pierda.
          aria-disabled={preparando || undefined}
          onClick={descargar}
        >
          {preparando ? 'Preparando el audio…' : 'Descargar'}
        </button>
      </div>
    </Dialogo>
  );
}
