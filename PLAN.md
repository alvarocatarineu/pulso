# Plan de construcción de Pulso

30-12-2026 · Capítulo 5 del libro. **Estado: aprobado y construido el 30-12-2026**, a petición de la persona sin detenerse en las paradas. El resultado está en el apartado 9.

Sale de `prd-de-pulso.md`, `idea-de-pulso.md` y el [diseño aprobado](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ). Si este plan contradice al PRD, manda el PRD.

## 1. El plan en un minuto

Son 7 fases y 26 tareas. Al final de casi todas las fases hay algo que puedes ver u oír, y Claude se detiene para que lo pruebes.

| Fase | Qué se consigue | Qué pruebas tú |
|---|---|---|
| 0. Preparar | El ordenador y la carpeta quedan listos | Se abre una página en blanco con el nombre «Pulso» |
| 1. Base | Las reglas del ritmo y los cuatro sonidos | Escuchas los sonidos y dices si te gustan |
| 2. Componer y escuchar | La pantalla principal, con sonido | Haces un ritmo y lo oyes |
| 3. Guardar | Mis ritmos y copia de seguridad | Cierras, vuelves y todo sigue ahí |
| 4. Descargar | El audio WAV | Lo colocas en Google Vids |
| 5. Pulir | Avisos de error, teclado y aspecto | Comparas con el diseño |
| 6. Revisar | Todo comprobado y corregido | Empiezas las ocho pruebas del PRD (capítulo 6) |

**Palabras que aparecen aquí**
- **Modelo:** cada versión de Claude. Unos razonan mejor y otros gastan menos.
- **Subagente:** un ayudante de Claude que recibe una sola tarea, la hace y devuelve el resultado.
- **Coordinador:** el Claude con el que hablas. Reparte las tareas, comprueba lo que vuelve y te informa.
- **Prueba automática:** un pequeño programa que usa Pulso y avisa si algo no funciona.
- **Commit y push:** guardar una versión en tu ordenador y subirla a GitHub.

## 2. Con qué se construye

| Herramienta | Para qué sirve | Por qué esta |
|---|---|---|
| **Node.js 24 LTS** | Hace funcionar las demás en tu ordenador | Es una versión con soporte prolongado |
| **Vite 8** y **TypeScript 7** | Vite muestra la app mientras se construye y prepara la versión final. TypeScript es el lenguaje: avisa de muchos errores antes de abrir la app | Poca configuración |
| **React 19** | Dibuja la pantalla y la mantiene al día | El diseño ya está dividido en piezas parecidas a las suyas |
| **Vitest 5** y **Playwright 1.66** | Pruebas automáticas: el primero prueba las reglas; el segundo maneja Chrome y Edge como una persona | Cubren cálculos y pantalla |
| **Biome 2.6** | Revisa el código en busca de descuidos y le da siempre el mismo formato | Una sola herramienta para las dos cosas. La alternativa habitual, ESLint, aún no admite TypeScript 7 en su complemento |

El sonido y el guardado usan lo que Chrome y Edge ya traen, sin más programas. Las letras se incluyen dentro de Pulso (licencia libre OFL), así que no se piden a Google cada vez. No hay servidor ni cuentas.

Las versiones son las publicadas el 30-12-2026. La tarea 0.2 las deja fijadas.

### Decisiones técnicas que deben respetar todas las tareas
1. **Un solo generador de sonido.** Una función calcula cada golpe como una lista de números (muestras) a 48 kHz. La reproducción y el WAV usan esas mismas muestras: así suenan igual y se puede comprobar con números. El ruido usa una semilla fija, para que cada golpe salga siempre idéntico.
2. **Sin distorsión por diseño.** Un golpe nuevo corta con suavidad el anterior del mismo sonido, y el nivel máximo de cada sonido se limita para que la suma de los cuatro no pase del tope. No se usa compresor.
3. **Tiempo exacto.** Los golpes se programan con el reloj de audio, con una pequeña antelación. El temporizador que los programa va en un *worker* (un proceso aparte del navegador). Motivo: Chrome frena los temporizadores de las pestañas ocultas que llevan 30 segundos en silencio, y a 60 BPM un ritmo con un solo golpe tiene unos 32 segundos entre golpes.
4. **Guardado en `localStorage`** (el almacén sencillo del navegador), con número de versión en los datos. Son pocos y se guardan al instante.
5. **Una sola pestaña** mediante Web Locks: el navegador da el turno a una pestaña y lo libera al cerrarla.
6. **Dirección fija para probar:** `http://localhost:5173`. El navegador guarda los datos por dirección; si cambiara el número, parecería que se han perdido los ritmos.
7. **Todos los cambios pasan por un único sitio** (`src/estado`), para que deshacer y guardar no se olviden de ninguno.

## 3. Quién hace cada cosa

| Modelo | Precio por millón de tokens (entrada / salida) | Para qué se usa aquí |
|---|---|---|
| **Opus 5.6** | 4 $ / 20 $ | Lo difícil o lo que haría perder trabajo: sonido, tiempo, historial, guardado y revisiones |
| **Sonnet 5.6** | 2 $ / 10 $ | Pantallas y pruebas con instrucciones claras |
| **Haiku 5.5** | 0,10 $ / 0,50 $ | Tareas mecánicas, sin decisiones |

Un token es un trozo de palabra. Los precios son los de pago por uso; con una suscripción no se cobra así, pero sirven para comparar cuánto gasta cada uno. Fable 5.2, el más potente (8 $ / 40 $), no hace falta de entrada: queda de reserva si Opus falla dos veces en la misma tarea.

**Reparto:** Opus, 10 tareas; Sonnet, 11; Haiku, 1; el coordinador, 3 (0.2, 0.4 y 0.5); y una es tuya con su ayuda (0.1).

### Reglas para el coordinador
- Usar Opus 5.6 en la conversación principal y lanzar cada tarea en un subagente nuevo, indicando el modelo (`opus`, `sonnet` o `haiku`).
- Dar a cada subagente: el texto de su tarea, el apartado 2 de este plan, los apartados del PRD que cita y los archivos que puede tocar. No sabe nada más.
- Ningún subagente añade funciones, cambia el PRD, instala piezas nuevas, hace commit ni lanza otros subagentes. Si tiene una duda, la devuelve.
- Lanzar a la vez solo las tareas marcadas «en paralelo», porque no tocan los mismos archivos. Como máximo, tres.
- No dar una tarea por hecha por lo que diga el subagente: el coordinador ejecuta la comprobación. Si falla, la devuelve con el error exacto. Al segundo fallo, sube un modelo (Haiku, Sonnet, Opus, Fable).
- Durante una tarea, ejecutar solo sus pruebas. Al cerrar la fase, todo una vez con `npm run comprobar`.
- Al cerrar la fase: commit local, explicar en español sencillo qué hay de nuevo y esperar a que la persona lo pruebe. **Subir a GitHub solo con su permiso**, diciendo qué archivos y a qué rama. El repositorio es público.
- No tocar `cambios-diseno.txt` ni la carpeta `Pulso_Agy`.

## 4. Tareas

«Tras» indica qué debe estar terminado antes.

### Fase 0. Preparar

**0.1 Instalar Node.js** · Modelo: ninguno, lo haces tú con ayuda del coordinador
- Hace: instala Node.js 24 LTS desde nodejs.org y reinicia Claude. Hoy Claude no encuentra `npx`, una pieza de Node.js, en tu ordenador: lo más probable es que no esté instalado.
- **Se comprueba:** `node --version` responde `v24…` y `npm --version` responde un número. Git ya funciona.

**0.2 Crear el esqueleto** · Modelo: el coordinador · Escrito el 30-12-2026
- Hace: proyecto de Vite, React y TypeScript en `C:\Proyectos\Pulso_Claude`, sin borrar lo que hay. Prepara Vitest y Playwright con el Chrome y el Edge ya instalados, fija el puerto 5173 y ajusta `.gitignore`.
- **Se comprueba:** `npm run dev` abre una página con «Pulso»; `npm run build` y `npm test` terminan sin errores; los archivos que ya existían siguen iguales, salvo `.gitignore`.

**0.3 Letras, colores y copia del diseño** · Modelo: **Haiku** · Tras 0.2
- Hace: instala las dos letras, escribe los colores del PRD (4.6) en `src/estilos/base.css` y guarda en `referencia/` una copia de las láminas. Esa carpeta no se sube a GitHub, porque el diseño es privado y el repositorio, público.
- **Se comprueba:** los 11 códigos de color coinciden uno a uno con el PRD; la página usa las dos letras sin pedir nada a internet; `git status` no muestra `referencia/`.

**0.4 Instrucciones para Claude** · Modelo: el coordinador · Escrito el 30-12-2026
- Hace: `CLAUDE.md`, un archivo que Claude lee al empezar, con las reglas de los apartados 2 y 3, los comandos y «hablar en español sencillo».
- **Se comprueba:** cada comando citado funciona al ejecutarlo y no hay ninguna regla que no esté en este plan o en el PRD.

**0.5 Revisión de código y formato** · Modelo: el coordinador · Escrito el 30-12-2026
- Hace: configura Biome en `biome.json` y los comandos `npm run lint` (revisar) y `npm run format` (corregir). No toca los documentos `.md`. También impide usar React fuera de la pantalla, para que las reglas y el sonido se puedan probar sin navegador.
- **Se comprueba:** `npm run lint` termina sin avisos y falla si se añade a propósito un error.

### Fase 1. Base

**1.1 Reglas del ritmo e historial** · Modelo: **Opus** · Tras 0.2
- Hace: `src/estado`. Define qué es un ritmo y sus cambios: marcar, copiar, vaciar, sonidos, velocidad, nombres repetidos, duplicar, borrar y ritmo de ejemplo. Incluye deshacer y rehacer. PRD 3.1, 3.4 y 4.5.
- Atención: 50 pasos por ritmo; un tirón de un control cuenta como uno; al deshacer se abre el compás o sonido afectado; el nombre no pasa de 60 caracteres ni al añadir «(2)».
- Quita `passWithNoTests` de `vite.config.ts`, que solo sirve mientras no hay pruebas de reglas.
- **Se comprueba (Vitest):** una prueba por cada regla de 3.1 y 3.4, más una que hace 200 cambios al azar, deshace 50, rehace 50 y acaba exactamente igual.

**1.2 Generador de los cuatro sonidos** · Modelo: **Opus** · Tras 0.2 · en paralelo con 1.1
- Hace: `src/audio/sonidos.ts`, con tono, duración, brillo y volumen de 0 a 100. Los valores iniciales parten de los del diseño y se ajustan de oído. PRD 3.2.
- **Se comprueba (Vitest):** los mismos ajustes dan siempre las mismas muestras; volumen 0 es silencio; subir tono, duración o brillo cambia de verdad la frecuencia, la longitud o los agudos en cada sonido; ningún golpe empieza ni termina con un salto; los cuatro a la vez, con todos los controles en sus extremos, no superan el tope.

**1.3 Página para escuchar los sonidos** · Modelo: **Sonnet** · Tras 1.2
- Hace: una página provisional con los cuatro sonidos y sus controles. Se elimina en 6.4.
- **Se comprueba:** los cuatro suenan en Chrome y Edge, y **tú** dices si se reconocen y te gustan. Lo que elijas queda como sonido inicial.

**1.4 Datos de muestra** · Modelo: **Sonnet** · Tras 1.1 y 1.2 · en paralelo con 1.3
- Hace: escribe en `pruebas/muestras/` los cuatro ritmos del apartado 7, con el formato de `src/estado`. En la 3.4 se añade su copia de seguridad, para que puedas cargarlos y probarlos tú.
- **Se comprueba (Vitest):** los golpes de cada ritmo son 109, 188, 92 y 29; cada casilla y ajuste coincide con el apartado 7; la versión final no los contiene.

> **Parada 1.** El oído lo pones tú: Claude puede medir un sonido, pero no juzgar si te gusta.

### Fase 2. Componer y escuchar

**2.1 Motor de reproducción** · Modelo: **Opus** · Tras 1.1 y 1.2
- Hace: `src/audio/motor.ts`. Reproducir y parar, «Todo el ritmo» y «Este compás», cambios sin parar y aviso a la pantalla de qué compás y casilla suenan. PRD 3.3.
- Atención: empieza por el compás abierto; en «Este compás», el nuevo entra al acabar el actual; la señal de la pantalla sigue al audio, no al temporizador.
- **Se comprueba:** con un reloj simulado, 5 minutos a 60, 137 y 180 BPM sin que ningún golpe se desvíe más de una muestra; cambiar de velocidad a mitad no repite ni salta golpes. En Chrome real, un ritmo de un solo golpe a 60 BPM suena más de 6 minutos con la pestaña oculta y no pierde ninguno.

**2.2 Pantalla principal** · Modelo: **Sonnet** · Tras 0.3 y 1.1 · en paralelo con 2.1
- Hace: cabecera, barra de escucha, mapa, cuadrícula y controles de sonido, todavía sin audio. Copia medidas, textos y formas de la lámina 1. PRD 4.2 A y 4.6.
- **Se comprueba (Playwright):** a 1366 × 628 cabe sin desplazarse y en una ventana menor aparece desplazamiento; marcar, elegir sonido, cambiar de compás, deshacer y rehacer funcionan; las capturas se comparan con las láminas 1 y 3.

**2.3 Unir pantalla y sonido** · Modelo: **Opus** · Tras 2.1 y 2.2
- Hace: conecta los botones con el motor, el golpe al marcar con el ritmo parado, «Escuchar» y la columna que suena.
- **Se comprueba (Playwright):** al marcar una casilla suena una vez en parado y ninguna extra en marcha; un control se oye al soltarlo; la columna y el mapa señalan lo que suena, como en la lámina 2; la vista no salta sola.

**2.4 «Copiar en…» y «Vaciar»** · Modelo: **Sonnet** · Tras 2.3
- Hace: las dos ventanitas de las láminas 5 y 6. PRD 3.1.
- **Se comprueba (Playwright):** los compases vacíos vienen elegidos y los llenos no; se avisa de lo que se sustituye; una copia en siete compases se deshace de una vez; vaciar no cambia los sonidos.

> **Parada 2.** Compones y oyes tu primer ritmo. Aún no se guarda ni se descarga, y Claude te lo recordará.

### Fase 3. Guardar

**3.1 Guardado automático** · Modelo: **Opus** · Tras 2.3
- Hace: `src/guardado`. Guarda cada cambio y, al volver, abre el último ritmo parado y en el compás 1. Si el navegador no deja guardar, avisa. PRD 3.4 y 5.
- Atención: si los datos guardados no se entienden, los aparta sin borrarlos y avisa.
- **Se comprueba (Playwright):** cambiar algo, cerrar justo después y volver conserva todo; el ritmo de ejemplo borrado no reaparece; con el almacén bloqueado o lleno sale el aviso de la lámina 10 y se puede seguir.

**3.2 Una sola pestaña** · Modelo: **Opus** · Tras 3.1
- Hace: aviso y «Reintentar» de la lámina 11.
- **Se comprueba (Playwright):** la segunda pestaña no deja editar; «Reintentar» no entra mientras la primera siga abierta; al cerrarla sí, y muestra los últimos cambios de la primera.

**3.3 Panel «Mis ritmos»** · Modelo: **Sonnet** · Tras 3.1 · en paralelo con 3.2
- Hace: lista, crear, abrir, cambiar el nombre, duplicar y borrar. Láminas 4 y 9; flujos 2, 6, 7 y 8.
- **Se comprueba (Playwright):** se recorren los cuatro flujos completos; abrir otro ritmo para el sonido; cambiar los sonidos de una copia no altera el original; borrar el último crea «Ritmo 1» vacío.

**3.4 Copia de seguridad** · Modelo: **Opus** · Tras 3.3
- Hace: guardar y recuperar «Copia de Pulso» con la fecha. PRD 3.4 y flujo 9.
- Atención: si al recuperar un ritmo hay que llamarlo «Verano (2)», una segunda recuperación debe reconocerlo y no repetirlo. Por eso se recuerda su nombre original. «Idéntico» significa mismo nombre, casillas, sonidos y velocidad; no cuentan la fecha de uso ni la forma de repetir.
- **Se comprueba (Playwright):** lo guardado en Chrome se recupera en Edge; recuperar dos veces no repite, tampoco con nombres que coincidían; un archivo cortado, ajeno o con valores imposibles avisa y no cambia nada.

> **Parada 3.** Cierras el navegador, vuelves y pasas tus ritmos de Chrome a Edge.

### Fase 4. Descargar

**4.1 Crear el archivo WAV** · Modelo: **Opus** · Tras 1.1 y 1.2 (puede adelantarse a la fase 2)
- Hace: `src/audio/wav.ts`. Mezcla los 8 compases 1, 2 o 4 veces y escribe el archivo. PRD 3.5.
- **Se comprueba (Vitest):** es estéreo, 48 kHz y 16 bits; a 120 BPM dura 16, 32 y 64 segundos exactos; a otras velocidades se desvía menos de una muestra; cada golpe está en su sitio y usa las mismas muestras de la tarea 1.2; no se satura; un sonido largo al final se apaga sin chasquido.

**4.2 Ventana «Descargar audio»** · Modelo: **Sonnet** · Tras 3.3 y 4.1
- Hace: láminas 7 y 8. Nombre, repeticiones, duración, «Preparando el audio…» y aviso final.
- **Se comprueba (Playwright):** el archivo descargado lleva el nombre del ritmo, con guiones donde Windows no admite un carácter; cambiarlo ahí cambia el ritmo; avisa de los compases vacíos; un ritmo vacío o a volumen cero no se descarga y dice por qué.

> **Parada 4.** Subes un audio a Google Vids. Claude no puede comprobarlo por ti sin entrar en tu cuenta.

### Fase 5. Pulir

**5.1 Avisos y errores** · Modelo: **Sonnet** · Tras 4.2
- Hace: todos los casos del apartado 5 del PRD, incluidos los que no tienen lámina, y los avisos que se cierran o desaparecen a los 8 segundos.
- **Se comprueba (Playwright):** una prueba por cada fila de la tabla del apartado 5, provocando el fallo.

**5.2 Teclado y lectura cómoda** · Modelo: **Sonnet** · Tras 5.1
- Hace: el apartado 4.4 del PRD completo.
- Atención: la barra espaciadora reproduce o para aunque haya un botón elegido, pero escribe un espacio dentro de un nombre.
- **Se comprueba (Playwright):** los flujos 2 a 8 se completan solo con teclado; el tabulador entra y sale de la cuadrícula de una vez; Esc cancela; la herramienta axe no encuentra fallos AA de contraste ni de nombres.

**5.3 Comparación con el diseño** · Modelo: **Sonnet** · Tras 5.2
- Hace: capturas de las 11 láminas de pantalla junto a la aplicación, y corrige diferencias.
- **Se comprueba:** no quedan diferencias de texto, color, forma u orden; las que se dejen a propósito se listan. **Tú** ves las parejas de imágenes y das el visto bueno.

### Fase 6. Revisar

**6.1 Revisión del código** · Modelo: **Opus**, en un subagente que no haya construido nada · Tras 5.3
- Hace: busca errores, funciones que no estén en el PRD, código que sobre y problemas de seguridad al recuperar copias. No corrige: entrega una lista ordenada por gravedad.
- **Se comprueba:** cada fallo trae los pasos para repetirlo y el coordinador lo repite antes de aceptarlo.

**6.2 Ensayo de las ocho pruebas** · Modelo: **Sonnet** · Tras 5.3 · en paralelo con 6.1
- Hace: ejecuta en Chrome y Edge lo que se pueda de las pruebas del apartado 8 del PRD sobre la versión final (`npm run build`).
- **Se comprueba:** una tabla con las ocho pruebas y «pasa», «no pasa» o «solo puede hacerla la persona», con su evidencia. La 8 y la parte de oído son tuyas.

**6.3 Correcciones** · Modelo: **Opus** · Tras 6.1 y 6.2
- Hace: corrige los fallos confirmados. Cada uno lleva antes una prueba que falla.
- **Se comprueba:** esas pruebas pasan, se repiten las del apartado 8 que dependan de lo cambiado y, al final, todas las automáticas una vez.

**6.4 README y limpieza** · Modelo: **Sonnet** · Tras 6.3
- Hace: `README.md` (la presentación del proyecto en GitHub) y elimina la página provisional de 1.3.
- **Se comprueba:** siguiendo solo el README en una carpeta nueva, Pulso arranca; las pruebas siguen pasando.

> **Parada 5.** Termina el capítulo 5. Pasas a las ocho pruebas del PRD (capítulo 6); publicar es el capítulo 7.

## 5. Dónde se comprueba cada parte del PRD

| PRD | Tareas |
|---|---|
| 3.1 Componer | 1.1, 2.2, 2.4 |
| 3.2 Sonidos | 1.2, 1.3, 2.3 |
| 3.3 Escuchar | 2.1, 2.3 |
| 3.4 Guardar | 1.1, 3.1, 3.3, 3.4 |
| 3.5 Descargar | 4.1, 4.2 |
| 4.2, 4.3 y 4.6 Pantallas, flujos y aspecto | 2.2 a 2.4, 3.3, 3.4, 4.2, 5.3 |
| 4.4 Teclado | 5.2 |
| 5 Fallos | 3.1, 3.2, 3.4, 5.1 |
| 8 Validación | 6.2, y después tú. Detalle en `pruebas/LEEME.md` |

## 6. Lo que puede torcerse

- **Los sonidos no te convencen.** Es lo más probable, porque dependen del gusto. Por eso se escuchan en la fase 1, antes de construir la pantalla.
- **El ritmo falla en otra pestaña.** Se prueba en la 2.1 con el caso más difícil, no al final.
- **Los ritmos de prueba no aparecen en la versión publicada.** Es normal: cambia la dirección. Se pasan con la copia de seguridad.
- **Surgen ideas nuevas.** Se apuntan en una lista para la segunda versión y no entran en este plan.

## 7. Datos de muestra: «Banda sonora para mis vídeos»

Colección elegida por la persona el 30-12-2026. Son cuatro ritmos para probar Pulso con algo que parezca real. **No se ven en la aplicación:** viven en `pruebas/muestras/` y no se incluyen en la versión final. El único ritmo que trae Pulso sigue siendo el de ejemplo del PRD (4.5).

Cada número es una casilla, del 1 al 16. Los ajustes van en este orden: tono / duración / brillo / volumen, de 0 a 100. «Iniciales» son los que trae Pulso. Los ajustes son un punto de partida: se retocan de oído en la parada 1.

### «Cabecera» · 120 BPM · repite «Todo el ritmo»
La entrada de un vídeo: enérgica, con un remate al final para dar paso a la primera imagen. Una vez dura 16 s; dos, 32 s; cuatro, 64 s. Tiene 109 golpes.

| Compases | Bombo | Caja | Platillo | Palmada |
|---|---|---|---|---|
| 1 a 3 y 5 a 7 | 1, 7, 11 | 5, 13 | 1, 3, 5, 7, 9, 11, 13, 15 | vacía |
| 4 | 1, 7, 11 | 5, 13 | 1, 3, 5, 7, 9, 11, 13, 15 | 13, 15, 16 |
| 8 | 1, 7, 11, 13 | 5, 13, 15 | 1, 3, 5, 7, 9, 13 | 13, 16 |
| *Ajustes* | iniciales | iniciales | iniciales | 55 / 95 / 65 / 70 |

### «Cámara rápida» · 180 BPM · repite «Este compás»
Una ciudad acelerada: platillo sin descanso y golpes secos. Una vez dura 10,67 s; dos, 21,33 s; cuatro, 42,67 s. Tiene 188 golpes.

| Compases | Bombo | Caja | Platillo | Palmada |
|---|---|---|---|---|
| 1, 3, 5 y 7 | 1, 5, 9, 13 | 5, 13 | todas | vacía |
| 2, 4, 6 y 8 | 1, 4, 9, 12 | 5, 13, 16 | todas | 8, 16 |
| *Ajustes* | 35 / 20 / 45 / 85 | 65 / 15 / 75 / 70 | 95 / 5 / 95 / 45 | 70 / 15 / 80 / 60 |

### «Receta en 30 segundos» · 100 BPM · repite «Todo el ritmo»
Tranquilo y juguetón, para no tapar la voz. La caja está marcada pero a volumen cero. Una vez dura 19,2 s; dos, 38,4 s; cuatro, 76,8 s. Tiene 92 golpes.

| Compases | Bombo | Caja | Platillo | Palmada |
|---|---|---|---|---|
| 1, 2, 3, 5, 6 y 7 | 1, 8, 11 | 5, 13 | 3, 7, 11, 15 | 5, 13 |
| 4 y 8 | 1, 8 | 5, 13 | 3, 7, 11, 14, 15, 16 | 5, 12, 13 |
| *Ajustes* | 30 / 35 / 15 / 75 | 45 / 30 / 60 / 0 | 60 / 25 / 40 / 45 | 40 / 45 / 30 / 60 |

### «Créditos» · 75 BPM · repite «Todo el ritmo»
Se va vaciando hasta el silencio, como el final de una película. Una vez dura 25,6 s; dos, 51,2 s; cuatro, 102,4 s. Tiene 29 golpes.

| Compases | Bombo | Caja | Platillo | Palmada |
|---|---|---|---|---|
| 1 y 2 | 1, 9 | 5, 13 | 1, 5, 9, 13 | 13 |
| 3 | 1, 9 | 13 | 1, 9 | vacía |
| 4 | 1, 9 | vacía | 9 | vacía |
| 5 | 1 | vacía | 9 | vacía |
| 6 | 1 | vacía | vacía | vacía |
| 7 y 8 | vacía | vacía | vacía | vacía |
| *Ajustes* | 10 / 90 / 20 / 85 | 25 / 70 / 25 / 55 | 70 / 80 / 50 / 40 | 50 / 85 / 45 / 50 |

### Qué prueba cada uno

| Ritmo | Qué comprueba | Tareas | Pruebas del PRD |
|---|---|---|---|
| «Cabecera» | Duraciones exactas de 16, 32 y 64 s; los cuatro sonidos a la vez sin distorsión (compás 8, casilla 13); la palmada larga de la casilla 16 se apaga sin chasquido al final | 1.2, 2.3, 4.1, 4.2 | 8.4 y 8.7 |
| «Cámara rápida» | La velocidad máxima; repetir un solo compás y cambiar a otro sin parar; copiar en varios compases a la vez | 2.1, 2.3, 2.4 | 8.2 y 8.4 |
| «Receta en 30 segundos» | Un sonido a cero no suena aunque esté marcado; duplicar sin alterar el original; un nombre con espacios y número en el archivo | 1.1, 2.3, 3.3, 4.2 | 8.3 y 8.7 |
| «Créditos» | Aviso de 2 compases vacíos al descargar; el silencio no corta el bucle; sonidos largos; el mapa distingue llenos y vacíos | 2.1, 2.2, 4.1, 4.2 | 8.4 y 8.7 |
| Los cuatro juntos | Lista ordenada por uso; cada ritmo conserva sus sonidos y velocidad; guardar, copiar a Edge y recuperar dos veces sin repetir | 3.1, 3.3, 3.4 | 8.3, 8.5 y 8.6 |

Lo que ninguno cubre se prueba con datos creados en su propia prueba: ritmo vacío, los cuatro sonidos a cero, 60 BPM con un solo golpe, nombres repetidos, de 60 caracteres o con signos que Windows no admite, y copias dañadas.

La prueba 8.1 usa el ritmo de ejemplo, y la 8.8 la haces tú desde cero.

## 8. Para empezar

Todas las tareas están construidas. Lo que queda por hacer está en el apartado 9.

## 9. Resultado (31-12-2026)

**Tareas:** 25 de las 26 están hechas como se describen. La 1.3 (página provisional para escuchar los sonidos) no se creó: como la construcción no se detuvo en la parada 1, los sonidos se escuchan y ajustan en la propia pantalla de Pulso.

**Comprobado en la nube, con Chrome:** 299 pruebas de reglas y 121 de navegador, además de dos pruebas largas del bucle, de más de 5 minutos cada una y con la pestaña oculta parte del tiempo. La revisión independiente (6.1) no encontró fallos graves; los medios y leves se corrigieron, cada uno con su prueba.

**Comprobado en el ordenador de la persona (Windows, 31-12-2026):** las pruebas de reglas y las de navegador, en Chrome y en Edge, y las dos largas en Edge. De ahí salieron tres mejoras:
- El audio se prepara antes: el primer sonido pasó de 1 segundo a unos 0,7. Lo que queda parece ser lo que tarda Windows en abrir el audio; después, reproducir tarda 0,12.
- «Reintentar» insiste unos segundos más, por si el ordenador está muy ocupado.
- La barra espaciadora funciona desde el instante en que aparece la pantalla.

Las pruebas largas se hicieron antes de estas tres mejoras, que no cambian el bucle.

**Cambios respecto al plan**
- Los sonidos iniciales son algo distintos de los del diseño, que ya eran provisionales. Los números están en `src/estado/iniciales.ts`.
- Los golpes se programan con 0,2 segundos de antelación.
- El archivo WAV se calcula en un proceso aparte, para que la música no se corte.
- La columna que suena lleva también una raya, para no depender del color.

**Solo puede hacerlo la persona**
- Usar Pulso y escucharlo en sus altavoces (pruebas 8.1, 8.3, 8.4 y 8.7). El aspecto (5.3) y los sonidos ya le gustan, vistos en una captura y dos audios.
- La prueba final con Google Vids (8.8).
