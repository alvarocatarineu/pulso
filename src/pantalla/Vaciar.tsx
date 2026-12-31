import { usePulso, useVista } from './contexto.tsx';
import { Dialogo } from './Dialogo.tsx';
import styles from './Vaciar.module.css';

export function Vaciar({ alCerrar }: { alCerrar: () => void }) {
  const { almacen } = usePulso();
  const { compasAbierto } = useVista();

  function vaciar(accion: () => void) {
    accion();
    alCerrar();
  }

  return (
    <Dialogo forma="junto" nombre="Vaciar" alCerrar={alCerrar} className={styles.vaciar}>
      <button type="button" className="boton" onClick={() => vaciar(almacen.acciones.vaciarCompas)}>
        Solo el compás {compasAbierto + 1}
      </button>
      <button type="button" className="boton" onClick={() => vaciar(almacen.acciones.vaciarRitmo)}>
        Todo el ritmo
      </button>
      <p>Los sonidos no cambian. Puedes volver atrás con Deshacer.</p>
    </Dialogo>
  );
}
