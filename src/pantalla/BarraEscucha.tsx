import { BPM_MAX, BPM_MIN, type Modo, type Ritmo } from '../estado/tipos.ts';
import styles from './BarraEscucha.module.css';
import { useBorrador } from './borrador.ts';
import { useMotor, usePulso, useVista } from './contexto.tsx';
import { IconoDeshacer, IconoRehacer, IconoReproducir } from './Iconos.tsx';
import { alternarReproduccion } from './teclas.ts';

const MODOS: readonly (readonly [Modo, string])[] = [
  ['todo', 'Todo el ritmo'],
  ['compas', 'Este compás'],
];

export function BarraEscucha() {
  const { almacen } = usePulso();
  const { ritmos, actual, puedeDeshacer, puedeRehacer } = useVista();
  const ritmo = ritmos.find((r) => r.id === actual) as Ritmo;

  return (
    <section aria-label="Escuchar" className={styles.barra}>
      <Reproducir />
      <Velocidad key={ritmo.id} bpm={ritmo.bpm} />
      {/* biome-ignore lint/a11y/useSemanticElements: un fieldset no admite bien la disposición en fila. */}
      <div role="group" aria-label="Repetir" className={styles.repetir}>
        <span className={styles.rotulo}>Repetir</span>
        <div className={styles.modos}>
          {MODOS.map(([modo, texto]) => (
            <button
              key={modo}
              type="button"
              aria-pressed={ritmo.modo === modo}
              onClick={() => almacen.acciones.cambiarModo(modo)}
            >
              {texto}
            </button>
          ))}
        </div>
      </div>
      {/* No se usa `disabled`: al agotarse los pasos, el teclado perdería el botón elegido. */}
      <div className={styles.historial}>
        <button
          type="button"
          className="boton"
          title="Ctrl+Z"
          aria-disabled={!puedeDeshacer}
          onClick={() => almacen.acciones.deshacer()}
        >
          <IconoDeshacer />
          Deshacer
        </button>
        <button
          type="button"
          className="boton"
          title="Ctrl+Y"
          aria-disabled={!puedeRehacer}
          onClick={() => almacen.acciones.rehacer()}
        >
          <IconoRehacer />
          Rehacer
        </button>
      </div>
    </section>
  );
}

function Reproducir() {
  const { motor } = usePulso();
  const sonando = useMotor((e) => e.sonando);
  return (
    <button
      type="button"
      className={styles.reproducir}
      data-sonando={sonando || undefined}
      title="Barra espaciadora"
      onClick={() => alternarReproduccion({ motor })}
    >
      <IconoReproducir sonando={sonando} />
      {sonando ? 'Parar' : 'Reproducir'}
    </button>
  );
}

function Velocidad({ bpm }: { bpm: number }) {
  const { almacen } = usePulso();
  const { borrador, escribir, fijar } = useBorrador((texto) => {
    // Un campo de número con texto que no lo es llega vacío: se conserva la velocidad.
    if (texto.trim()) almacen.acciones.fijarBpm(Number(texto));
  });
  const soltar = () => almacen.acciones.soltarControl();

  return (
    <div className={styles.velocidad}>
      <label htmlFor="bpm" className={styles.rotulo}>
        Velocidad
      </label>
      <input
        type="range"
        aria-label="Velocidad, con deslizador"
        min={BPM_MIN}
        max={BPM_MAX}
        value={bpm}
        onChange={(e) => {
          escribir(null);
          almacen.acciones.moverBpm(Number(e.target.value));
        }}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onKeyUp={soltar}
        onBlur={soltar}
      />
      <input
        id="bpm"
        type="number"
        min={BPM_MIN}
        max={BPM_MAX}
        value={borrador ?? bpm}
        onChange={(e) => escribir(e.target.value)}
        onBlur={fijar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <span title="Pulsos por minuto" className={styles.unidad}>
        BPM
      </span>
    </div>
  );
}
