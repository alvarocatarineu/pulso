import { useRef } from 'react';
import type { Ritmo, SonidoId } from '../estado/tipos.ts';
import styles from './ControlesSonido.module.css';
import { usePulso, useVista } from './contexto.tsx';
import { useGolpeSuelto } from './golpe.ts';
import { Forma } from './Iconos.tsx';
import { CONTROLES, type Control, NOMBRES } from './textos.ts';

export function ControlesSonido() {
  const { almacen, motor } = usePulso();
  const { ritmos, actual, sonidoElegido: sonido } = useVista();
  const ajustes = (ritmos.find((r) => r.id === actual) as Ritmo).sonidos[sonido];
  const [iluminado, sonar] = useGolpeSuelto(sonido);

  function oirCambio() {
    if (!motor.leer().sonando) sonar();
  }

  return (
    <section aria-label="Sonido elegido" className={styles.panel}>
      <div className={styles.elegido}>
        <h2>
          <Forma sonido={sonido} lado={20} />
          Sonido: {NOMBRES[sonido]}
        </h2>
        <div className={styles.botones}>
          <button
            type="button"
            className="boton"
            data-sonando={iluminado || undefined}
            onClick={sonar}
          >
            Escuchar
          </button>
          <button
            type="button"
            className="boton"
            title="Vuelve al sonido que trae Pulso"
            onClick={() => almacen.acciones.restablecerSonido(sonido)}
          >
            Restablecer
          </button>
        </div>
      </div>
      {CONTROLES.map((control) => (
        // La clave incluye el sonido para que un tirón no pase de un sonido a otro.
        <Deslizador
          key={`${sonido}.${control.id}`}
          sonido={sonido}
          control={control}
          valor={ajustes[control.id]}
          alCambiar={oirCambio}
        />
      ))}
    </section>
  );
}

interface Props {
  sonido: SonidoId;
  control: Control;
  valor: number;
  /** Se llama al soltar, solo si el valor es otro que al empezar. */
  alCambiar: () => void;
}

function Deslizador({ sonido, control, valor, alCambiar }: Props) {
  const { almacen } = usePulso();
  const inicio = useRef<number | null>(null);

  function soltar() {
    almacen.acciones.soltarControl();
    const cambiado = inicio.current !== null && inicio.current !== valor;
    inicio.current = null;
    if (cambiado) alCambiar();
  }

  return (
    <label className={styles.control} title={control.ayuda}>
      <span className={styles.nombre}>
        <span>{control.nombre}</span>
        <span className={styles.valor}>{valor}</span>
      </span>
      <input
        type="range"
        min="0"
        max="100"
        aria-label={control.nombre}
        value={valor}
        onChange={(e) => {
          inicio.current ??= valor;
          almacen.acciones.moverAjuste(sonido, control.id, Number(e.target.value));
        }}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onKeyUp={soltar}
        onBlur={soltar}
      />
      <span className={styles.extremos}>
        <span>{control.min}</span>
        <span>{control.max}</span>
      </span>
    </label>
  );
}
