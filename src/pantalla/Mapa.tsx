import { memo } from 'react';
import { compasVacio } from '../estado/ritmos.ts';
import { type Compas, type Ritmo, SONIDOS } from '../estado/tipos.ts';
import { useMotor, usePulso, useVista } from './contexto.tsx';
import styles from './Mapa.module.css';

// Rayas tenues que marcan dónde caen las casillas de cada sonido.
const GUIA = [0, 1, 2, 3]
  .flatMap((y) => [0, 1, 2, 3].map((x) => `M${x * 32} ${y * 6 + 1.5}h29v1h-29z`))
  .join('');

const dibujar = (compas: Compas) =>
  SONIDOS.flatMap((sonido, y) => compas[sonido].map((x) => `M${x * 8} ${y * 6}h5v4h-5z`)).join('');

export function Mapa() {
  const { ritmos, actual, compasAbierto } = useVista();
  const ritmo = ritmos.find((r) => r.id === actual) as Ritmo;
  const sonando = useMotor((e) => (e.sonando ? e.compas : null));

  return (
    <nav aria-label="Mapa de los 8 compases" className={styles.mapa}>
      {ritmo.compases.map((compas, i) => (
        <Tarjeta
          // biome-ignore lint/suspicious/noArrayIndexKey: un compás es su posición.
          key={i}
          indice={i}
          compas={compas}
          abierto={i === compasAbierto}
          suena={i === sonando}
        />
      ))}
    </nav>
  );
}

interface Props {
  indice: number;
  compas: Compas;
  abierto: boolean;
  suena: boolean;
}

const Tarjeta = memo(function Tarjeta({ indice, compas, abierto, suena }: Props) {
  const { almacen } = usePulso();
  const num = indice + 1;
  const estado = abierto ? (suena ? 'Abierto, suena' : 'Abierto') : suena ? 'Suena' : '';
  const contenido = compasVacio(compas) ? 'vacío' : 'con golpes';

  return (
    <button
      type="button"
      className={styles.tarjeta}
      // Empieza por lo que se lee en la tarjeta, para que valga al pedirlo de viva voz (WCAG 2.5.3).
      aria-label={`Compás ${num}${abierto ? ', abierto' : ''}${suena ? ', suena' : ''}, ${contenido}`}
      aria-current={abierto}
      data-suena={suena || undefined}
      onClick={() => almacen.acciones.abrirCompas(indice)}
    >
      <span className={styles.rotulos}>
        <span>{num}</span> <span className={styles.estado}>{estado}</span>
      </span>
      <svg
        aria-hidden="true"
        width="100%"
        height="22"
        viewBox="0 0 128 22"
        preserveAspectRatio="none"
      >
        <path className={styles.guia} d={GUIA} />
        <path className={styles.golpes} d={dibujar(compas)} />
      </svg>
    </button>
  );
});
