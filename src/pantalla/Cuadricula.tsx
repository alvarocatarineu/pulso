import { type KeyboardEvent, memo, useState } from 'react';
import { compasVacio } from '../estado/ritmos.ts';
import { CASILLAS, type Ritmo, SONIDOS, type SonidoId } from '../estado/tipos.ts';
import { CopiarEn } from './CopiarEn.tsx';
import styles from './Cuadricula.module.css';
import { useMotor, usePulso, useVista } from './contexto.tsx';
import { useGolpeSuelto } from './golpe.ts';
import { Forma } from './Iconos.tsx';
import { NOMBRES } from './textos.ts';
import { Vaciar } from './Vaciar.tsx';

const PULSOS = [0, 1, 2, 3].map((p) => ({ p, casillas: [0, 1, 2, 3].map((k) => p * 4 + k) }));

const FLECHAS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const acotar = (n: number, max: number) => Math.min(max, Math.max(0, n));

/** La casilla que suena, solo si el compás que suena es el abierto. */
function useColumnaActiva(compasAbierto: number): number | null {
  return useMotor((e) => (e.sonando && e.compas === compasAbierto ? e.casilla : null));
}

export function Cuadricula() {
  const { ritmos, actual, compasAbierto, sonidoElegido } = useVista();
  const ritmo = ritmos.find((r) => r.id === actual) as Ritmo;
  const compas = ritmo.compases[compasAbierto];
  const [ventana, setVentana] = useState<'copiar' | 'vaciar' | null>(null);
  const alternar = (v: 'copiar' | 'vaciar') => setVentana((antes) => (antes === v ? null : v));
  const cerrar = () => setVentana(null);

  return (
    <main className={styles.zona}>
      <div className={styles.titulo}>
        <h2>Compás {compasAbierto + 1}</h2>
        {compasVacio(compas) && <p>Pulsa una casilla para añadir un golpe</p>}
        <div className={styles.acciones}>
          <div className={styles.accion}>
            <button
              type="button"
              className="boton"
              aria-expanded={ventana === 'copiar'}
              onClick={() => alternar('copiar')}
            >
              Copiar en…
            </button>
            {ventana === 'copiar' && <CopiarEn alCerrar={cerrar} />}
          </div>
          <div className={styles.accion}>
            <button
              type="button"
              className="boton"
              aria-expanded={ventana === 'vaciar'}
              onClick={() => alternar('vaciar')}
            >
              Vaciar
            </button>
            {ventana === 'vaciar' && <Vaciar alCerrar={cerrar} />}
          </div>
        </div>
      </div>
      <Columnas compasAbierto={compasAbierto} />
      <Filas compasAbierto={compasAbierto} compas={compas} elegido={sonidoElegido} />
    </main>
  );
}

function Columnas({ compasAbierto }: { compasAbierto: number }) {
  const activa = useColumnaActiva(compasAbierto);
  return (
    <div aria-hidden="true" className={styles.columnas}>
      {PULSOS.map(({ p, casillas }) => (
        <div key={p} className={styles.pulso}>
          {casillas.map((n) => (
            <span key={n} data-activa={n === activa || undefined}>
              {n + 1}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function Filas({
  compasAbierto,
  compas,
  elegido,
}: {
  compasAbierto: number;
  compas: Ritmo['compases'][number];
  elegido: SonidoId;
}) {
  const activa = useColumnaActiva(compasAbierto);
  // La única casilla a la que se llega con el tabulador: la última en la que se estuvo.
  const [foco, setFoco] = useState(0);

  function mover(e: KeyboardEvent<HTMLDivElement>) {
    const paso = FLECHAS[e.key];
    const id = (e.target as HTMLElement).dataset.casilla;
    if (!paso || id === undefined) return;
    e.preventDefault();
    const x = acotar((Number(id) % CASILLAS) + paso[0], CASILLAS - 1);
    const y = acotar(Math.floor(Number(id) / CASILLAS) + paso[1], SONIDOS.length - 1);
    e.currentTarget.querySelector<HTMLElement>(`[data-casilla="${y * CASILLAS + x}"]`)?.focus();
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset no reparte bien el alto entre las filas.
    <div role="group" aria-label="Cuadrícula" className={styles.filas} onKeyDown={mover}>
      {SONIDOS.map((sonido, y) => {
        const primera = y * CASILLAS;
        return (
          <Fila
            key={sonido}
            sonido={sonido}
            primera={primera}
            marcadas={compas[sonido]}
            elegida={sonido === elegido}
            activa={activa}
            foco={foco >= primera && foco < primera + CASILLAS ? foco - primera : null}
            alEnfocar={setFoco}
          />
        );
      })}
    </div>
  );
}

interface PropsFila {
  sonido: SonidoId;
  /** Número de la primera casilla de la fila, contando las 64 seguidas. */
  primera: number;
  marcadas: readonly number[];
  elegida: boolean;
  activa: number | null;
  foco: number | null;
  alEnfocar: (id: number) => void;
}

const Fila = memo(function Fila(props: PropsFila) {
  const { sonido, primera, marcadas, elegida, activa, foco, alEnfocar } = props;
  const { almacen } = usePulso();

  return (
    <div className={styles.fila}>
      <button
        type="button"
        className={styles.sonido}
        aria-pressed={elegida}
        title="Ver los controles de este sonido"
        onClick={() => almacen.acciones.elegirSonido(sonido)}
      >
        <Forma sonido={sonido} lado={22} />
        {NOMBRES[sonido]}
      </button>
      {PULSOS.map(({ p, casillas }) => (
        <div key={p} className={styles.pulso}>
          {casillas.map((x) => (
            <Casilla
              key={x}
              sonido={sonido}
              casilla={x}
              id={primera + x}
              marcada={marcadas.includes(x)}
              activa={activa === x}
              enfocable={foco === x}
              alEnfocar={alEnfocar}
            />
          ))}
        </div>
      ))}
    </div>
  );
});

interface PropsCasilla {
  sonido: SonidoId;
  casilla: number;
  id: number;
  marcada: boolean;
  activa: boolean;
  enfocable: boolean;
  alEnfocar: (id: number) => void;
}

const Casilla = memo(function Casilla(props: PropsCasilla) {
  const { sonido, casilla, id, marcada, activa, enfocable, alEnfocar } = props;
  const { almacen, motor } = usePulso();
  const [iluminada, sonar] = useGolpeSuelto(sonido);

  function alternar() {
    almacen.acciones.alternarCasilla(sonido, casilla);
    if (!marcada && !motor.leer().sonando) sonar();
  }

  return (
    <button
      type="button"
      className={styles.casilla}
      data-casilla={id}
      data-activa={activa || iluminada || undefined}
      tabIndex={enfocable ? 0 : -1}
      aria-label={`${NOMBRES[sonido]}, casilla ${casilla + 1}`}
      aria-pressed={marcada}
      onFocus={() => alEnfocar(id)}
      onClick={alternar}
    >
      {marcada && <Forma sonido={sonido} lado={34} />}
    </button>
  );
});
