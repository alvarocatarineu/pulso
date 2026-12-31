import { useState } from 'react';
import type { Motor } from '../audio/contrato.ts';
import type { Almacen } from '../estado/almacen.ts';
import styles from './App.module.css';
import { Aviso, ProveedorAvisos } from './avisos.tsx';
import { useAvisosDeFallos } from './avisosDeFallos.ts';
import { BarraEscucha } from './BarraEscucha.tsx';
import { Cabecera } from './Cabecera.tsx';
import { ControlesSonido } from './ControlesSonido.tsx';
import { Cuadricula } from './Cuadricula.tsx';
import { Proveedor } from './contexto.tsx';
import { Descargar } from './Descargar.tsx';
import { Mapa } from './Mapa.tsx';
import { MisRitmos } from './MisRitmos.tsx';
import { useTeclasGenerales } from './teclas.ts';

export function App({ almacen, motor }: { almacen: Almacen; motor: Motor }) {
  return (
    <Proveedor almacen={almacen} motor={motor}>
      <ProveedorAvisos>
        <Pantalla />
      </ProveedorAvisos>
    </Proveedor>
  );
}

function Pantalla() {
  useTeclasGenerales();
  useAvisosDeFallos();
  const [misRitmos, setMisRitmos] = useState(false);
  const [descargar, setDescargar] = useState(false);
  // El foco viene aquí al cerrar una ventana cuyo botón ya no existe.
  return (
    <div className={styles.pantalla} data-pantalla tabIndex={-1}>
      <Cabecera
        onDescargar={() => setDescargar(true)}
        onMisRitmos={() => setMisRitmos(true)}
        aviso={<Aviso />}
      />
      <BarraEscucha />
      <Mapa />
      <Cuadricula />
      <ControlesSonido />
      {descargar && <Descargar alCerrar={() => setDescargar(false)} />}
      {misRitmos && <MisRitmos alCerrar={() => setMisRitmos(false)} />}
    </div>
  );
}
