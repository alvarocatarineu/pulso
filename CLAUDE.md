# Pulso

Caja de ritmos de 8 compases que se usa en el navegador del ordenador (Chrome y Edge).

- `prd-de-pulso.md`: qué debe hacer. Manda sobre todo lo demás. Si algo falta o se contradice, pregunta; no añadas funciones.
- `PLAN.md`: tareas, orden, modelo de cada una y cómo se comprueba. Antes de una tarea, lee sus apartados 2 y 3.
- `pruebas/LEEME.md`: dónde se comprueba cada una de las ocho pruebas del PRD.

## Cómo tratar a la persona
No es programadora y es su primera aplicación. Háblale en español, paso a paso, con palabras sencillas, y aclara cada término técnico la primera vez.

## Comandos
| Comando | Qué hace |
|---|---|
| `npm run dev` | Abre Pulso para probarlo en http://localhost:5173 |
| `npm test` | Pruebas de reglas y cálculos |
| `npm run test:navegador` | Prepara la versión final y la prueba en Chrome y Edge |
| `npm run build` | Revisa los tipos y prepara la versión final en `dist/` |
| `npm run lint` | Revisa código y formato, sin cambiar nada |
| `npm run format` | Corrige el formato y lo que tenga arreglo seguro. No toca los `.md` |
| `npm run comprobar` | Todo lo anterior seguido; se usa al cerrar una fase |

Durante una tarea, ejecuta solo sus pruebas.

## Dónde va cada cosa
| Carpeta | Contenido |
|---|---|
| `src/estado` | Qué es un ritmo y sus cambios, deshacer y rehacer |
| `src/audio` | Sonidos, reproducción y archivo WAV |
| `src/guardado` | Guardado, una sola pestaña y copia de seguridad |
| `src/pantalla` | Lo que se ve. Solo aquí y en `src/main.tsx` se usa React |
| `src/estilos` | Colores, letras y estilos |
| `pruebas/reglas` | Pruebas sin navegador (`*.test.ts`) |
| `pruebas/navegador` | Pruebas con navegador (`*.spec.ts`) |

## Convenciones
- Nombres propios del código, textos y comentarios, en español. Sin tildes ni eñes en nombres de archivos, funciones y variables.
- Componentes de pantalla en `Mayuscula.tsx`; el resto de archivos, en minúscula.
- Los comentarios explican el porqué, no lo que ya se lee en el código.
- Todo cambio de un ritmo pasa por `src/estado`, para que se pueda deshacer y se guarde.
- Reproducción y WAV usan las mismas muestras de `src/audio/sonidos.ts`, a 48 kHz.
- El puerto 5173 no se cambia: los ritmos se guardan por dirección y parecerían perdidos.
- Los nombres de las pruebas empiezan por su apartado: `[PRD 3.1] …`.
- No se silencia una regla de revisión ni se quita una prueba para que todo salga bien.
- No se instalan piezas nuevas sin explicarlo antes a la persona. Se instalan con `--save-exact`, para fijar la versión.

## Git
- Commit local al cerrar cada fase. Subir a GitHub solo con permiso de la persona, diciendo qué archivos y a qué rama.
- El repositorio es público: nada de claves, datos personales ni copias del diseño (`referencia/` está excluida).
- No tocar `cambios-diseno.txt`.
