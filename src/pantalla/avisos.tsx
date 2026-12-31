import { createContext, type ReactNode, use, useCallback, useEffect, useState } from 'react';
import styles from './avisos.module.css';
import { usePulso } from './contexto.tsx';
import { IconoCerrar } from './Iconos.tsx';

interface DatosAviso {
  titulo: string;
  texto: string;
  /** Los de error no desaparecen solos. */
  error?: boolean;
}

const DURA_MS = 8000;

/** Devuelve cómo quitar ese aviso, si todavía es el que se ve. */
type FnAvisar = (aviso: DatosAviso) => () => void;

const Avisar = createContext<FnAvisar | null>(null);
const Actual = createContext<{ aviso: DatosAviso | null; cerrar: () => void } | null>(null);

/** Guarda el único aviso que se ve: el nuevo sustituye al anterior. */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<DatosAviso | null>(null);
  // Se copia para que repetir el mismo aviso vuelva a contar sus 8 segundos.
  const avisar = useCallback((nuevo: DatosAviso) => {
    const puesto = { ...nuevo };
    setAviso(puesto);
    return () => setAviso((visto) => (visto === puesto ? null : visto));
  }, []);
  const cerrar = useCallback(() => setAviso(null), []);

  useEffect(() => {
    if (!aviso || aviso.error) return;
    const espera = setTimeout(cerrar, DURA_MS);
    return () => clearTimeout(espera);
  }, [aviso, cerrar]);

  return (
    <Avisar value={avisar}>
      <Actual value={{ aviso, cerrar }}>{children}</Actual>
    </Avisar>
  );
}

export function useAvisar(): FnAvisar {
  const avisar = use(Avisar);
  if (!avisar) throw new Error('Falta el ProveedorAvisos de Pulso');
  return avisar;
}

const irALaPantalla = () => document.querySelector<HTMLElement>('[data-pantalla]')?.focus();

/** Va en el hueco `aviso` de la cabecera. */
export function Aviso() {
  const actual = use(Actual);
  const { dialogos } = usePulso();
  // El aviso se va solo a los 8 segundos, quizá con el teclado puesto en su botón de cerrar.
  const alQuitarse = useCallback((nodo: HTMLDivElement) => {
    return () => {
      if (nodo.contains(document.activeElement)) irALaPantalla();
    };
  }, []);
  if (!actual?.aviso) return null;
  const { aviso, cerrar } = actual;

  return (
    <div
      ref={alQuitarse}
      role={aviso.error ? 'alert' : 'status'}
      className={styles.aviso}
      data-aviso
      data-error={aviso.error}
    >
      <div>
        <strong>{aviso.titulo}</strong>
        {aviso.texto}
      </div>
      <button
        type="button"
        aria-label="Cerrar aviso"
        title="Cerrar"
        onClick={() => {
          // El botón desaparece con el aviso: que el teclado no se quede en ninguna parte.
          if (!dialogos.current) irALaPantalla();
          cerrar();
        }}
      >
        <IconoCerrar lado={16} />
      </button>
    </div>
  );
}
