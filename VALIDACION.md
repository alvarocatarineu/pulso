# Validación de Pulso

Las ocho pruebas del apartado 8 de `prd-de-pulso.md`. El resultado lo da la persona: «pasa» o «no pasa».

**Resultado: pasan las ocho.** Lo comunicó la persona el 1-1-2027 para todas a la vez («Pasa todos los puntos»), sin detalles de cada una.

| N.º | Prueba | Pasa si… | Resultado de la persona | Comprobación automática de Claude (1-1-2027) |
|---|---|---|---|---|
| 1 | Primera vez | En un navegador donde nunca se ha usado Pulso, al abrirlo y pulsar reproducir suena el ritmo de ejemplo | Pasa | Correcta |
| 2 | Componer | Se hacen 8 compases copiando en varios a la vez y retocando, sin silencios de espera al empezar; vaciar, deshacer, rehacer y la barra espaciadora funcionan | Pasa | Correcta |
| 3 | Sonidos | Se nota el efecto de los cuatro controles en cada sonido, y cambiar un ritmo no altera otro; se hace un ritmo nuevo con los sonidos de otro ya hecho | Pasa | Correcta. Mide que el audio cambia, no cómo se percibe |
| 4 | Bucle | Suena 5 minutos sin saltos ni pausas, incluso en otra pestaña; siempre se sabe qué compás suena; también se puede repetir solo el compás que se edita | Pasa | Parcial: no se lanzó la prueba de 5 minutos; sí las cortas de reproducción |
| 5 | Guardar | Al cerrar el navegador y volver, todo sigue igual | Pasa | Correcta al repetirla (ver nota) |
| 6 | Copia de seguridad | Se recupera en otro navegador, con los ritmos y sus sonidos, y al recuperarla dos veces no se repiten | Pasa | Correcta |
| 7 | Audio | A 120 BPM, 1, 2 y 4 repeticiones duran 16, 32 y 64 segundos; el archivo lleva el nombre del ritmo y suena igual que en Pulso, salvo el apagado final | Pasa | Correcta al repetirla (ver nota) |
| 8 | Prueba final | En 15 minutos como máximo y sin ayuda, se hace un ritmo desde cero y se coloca en un vídeo de Google Vids, sin otro programa de música. El tiempo cuenta desde que se abre Pulso hasta que el audio suena en el vídeo, con Google Vids ya abierto | Pasa | Parcial: solo hasta descargar el archivo. No incluye Google Vids ni el tiempo |

## Nota sobre las comprobaciones automáticas
Son pruebas en las que el ordenador maneja Pulso solo, en Chrome y en Edge.

- La revisión del código y las pruebas de reglas y cálculos salieron bien.
- En Chrome y Edge, 235 de 242 salieron bien a la primera y 7 fallaron: las del punto 5 (en Chrome) y del punto 7 (en los dos), y otras cuatro de fuera de esta lista.
- Se repitieron esas pruebas en los dos navegadores, con menos a la vez, y pasaron todas, sin cambiar nada en Pulso.
- Lo más probable es que fallaran por tener el ordenador muchas pruebas abiertas a la vez, pero la causa no se ha confirmado.
