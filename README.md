# Pulso

Pulso es una caja de ritmos que se usa en el navegador del ordenador. Creas cuatro sonidos de percusión (bombo, caja, platillo y palmada), compones con ellos un ritmo de 8 compases y lo descargas como audio, por ejemplo para ponerlo en un vídeo.

## Qué hace

- **Componer:** marcas casillas para decidir cuándo suena cada sonido. Puedes copiar compases, vaciarlos, deshacer y rehacer.
- **Crear sonidos:** cada uno tiene tono, duración, brillo y volumen. Los genera Pulso: no usa grabaciones de nadie.
- **Escuchar:** el ritmo entero o un solo compás, en bucle, de 60 a 180 pulsos por minuto.
- **Guardar:** cada cambio se guarda solo. Puedes tener varios ritmos.
- **Descargar audio:** un archivo WAV (un formato de audio), con el ritmo repetido 1, 2 o 4 veces.

## Qué hace falta

- Un ordenador con **Windows**.
- **Google Chrome** o **Microsoft Edge**.
- **Node.js 22.12 o superior**, el programa que pone en marcha Pulso en tu ordenador. Se descarga de [nodejs.org](https://nodejs.org).

## Cómo abrirlo

1. Descarga el proyecto (en GitHub: botón **Code** y después **Download ZIP**) y descomprímelo.
2. Abre una **terminal** (una ventana donde se escriben órdenes) en esa carpeta. En el Explorador de archivos, entra en la carpeta donde veas el archivo `package.json`, haz clic derecho en un hueco y elige **Abrir en Terminal**.
3. Solo la primera vez, escribe esto y pulsa Intro. Descarga las piezas que Pulso necesita, así que hace falta internet:

   ```
   npm install
   ```

4. Para abrir Pulso, escribe:

   ```
   npm run dev
   ```

5. Abre <http://localhost:5173> en Chrome o Edge. `localhost` significa «este mismo ordenador».
6. Deja la terminal abierta mientras lo usas. Para cerrarlo, pulsa **Ctrl+C** en la terminal (si pregunta si quieres terminar, contesta `S`).

**Si PowerShell no deja usar `npm`** (dice que la ejecución de scripts está deshabilitada), escribe `npm.cmd` en lugar de `npm` (por ejemplo, `npm.cmd install`), o usa el programa **Símbolo del sistema** en vez de PowerShell.

**Si dice que el puerto 5173 está ocupado**, probablemente Pulso ya está en marcha en otra terminal. Úsalo desde allí o ciérralo antes.

## Dónde se guardan tus ritmos

Se guardan dentro del navegador, en tu ordenador. No hay cuentas ni se envían a ningún sitio.

Cada navegador y cada dirección web guardan lo suyo: lo que hagas en Chrome no aparece en Edge, y si borras los datos del navegador, se pierden.

Para no perderlos o llevarlos a otro navegador, abre **Mis ritmos** y pulsa **Guardar copia de seguridad**. Después, con **Recuperar copia**, eliges ese archivo. Recuperar añade ritmos; no sustituye los que ya tienes.

## Ritmos de muestra

1. Abre **Mis ritmos** y pulsa **Recuperar copia**.
2. Elige el archivo `pruebas/muestras/Copia de Pulso (muestras).json`, dentro de la carpeta del proyecto.

Se añaden cuatro ritmos: Cabecera, Cámara rápida, Receta en 30 segundos y Créditos.

## Para comprobar que todo funciona

No hace falta para usar Pulso. Cierra antes Pulso si lo tienes abierto.

| Orden | Qué hace |
|---|---|
| `npm run lint` | Revisa el código y su formato, sin cambiar nada |
| `npm test` | Prueba las reglas y los cálculos |
| `npm run build` | Prepara la versión final en la carpeta `dist` |
| `npm run test:navegador` | Prueba la versión final en Chrome y Edge (hacen falta los dos) |
| `npm run comprobar` | Hace la revisión y todas las pruebas seguidas |

## Carpetas

| Carpeta | Qué contiene |
|---|---|
| `src` | El programa: los ritmos, el sonido, el guardado, la pantalla y los estilos |
| `pruebas` | Las comprobaciones automáticas y los ritmos de muestra |

## Documentos

- [La idea](idea-de-pulso.md): de dónde parte Pulso.
- [Qué debe hacer](prd-de-pulso.md): la descripción completa.
- [El plan](PLAN.md): cómo se ha construido.
- [Las pruebas](pruebas/LEEME.md): qué se comprueba y dónde.

## Letras

Pulso usa las letras Bricolage Grotesque y Atkinson Hyperlegible Next, publicadas con la licencia libre SIL Open Font License (OFL).
