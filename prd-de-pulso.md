# PRD de Pulso (versión aprobada)

27-12-2026 · Capítulo 3 del libro. Aprobado el 27-12-2026. Parte de la idea aprobada el 26-12-2026. Actualizado el 27-12-2026 con el diseño aprobado (capítulo 4): apartado 4.6.

**Para Claude Code:** este documento dice qué debe hacer la primera versión. El apartado 4 fija qué hay en cada pantalla y cómo se usa; los colores, las letras y el estilo están en el apartado 4.6. Si el dibujo y este documento se contradicen, no elijas por tu cuenta: pregunta. No añadas funciones que no estén aquí: si falta algo, pregunta. La persona no es programadora, así que explícale las cosas en español y sin jerga.

## 1. Resumen
Pulso es una caja de ritmos que se abre en el navegador del ordenador. Permite crear cuatro sonidos de percusión, componer con ellos un ritmo electrónico de 8 compases y descargar un audio cerrado, listo para enviar o para colocar en un vídeo.

- **Problema:** los programas completos (Ableton Live, FL Studio) tienen demasiado para 8 compases, y las muestras gratis generan dudas de licencia.
- **Usuario:** una sola persona, que hace ritmos cortos y los usa en sus vídeos, que monta con Google Vids.
- **Éxito:** abre Pulso, hace un ritmo con sus sonidos y tiene el audio en su vídeo sin abrir otro programa de música.

## 2. Palabras que se usan aquí
- **Compás:** cada uno de los 8 tramos iguales del ritmo. Tiene 4 pulsos.
- **Casilla:** un momento del compás en el que un sonido puede sonar. Hay 16 por compás, 4 por pulso.
- **Velocidad:** pulsos por minuto (BPM).
- **Bucle:** al llegar al final, vuelve a empezar sin pausa.

## 3. Qué debe hacer

### 3.1 Componer
- La cuadrícula tiene 4 filas (bombo, caja, platillo, palmada) y 16 columnas: un compás en grande. Las columnas se distinguen de 4 en 4, para reconocer los pulsos.
- Un mapa pequeño muestra los 8 compases, cuáles tienen casillas marcadas, cuál se está editando y cuál está sonando. Al pulsar uno, se abre en grande.
- Al pulsar una casilla se marca o se desmarca. Solo hay dos estados: suena o no suena.
- Con el ritmo parado, al marcar una casilla se oye su sonido una vez. Con el ritmo en marcha no, para no confundirse con él.
- Se puede copiar el compás abierto en uno, varios o todos los demás de una vez. Los compases vacíos vienen ya elegidos como destino; los que tienen algo hay que elegirlos a mano, porque la copia sustituye su contenido.
- Se puede vaciar el compás abierto o el ritmo entero. Vaciar no cambia los sonidos.
- **Deshacer** revierte, de uno en uno, al menos los últimos 50 cambios de casillas, copias, vaciados, sonidos y velocidad. **Rehacer** recupera lo deshecho. Mover un control de un tirón cuenta como un solo cambio. Al deshacer o rehacer, Pulso abre el compás o el sonido afectado, para que se vea qué ha cambiado. Cada ritmo tiene su propio historial, que se pierde al cerrar Pulso.

### 3.2 Crear los sonidos
- Cada sonido tiene cuatro controles: **tono** (grave o agudo), **duración** (corto o largo), **brillo** (apagado o brillante) y **volumen**.
- Con el ritmo parado, el sonido se oye una vez al soltar el control. Con el ritmo en marcha, el cambio se oye en el siguiente golpe.
- Con el volumen a cero, el sonido no suena.
- Cada sonido tiene un botón para escucharlo solo y otro, «Restablecer», para volver al sonido que trae Pulso. Restablecer afecta solo a ese sonido.
- Los sonidos los genera la propia aplicación. No se usa ninguna grabación ni muestra de terceros.
- Cada ritmo guarda sus propios sonidos: cambiarlos en uno no afecta a los demás.

### 3.3 Escuchar
- Un botón reproduce y para. Reproducir empieza por el compás abierto, para oír enseguida lo que se está viendo. Hay dos formas de repetir:
  - **Todo el ritmo:** suenan los 8 compases en bucle, incluidos los vacíos, que son silencio.
  - **Este compás:** suena en bucle solo el compás abierto.
- Un ritmo nuevo empieza en «Este compás», para no esperar en silencio a que pasen los siete vacíos. El de ejemplo empieza en «Todo el ritmo». Después, cada ritmo recuerda la última elección.
- Se puede cambiar de una forma a otra sin parar. En «Este compás», si se abre otro, empieza a sonar cuando termina el actual.
- La vista no salta sola de compás mientras suena. El mapa señala siempre el compás que suena, y la cuadrícula señala la columna cuando ese compás es el que está abierto.
- Se puede componer, cambiar sonidos y cambiar la velocidad sin parar el ritmo.
- La velocidad va de 60 a 180 BPM, en números enteros, y empieza en 120. Se cambia con un deslizador o escribiendo el número. Si se escribe uno fuera de esos límites, se usa el límite más cercano.
- El ritmo sigue sonando si se cambia a otra pestaña. Se para al abrir otro ritmo.

### 3.4 Guardar
- Cada cambio se guarda solo, en el navegador, y la pantalla lo indica con «Guardado automático». No hay botón de guardar. Al volver, se abre el último ritmo usado, parado. Todo ritmo se abre siempre por el compás 1.
- Hay una lista de ritmos, con el usado más recientemente arriba: crear, abrir, cambiar el nombre, duplicar y borrar.
- Un ritmo nuevo empieza con la cuadrícula vacía, los sonidos iniciales, 120 BPM y el nombre «Ritmo 1», «Ritmo 2»… Para reutilizar unos sonidos propios, se duplica el ritmo: la copia se abre con el mismo nombre y un número, como «Verano (2)».
- El nombre se cambia pulsándolo arriba, en «Mis ritmos» o al descargar el audio.
- Borrar pide confirmación y no se puede deshacer. Si se borra el último ritmo, se crea uno nuevo vacío.
- El ritmo de ejemplo es un ritmo más: se puede cambiar o borrar, y no vuelve a aparecer.
- Un botón guarda en un archivo una copia de seguridad con todos los ritmos y otro la recupera. Al recuperar, los ritmos se añaden: nunca sustituyen a los que ya hay, y los que ya estén idénticos no se repiten.
- La copia de seguridad es de uso personal. El archivo se llama «Copia de Pulso» con la fecha, para no confundirlo con el audio.

### 3.5 Descargar el audio
- Antes de descargar se elige si el ritmo se repite 1, 2 o 4 veces. Se ve cuánto durará. Viene elegida 1 vez.
- Siempre se descargan los 8 compases, aunque se esté repitiendo uno solo. Los compases vacíos se incluyen como silencio, y Pulso avisa de cuántos hay.
- El archivo es WAV estéreo, 48 kHz y 16 bits, el formato habitual en vídeo. A 120 BPM, una repetición dura 16 segundos y ocupa unos 3 MB.
- El nombre del archivo es el del ritmo, y se puede cambiar en la misma ventana de descarga. Al hacerlo cambia también el del ritmo, para que siempre coincidan. Los caracteres que Windows no admite se sustituyen por un guion.
- Incluye solo la mezcla final, sin sonidos por separado ni ritmo editable.
- Suena igual que en la aplicación, salvo en el final: dura exactamente lo que duran los compases, para poder enlazarlo en el editor de vídeo. Si un sonido sigue sonando en ese momento, se apaga suavemente, sin chasquido.

## 4. Diseño: pantallas y flujos de usuario
Un **flujo de usuario** es el camino que sigue la persona para conseguir algo: qué hace y qué le responde la aplicación.

### 4.1 Principios de uso
- **Una sola pantalla de trabajo.** Componer, ajustar sonidos y escuchar ocurre sin cambiar de pantalla.
- **Siempre hay respuesta.** Cada acción se ve o se oye al momento.
- **Equivocarse sale barato.** Casi todo se puede deshacer; lo que no, pide confirmación.
- **Palabras corrientes.** Los botones dicen lo que hacen («Descargar audio»), y los que solo tengan icono muestran su nombre al pasar el ratón. Los cuatro controles de sonido explican igual qué hacen.
- **Sin tutorial.** Una cuadrícula vacía muestra una sola frase: «Pulsa una casilla para añadir un golpe».

### 4.2 Pantallas
**A. Pantalla principal.** A 1366 × 768 cabe entera, sin desplazarse. En ventanas más pequeñas aparece desplazamiento, sin perder funciones.

```
+----------------------------------------------------------------+
| Mis ritmos | Nombre del ritmo | Guardado autom.  Descargar audio|
+----------------------------------------------------------------+
| Reproducir | Velocidad 120 | Repetir: Todo el ritmo/Este compás|
|                                             Deshacer | Rehacer |
+----------------------------------------------------------------+
| Mapa:  [1] [2] [3] [4] [5] [6] [7] [8]                         |
+----------------------------------------------------------------+
| Compás 1                        Copiar en... | Vaciar          |
| Bombo     [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]
| Caja      [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]
| Platillo  [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]
| Palmada   [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]  [ ][ ][ ][ ]
+----------------------------------------------------------------+
| Sonido elegido: Bombo           Escuchar | Restablecer         |
| Tono ----o----  Duración --o------  Brillo ---o---  Volumen --o|
+----------------------------------------------------------------+
```

El dibujo indica qué hay y en qué orden; el aspecto final está en el apartado 4.6. Abajo se ven los controles de un sonido cada vez: se elige pulsando su nombre en la cuadrícula, que tiene aspecto de botón y queda resaltado. Marcar casillas de otra fila no cambia el sonido elegido. Al abrir Pulso está elegido el bombo.

**B. Mis ritmos.** Panel que se abre sobre la pantalla principal, con la lista de ritmos (el abierto, resaltado) y «Nuevo ritmo». Aparte, abajo, están «Guardar copia de seguridad» y «Recuperar copia», con una frase que aclara que sirven para no perder los ritmos o pasarlos a otro navegador, no para compartir audio.

**C. Descargar audio.** Ventana pequeña con el nombre, que se puede cambiar, las repeticiones y la duración.

**D. Avisos.** Los que piden una decisión (borrar) aparecen en el centro. Los informativos aparecen arriba, en la cabecera, y no interrumpen ni tapan ningún control. Los de error dicen qué ha pasado y qué se puede hacer.

### 4.3 Flujos de usuario

**Flujo 1. Primera vez**
1. La persona abre Pulso. Ve el ritmo de ejemplo ya cargado, sin registro ni explicaciones previas.
2. Pulsa reproducir. Lo oye desde el compás 1, y ve avanzar la columna que suena.
3. Marca o desmarca una casilla. Oye el cambio cuando el ritmo vuelve a pasar por ese compás. Si no quiere esperar, elige repetir «Este compás».

**Flujo 2. Crear un ritmo**
1. Abre «Mis ritmos» y pulsa «Nuevo ritmo». El panel se cierra y el ritmo se abre vacío, en el compás 1, repitiendo «Este compás». Ya tiene nombre provisional: puede cambiarlo ahora, más tarde o nunca.
2. Marca casillas. Oye cada sonido al marcarlo.
3. Pulsa reproducir y afina el compás mientras suena.
4. Pulsa «Copiar en…». Los siete compases vacíos ya están elegidos, así que solo tiene que pulsar «Copiar». El mapa los muestra con contenido.
5. Abre otro compás desde el mapa y cambia algunas casillas.
6. Elige repetir «Todo el ritmo» y escucha el resultado. Para oírlo desde el principio, abre antes el compás 1.

**Flujo 3. Crear un sonido**
1. Pulsa el nombre de un sonido en la cuadrícula. Queda resaltado y sus cuatro controles aparecen abajo.
2. Mueve un control. Oye el resultado.
3. Si no le gusta, pulsa deshacer para volver un paso atrás o «Restablecer» para volver al sonido que trae Pulso.

**Flujo 4. Corregir un error**
1. Copia un compás encima de otro por equivocación.
2. Pulsa deshacer o Ctrl+Z. Pulso abre el compás afectado y se ve como estaba antes. Si la copia afectó a varios, vuelven todos a la vez y se abre el primero.
3. Si se pasa deshaciendo, pulsa rehacer o Ctrl+Y.

**Flujo 5. Llevar el ritmo a un vídeo**
1. Pulsa «Descargar audio». Se abre la ventana con el nombre, 1 repetición elegida y la duración a la vista.
2. Cambia el nombre o las repeticiones si lo necesita y pulsa «Descargar». Ve que se está preparando.
3. Pulso confirma con el nombre del archivo y le recuerda que está donde su navegador guarda las descargas.
4. En Google Vids, sube el archivo a su vídeo.

**Flujo 6. Seguir otro día**
1. Abre Pulso. Encuentra el último ritmo tal como lo dejó, sin haber tenido que guardarlo.
2. Para abrir otro, entra en «Mis ritmos» y lo elige. Si algo sonaba, se para y el panel se cierra.

**Flujo 7. Hacer otro ritmo con los mismos sonidos**
1. En «Mis ritmos», pulsa duplicar en el ritmo que tiene esos sonidos. La copia se abre directamente y el original no cambia.
2. Si quiere empezar la cuadrícula de cero, pulsa «Vaciar» y elige «Todo el ritmo». Los sonidos se conservan.
3. Compone como en el flujo 2.

**Flujo 8. Borrar un ritmo**
1. En «Mis ritmos», pulsa borrar. Pulso pregunta citando el nombre y avisa de que no se puede deshacer.
2. Confirma o cancela. Si borra el que estaba abierto, se abre el usado más recientemente.

**Flujo 9. Llevar los ritmos a otro navegador**
1. En «Mis ritmos», pulsa «Guardar copia de seguridad». Se descarga un archivo.
2. En el otro navegador, pulsa «Recuperar copia» y elige ese archivo.
3. Pulso dice cuántos ritmos ha añadido y cuántos ya estaban. El ritmo abierto no cambia.

### 4.4 Teclado y lectura cómoda
- **Barra espaciadora:** reproduce y para. No lo hace al escribir ni con una ventana o un panel abierto. Por eso, al crear un ritmo, el cursor no se coloca en el nombre. Para que no active a la vez el botón elegido, las casillas y los botones de la pantalla principal se activan con Intro.
- **Ctrl+Z y Ctrl+Y:** deshacer y rehacer.
- **Tabulador, flechas e Intro:** permiten usar todo sin ratón, y siempre se ve qué elemento está elegido. Por la cuadrícula se avanza con las flechas; con el tabulador se entra y se sale de ella de una vez, sin pasar por las 64 casillas.
- **Esc:** cierra el panel o la ventana. Si hay una pregunta abierta, equivale a cancelar.
- Ningún estado se distingue solo por el color, y los textos tienen contraste suficiente (nivel AA de las normas de accesibilidad WCAG).

### 4.5 Contenido inicial
**Ritmo de ejemplo**, igual en los 8 compases y a 120 BPM: bombo en las casillas 1, 5, 9 y 13; palmada en la 5 y la 13; platillo en la 3, 7, 11 y 15; caja vacía.

### 4.6 Diseño visual
**Diseño aprobado el 27-12-2026:** [Diseño de Pulso, en Claude Design](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ). Es privado: solo se abre con la cuenta de su dueño o con su permiso. Por eso las reglas de estilo se copian aquí.

La lámina 1 es una maqueta en la que funcionan los botones, pero no suena, no guarda y no descarga. Sirve para ver el aspecto y el manejo; la aplicación se construye aparte.

**Láminas y dónde se explica cada una**

| Lámina | Qué muestra | Apartados |
|---|---|---|
| 1. [Pantalla principal](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Main) | El ritmo de ejemplo, parado | 3.1 a 3.4, 4.2 A |
| 2. [Mientras suena](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Sonando) | Compás y columna que suenan | 3.3 |
| 3. [Ritmo nuevo](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-RitmoNuevo) | Cuadrícula vacía con su frase | 4.1, flujo 2 |
| 4. [Mis ritmos](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-MisRitmos) | Lista y copia de seguridad | 3.4, 4.2 B |
| 5. [Copiar en…](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Copiar) | Elección de compases | 3.1 |
| 6. [Vaciar](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Vaciar) | Un compás o todo el ritmo | 3.1 |
| 7. [Descargar audio](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Descargar) | Nombre, repeticiones y duración | 3.5, 4.2 C |
| 8. [Audio descargado](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Descargado) | Aviso informativo | 4.2 D, flujo 5 |
| 9. [Borrar un ritmo](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Borrar) | Pregunta antes de borrar | 4.2 D, flujo 8 |
| 10. [El navegador no deja guardar](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-SinGuardar) | Aviso que no desaparece | 5 |
| 11. [Abierto en otra pestaña](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-OtraPestana) | Aviso con «Reintentar» | 5 |
| 12. [Colores, letras y formas](https://claude.ai/artifact/KF5FPmt3XkGyzhBRLBMkuQ#artboard-Guia) | Guía de estilo | 4.6 |

**Colores**

| Nombre | Código | Uso |
|---|---|---|
| Mango | #FFB32C | Solo lo que suena ahora y el botón «Parar» |
| Mango claro | #FFE3AE | Casillas vacías de la columna que suena |
| Índigo | #2C2FB0 | Golpes, lo elegido y botones principales |
| Tinta | #1A1D45 | Textos y fondo de los avisos informativos |
| Tinta suave | #3F4570 | Textos secundarios |
| Niebla | #DCE3F1 | Fondo de la aplicación |
| Papel | #F8FAFE | Zonas de trabajo, paneles y ventanas |
| Casillas | #E6EBF7 y #CFD8EE | Se alternan de 4 en 4, para reconocer los pulsos |
| Borde | #7C88B4 | Bordes de casillas y botones |
| Granate | #A3213B | Borrar y errores |

**Forma de cada sonido:** bombo, círculo; caja, cuadrado; platillo, rombo; palmada, dos triángulos enfrentados. Se usan en la cuadrícula, en los nombres y en los controles.

**Letras:** Bricolage Grotesque para los títulos y Atkinson Hyperlegible Next para lo demás, con un tamaño mínimo de 14 píxeles.

**Detalles que concreta el diseño**
- El nombre «Pulso» aparece arriba a la izquierda, antes de «Mis ritmos».
- El mapa escribe «Abierto» y «Suena» en el compás correspondiente, además de cambiar su aspecto.
- Las columnas van numeradas del 1 al 16.
- Los cuatro controles de sonido muestran su valor, de 0 a 100. Los valores iniciales del dibujo son provisionales: se ajustan de oído al construir.
- «Mis ritmos» muestra cuándo se usó cada ritmo por última vez y su velocidad. Cambiar el nombre, duplicar y borrar son iconos.
- «Copiar en…» y «Vaciar» se abren junto a su botón. «Descargar audio» y las preguntas, en el centro.
- Los avisos informativos salen en la cabecera, entre el nombre del ritmo y «Guardado automático». Se pueden cerrar y desaparecen a los 8 segundos. Mientras se ven, un nombre muy largo se acorta con puntos suspensivos.
- La pantalla principal cabe en 628 píxeles de alto, para dejar sitio a las barras del navegador en una pantalla de 1366 × 768. Si hay más altura, crecen las casillas.

**Sin lámina propia:** copia recuperada, copia dañada, fallo al reproducir o preparar el audio, y descarga de un ritmo vacío. Siguen el mismo estilo; los textos salen del apartado 5 y del flujo 9.

## 5. Qué pasa si algo falla
| Situación | Qué hace Pulso |
|---|---|
| Ritmo vacío, o todo lo marcado está a volumen cero | Reproducir funciona, en silencio; no descarga y avisa de por qué |
| Se deja el nombre en blanco | Conserva el nombre anterior |
| Nombre muy largo | Admite hasta 60 caracteres |
| Dos ritmos con el mismo nombre | Añade un número al segundo: «Verano (2)» |
| El navegador no deja guardar | Cambia «Guardado automático» por un aviso que no desaparece y propone guardar una copia de seguridad |
| La copia de seguridad está dañada o no es de Pulso | Avisa y no cambia nada |
| Pulso ya está abierto en otra pestaña | La segunda lo avisa y no deja editar, para que una no borre los cambios de la otra. Al cerrar la primera, se puede continuar en la segunda con «Reintentar» |
| No se puede reproducir o preparar el audio | Avisa, conserva el ritmo y deja volver a intentarlo |
| Suenan los cuatro sonidos a la vez | El audio no se distorsiona |

## 6. Condiciones generales
- Se usa en un ordenador, en las versiones actuales de Chrome y Edge, con pantallas desde 1366 × 768.
- Los textos están en español.
- El ritmo se mantiene estable en reproducciones largas, sin adelantos ni retrasos audibles.
- No hay cuentas ni servidor propio. Los ritmos y los sonidos no salen del ordenador.
- Las herramientas técnicas las propone Claude Code, eligiendo lo más sencillo que cumpla este documento, y las explica antes de construir.

**Aviso sobre el guardado:** el navegador guarda los datos por separado para cada dirección web. Los ritmos hechos durante las pruebas no aparecerán solos en la versión publicada; se pasan con la copia de seguridad.

## 7. Fuera de la primera versión
- Melodía, bajo y más de cuatro sonidos
- Grabar o cargar sonidos propios, y bibliotecas de sonidos
- Golpes con distinta fuerza
- Swing (retrasar algunos golpes para que el ritmo suene menos mecánico)
- Botón para silenciar un sonido: basta con bajar su volumen a cero
- Ritmos de más o menos de 8 compases, y canciones completas
- Mesa de mezclas, efectos y plugins
- Teclados y otros aparatos musicales
- Versión para móvil
- Cuentas y ritmos compartidos que otros puedan modificar
- MP3 y otros formatos de audio

## 8. Validación en la fase de iteración
Estas pruebas las hace la persona y contesta «pasa» o «no pasa». Claude Code debe comprobarlas antes por su cuenta, en lo que pueda, y decir cuáles no ha podido comprobar. También comprueba por su cuenta los casos del apartado 5.

| N.º | Prueba | Pasa si… |
|---|---|---|
| 1 | Primera vez | En un navegador donde nunca se ha usado Pulso, al abrirlo y pulsar reproducir suena el ritmo de ejemplo |
| 2 | Componer | Se hacen 8 compases copiando en varios a la vez y retocando, sin silencios de espera al empezar; vaciar, deshacer, rehacer y la barra espaciadora funcionan |
| 3 | Sonidos | Se nota el efecto de los cuatro controles en cada sonido, y cambiar un ritmo no altera otro; se hace un ritmo nuevo con los sonidos de otro ya hecho |
| 4 | Bucle | Suena 5 minutos sin saltos ni pausas, incluso en otra pestaña; siempre se sabe qué compás suena; también se puede repetir solo el compás que se edita |
| 5 | Guardar | Al cerrar el navegador y volver, todo sigue igual |
| 6 | Copia de seguridad | Se recupera en otro navegador, con los ritmos y sus sonidos, y al recuperarla dos veces no se repiten |
| 7 | Audio | A 120 BPM, 1, 2 y 4 repeticiones duran 16, 32 y 64 segundos; el archivo lleva el nombre del ritmo y suena igual que en Pulso, salvo el apagado final |
| 8 | **Prueba final** | En 15 minutos como máximo y sin ayuda, se hace un ritmo desde cero y se coloca en un vídeo de Google Vids, sin otro programa de música. El tiempo cuenta desde que se abre Pulso hasta que el audio suena en el vídeo, con Google Vids ya abierto |

**Cuándo está terminada la primera versión:** cuando pasan las ocho pruebas. Si una falla, se corrige y se repite esa prueba y las que dependan de lo cambiado. Las ideas nuevas se apuntan en una lista para la segunda versión.

**Google Vids:** su ayuda oficial incluye WAV entre los audios que admite, con un máximo de 95 minutos o 4 GB por archivo (consultado el 27-12-2026). El audio más largo de Pulso dura unos 2 minutos y ocupa unos 25 MB. Fuentes: [formatos de audio](https://support.google.com/docs/answer/15001100?hl=en) y [límites](https://support.google.com/docs/answer/16286470?hl=en-GB).

## 9. Decisiones de la persona (27-12-2026)
- **Componer:** un compás en grande con mapa y copia; casillas sin fuerza; deshacer y rehacer; copiar en varios compases a la vez; vaciar un compás o el ritmo entero; al marcar una casilla con el ritmo parado, se oye su sonido.
- **Sonidos:** cuatro controles por sonido; cada ritmo guarda los suyos; un ritmo nuevo empieza con los iniciales y duplicar sirve para reutilizar los propios; los controles se ven de un sonido cada vez.
- **Escuchar:** de 60 a 180 BPM, con inicio en 120; se puede repetir un solo compás, y así empieza un ritmo nuevo; reproducir empieza por el compás abierto; la vista no salta sola y el mapa indica cuál suena; barra espaciadora; ritmo de ejemplo la primera vez.
- **Guardar:** en el navegador (Chrome o Edge), con copia de seguridad.
- **Audio:** WAV; 1, 2 o 4 repeticiones; termina justo al acabar el último compás.
- **Diseño:** aprobado el de Claude Design, con su estilo (apartado 4.6).
- **Validar:** ocho pruebas, con 15 minutos como máximo para la final. Todas deben pasar.
