import type { ReactNode } from 'react';
import { NOMBRE_MAX, type Ritmo } from '../estado/tipos.ts';
import { useBorrador } from './borrador.ts';
import styles from './Cabecera.module.css';
import { usePulso, useVista } from './contexto.tsx';
import { useCopia } from './copia.ts';
import { useGuardado } from './guardado.tsx';
import { IconoDescargar, IconoGuardado, IconoLista } from './Iconos.tsx';

interface Props {
  onMisRitmos?: () => void;
  onDescargar?: () => void;
  /** Aviso informativo, entre el nombre y el indicador de guardado. */
  aviso?: ReactNode;
}

export function Cabecera({ onMisRitmos, onDescargar, aviso }: Props) {
  const { ritmos, actual } = useVista();
  const { guarda } = useGuardado();
  const { guardarCopia } = useCopia();
  const ritmo = ritmos.find((r) => r.id === actual) as Ritmo;

  return (
    <header className={styles.cabecera}>
      <h1 className={styles.marca}>Pulso</h1>
      <button type="button" className={`boton ${styles.ritmos}`} onClick={onMisRitmos}>
        <IconoLista />
        Mis ritmos
      </button>
      {/* La clave descarta lo escrito a medias si cambia el ritmo abierto. */}
      <Nombre key={ritmo.id} id={ritmo.id} nombre={ritmo.nombre} />
      {aviso}
      {guarda ? (
        <span className={styles.guardado}>
          <IconoGuardado />
          Guardado automático
        </span>
      ) : (
        <div role="alert" className={styles.noGuarda}>
          <strong>El navegador no deja guardar.</strong>
          <button type="button" onClick={guardarCopia}>
            Guardar copia de seguridad
          </button>
        </div>
      )}
      <button type="button" className={styles.descargar} onClick={onDescargar}>
        <IconoDescargar />
        Descargar audio
      </button>
    </header>
  );
}

function Nombre({ id, nombre }: { id: string; nombre: string }) {
  const { almacen } = usePulso();
  const { borrador, escribir, fijar } = useBorrador((texto) =>
    almacen.acciones.renombrarRitmo(id, texto),
  );
  const visible = borrador ?? nombre;

  return (
    <label className={styles.nombre} title="Pulsa para cambiar el nombre">
      <input
        aria-label="Nombre del ritmo"
        maxLength={NOMBRE_MAX}
        value={visible}
        style={{ width: `${Math.max(9, visible.length + 3)}ch` }}
        onChange={(e) => escribir(e.target.value)}
        onBlur={fijar}
        onKeyDown={(e) => {
          if (e.key === 'Escape') escribir(null);
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }}
      />
    </label>
  );
}
