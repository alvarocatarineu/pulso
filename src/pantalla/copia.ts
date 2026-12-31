import {
  COPIA_MAX_BYTES,
  compararCopia,
  copiaMasNueva,
  crearCopia,
  leerCopia,
} from '../guardado/copia.ts';
import { useAvisar } from './avisos.tsx';
import { usePulso } from './contexto.tsx';
import { descargarArchivo } from './descargarArchivo.ts';
import { resumenCopia } from './textos.ts';

/** Guardar y recuperar la copia de seguridad. Las dos avisan de cómo ha ido. */
export function useCopia() {
  const { almacen } = usePulso();
  const avisar = useAvisar();

  function guardarCopia(): void {
    const { nombre, texto } = crearCopia(almacen.leer().ritmos, new Date());
    descargarArchivo(new Blob([texto], { type: 'application/json' }), nombre);
    avisar({
      titulo: 'Copia de seguridad guardada',
      texto: `«${nombre.replace(/\.json$/, '')}» está en la carpeta de descargas de tu navegador.`,
    });
  }

  async function recuperarCopia(archivo: File): Promise<void> {
    // Si el archivo ya no existe o no se puede abrir, `text` falla: es otro archivo que no sirve.
    const texto = archivo.size > COPIA_MAX_BYTES ? '' : await archivo.text().catch(() => '');
    const copia = leerCopia(texto);
    if (!copia && copiaMasNueva(texto)) {
      avisar({
        error: true,
        titulo: 'No se ha podido recuperar la copia',
        texto: 'Esta copia es de una versión más nueva de Pulso. Tus ritmos siguen igual.',
      });
      return;
    }
    if (!copia) {
      avisar({
        error: true,
        titulo: 'Archivo dañado o que no es de Pulso',
        // Dos líneas como mucho: con tres, la pantalla ya no cabe sin desplazarse.
        texto: 'Tus ritmos siguen igual. Elige otro archivo que se llame «Copia de Pulso».',
      });
      return;
    }
    // Se mira ahora la lista, por si ha cambiado mientras se leía el archivo.
    const { nuevos, yaEstaban } = compararCopia(almacen.leer().ritmos, copia);
    almacen.acciones.anadirRitmos(nuevos);
    avisar({ titulo: 'Copia recuperada', texto: resumenCopia(nuevos.length, yaEstaban) });
  }

  return { guardarCopia, recuperarCopia };
}
