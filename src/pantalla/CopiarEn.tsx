import { useState } from 'react';
import { compasVacio } from '../estado/ritmos.ts';
import type { Ritmo } from '../estado/tipos.ts';
import styles from './CopiarEn.module.css';
import { usePulso, useVista } from './contexto.tsx';
import { Dialogo } from './Dialogo.tsx';
import { IconoMarca } from './Iconos.tsx';

export function CopiarEn({ alCerrar }: { alCerrar: () => void }) {
  const { almacen } = usePulso();
  const { ritmos, actual, compasAbierto } = useVista();
  const { compases } = ritmos.find((r) => r.id === actual) as Ritmo;
  // Los vacíos vienen elegidos; copiar sobre uno con golpes hay que pedirlo (PRD 3.1).
  const [destinos, setDestinos] = useState<readonly number[]>(() =>
    [...compases.keys()].filter((i) => i !== compasAbierto && compasVacio(compases[i])),
  );

  const sustituidos = compases
    .map((compas, i) => (destinos.includes(i) && !compasVacio(compas) ? i + 1 : 0))
    .filter(Boolean);
  let aviso = 'Los vacíos ya están elegidos. Los que tienen golpes solo cambian si los eliges.';
  if (!destinos.length) aviso = 'Elige al menos un compás.';
  else if (sustituidos.length) aviso = `Se sustituirá lo que hay en: ${sustituidos.join(', ')}.`;

  function alternar(i: number) {
    setDestinos((d) => (d.includes(i) ? d.filter((q) => q !== i) : [...d, i]));
  }

  function copiar() {
    almacen.acciones.copiarCompas(destinos);
    alCerrar();
  }

  return (
    <Dialogo forma="junto" nombre="Copiar compás" alCerrar={alCerrar} className={styles.copiar}>
      <h2>Copiar el compás {compasAbierto + 1} en</h2>
      <div className={styles.destinos}>
        {compases.map((compas, i) => {
          const propio = i === compasAbierto;
          const elegido = destinos.includes(i);
          let nota = compasVacio(compas) ? 'vacío' : 'con golpes';
          if (propio) nota = 'abierto';
          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: son siempre 8 y no cambian de sitio.
              key={i}
              type="button"
              disabled={propio}
              aria-pressed={elegido}
              onClick={() => alternar(i)}
            >
              <span>
                <strong>{i + 1}</strong>
                {nota}
              </span>
              {elegido && <IconoMarca />}
            </button>
          );
        })}
      </div>
      <p role="status">{aviso}</p>
      <div className={styles.pie}>
        <button type="button" className="boton" onClick={alCerrar}>
          Cancelar
        </button>
        <button type="button" disabled={!destinos.length} onClick={copiar}>
          Copiar
        </button>
      </div>
    </Dialogo>
  );
}
