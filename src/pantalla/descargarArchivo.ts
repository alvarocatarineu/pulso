/** El navegador empieza a leer el archivo después del clic; si se suelta antes, se pierde. */
const SOLTAR_MS = 60_000;

/** Deja un archivo en la carpeta de descargas del navegador. */
export function descargarArchivo(blob: Blob, nombre: string): void {
  const direccion = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = direccion;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(direccion), SOLTAR_MS);
}
