# Pruebas de Pulso

- `reglas/`: comprueba cálculos sin abrir el navegador (Vitest). `npm test`
- `navegador/`: usa Pulso como una persona, en Chrome y Edge (Playwright). `npm run test:navegador`

El nombre de cada prueba empieza por el apartado que comprueba, por ejemplo `[PRD 3.1] …` o `[PRD 8.5] …`. Así se pueden lanzar solo esas: `npx playwright test -g "PRD 8.5"`.

## Las ocho pruebas del PRD (apartado 8)
La persona da el resultado final. Esto indica qué puede comprobar antes Claude.

| N.º | Prueba | Tareas del plan | Dónde se comprueba | Solo la persona |
|---|---|---|---|---|
| 8.1 | Primera vez | 1.1, 2.3 | navegador | Que se oye bien |
| 8.2 | Componer | 1.1, 2.2, 2.3, 2.4, 5.2 | reglas y navegador | |
| 8.3 | Sonidos | 1.2, 2.3, 3.3 | reglas y navegador | Que se nota cada control |
| 8.4 | Bucle | 2.1, 2.3 | reglas y navegador | Que no hay saltos audibles |
| 8.5 | Guardar | 3.1 | navegador | |
| 8.6 | Copia de seguridad | 3.4 | navegador | |
| 8.7 | Audio | 4.1, 4.2 | reglas y navegador | Que suena igual que en Pulso |
| 8.8 | Prueba final | Todas | | Entera: usa su cuenta de Google Vids |

## Los fallos del apartado 5 del PRD
Se nombran `[PRD 5] …`. «Reglas» está en `reglas/`; lo demás, en `navegador/`.

| Situación | Dónde se comprueba |
|---|---|
| Ritmo vacío o a volumen cero | No descarga y dice por qué: `descargar.spec.ts`. Reproduce en silencio: reglas, `motor.test.ts` |
| Nombre en blanco | `pantalla.spec.ts` (`[PRD 3.4] nombre…`), `mis-ritmos.spec.ts` y reglas, `almacen.test.ts` |
| Nombre muy largo | `guardar.spec.ts` (almacén bloqueado), `mis-ritmos.spec.ts` y reglas, `ritmos.test.ts` |
| Dos ritmos con el mismo nombre | `mis-ritmos.spec.ts` (`[PRD 3.4] cambiar el nombre…`) y reglas, `ritmos.test.ts` |
| El navegador no deja guardar | `guardar.spec.ts`, `copia.spec.ts`, `pestana.spec.ts`; con otro aviso a la vez, `fallos.spec.ts` |
| Copia dañada o ajena | `copia.spec.ts` |
| Abierto en otra pestaña | `pestana.spec.ts` |
| No se puede reproducir | `fallos.spec.ts` |
| No se puede preparar el audio | `descargar.spec.ts` |
| Los cuatro sonidos a la vez | Reglas, `sonidos.test.ts` y `wav.test.ts` |
| Datos guardados que no se entienden (no está en la tabla del PRD) | `fallos.spec.ts` y reglas, `guardado.test.ts` |
