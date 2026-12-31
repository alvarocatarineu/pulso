import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { MUESTRAS } from '../muestras/ritmos.ts';

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const casilla = (page: Page, sonido: string, n: number) => boton(page, `${sonido}, casilla ${n}`);
const compas = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^Compás ${n},`) });
const nombre = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });
const deslizador = (page: Page, control: string) =>
  page.getByRole('slider', { name: control, exact: true });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Mis ritmos' });
const pregunta = (page: Page) => page.getByRole('alertdialog', { name: 'Borrar ritmo' });
const copiarEn = (page: Page) => page.getByRole('dialog', { name: 'Copiar compás' });
const vaciar = (page: Page) => page.getByRole('dialog', { name: 'Vaciar' });
const descarga = (page: Page) => page.getByRole('dialog', { name: 'Descargar audio' });
const abrirRitmo = (page: Page, ritmo: string) =>
  panel(page)
    .locator('button[aria-current]')
    .filter({ has: page.getByText(ritmo, { exact: true }) });

// En Linux sin configuración regional, Chrome llama «download» a un archivo con tildes.
test.use({ launchOptions: { env: { ...process.env, LANG: 'C.UTF-8' } as Record<string, string> } });

const enfocado = (destino: Locator) => destino.evaluate((el) => el === document.activeElement);

/** Avanza (o retrocede) con el tabulador hasta `destino`, como lo haría una persona. */
async function ir(page: Page, destino: Locator, tecla: 'Tab' | 'Shift+Tab' = 'Tab') {
  await expect(destino).toBeVisible();
  for (let i = 0; i < 60; i++) {
    if (await enfocado(destino)) return;
    await page.keyboard.press(tecla);
  }
  throw new Error(`Con el tabulador no se llega a ${destino}`);
}

async function pulsar(page: Page, destino: Locator, tecla: 'Enter' | 'Space' = 'Enter') {
  await ir(page, destino);
  await page.keyboard.press(tecla);
}

/** Entra en la cuadrícula y va con las flechas hasta la casilla pedida. */
async function irACasilla(page: Page, fila: number, columna: number) {
  const dentro = () => page.evaluate(() => document.activeElement?.getAttribute('data-casilla'));
  await expect(casilla(page, 'Bombo', 1)).toBeVisible();
  for (let i = 0; i < 60 && (await dentro()) == null; i++) await page.keyboard.press('Tab');
  const actual = Number(await dentro());
  const dx = columna - 1 - (actual % 16);
  const dy = fila - Math.floor(actual / 16);
  for (let i = 0; i < Math.abs(dx); i++)
    await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
  for (let i = 0; i < Math.abs(dy); i++)
    await page.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp');
}
const BOMBO = 0;
const CAJA = 1;
const PLATILLO = 2;

async function cargar(page: Page) {
  await page.addInitScript(
    (texto) => {
      if (sessionStorage.getItem('sembrado')) return;
      sessionStorage.setItem('sembrado', 'si');
      localStorage.setItem('pulso', texto);
    },
    JSON.stringify({ version: 1, actual: MUESTRAS[0].id, ritmos: MUESTRAS }),
  );
  await page.goto('/');
  await expect(nombre(page)).toHaveValue(MUESTRAS[0].nombre);
}

async function inicio(page: Page) {
  await page.goto('/');
  await expect(boton(page, 'Reproducir')).toBeVisible();
}

test('[PRD 4.4] flujo 2 con teclado: crear un ritmo', async ({ page }) => {
  await inicio(page);
  await pulsar(page, boton(page, 'Mis ritmos'));
  await pulsar(page, boton(page, 'Nuevo ritmo'));
  await expect(panel(page)).toHaveCount(0);
  await expect(boton(page, 'Este compás')).toHaveAttribute('aria-pressed', 'true');
  await expect(nombre(page)).not.toBeFocused();

  await irACasilla(page, BOMBO, 1);
  await page.keyboard.press('Enter');
  await expect(casilla(page, 'Bombo', 1)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
  await irACasilla(page, CAJA, 5);
  await page.keyboard.press('Enter');
  await expect(casilla(page, 'Caja', 5)).toHaveAttribute('aria-pressed', 'true');

  await pulsar(page, boton(page, 'Todo el ritmo'));
  await ir(page, boton(page, 'Copiar en…'));
  await page.keyboard.press('Enter');
  await expect(copiarEn(page)).toBeVisible();
  await pulsar(page, boton(page, 'Copiar'));
  await expect(compas(page, 8)).toHaveAccessibleName(/con golpes/);
  await expect(boton(page, 'Copiar en…')).toBeFocused();

  await pulsar(page, compas(page, 3));
  await expect(page.getByRole('heading', { name: 'Compás 3' })).toBeVisible();
  await irACasilla(page, PLATILLO, 3);
  await page.keyboard.press('Enter');
  await expect(casilla(page, 'Platillo', 3)).toHaveAttribute('aria-pressed', 'true');

  await ir(page, compas(page, 1), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(boton(page, 'Reproducir')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
});

test('[PRD 4.4] flujo 3 con teclado: crear un sonido', async ({ page }) => {
  await inicio(page);
  await pulsar(page, boton(page, 'Platillo'));
  await expect(page.getByRole('heading', { name: 'Sonido: Platillo' })).toBeVisible();
  const tono = deslizador(page, 'Tono');
  const original = await tono.inputValue();
  await ir(page, tono);
  await page.keyboard.press('ArrowRight');
  await expect(tono).not.toHaveValue(original);
  await page.keyboard.press('Control+z');
  await expect(tono).toHaveValue(original);
  await page.keyboard.press('ArrowLeft');
  await expect(tono).not.toHaveValue(original);
  await ir(page, boton(page, 'Restablecer'), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(tono).toHaveValue(original);
});

test('[PRD 4.4] flujo 4 con teclado: corregir un error', async ({ page }) => {
  await inicio(page);
  await irACasilla(page, CAJA, 1);
  await page.keyboard.press('Enter');
  await pulsar(page, boton(page, 'Copiar en…'));
  await expect(copiarEn(page)).toBeVisible();
  for (const n of [2, 3]) await pulsar(page, copiarEn(page).getByRole('button', { name: `${n}` }));
  await pulsar(page, boton(page, 'Copiar'));
  await ir(page, compas(page, 5));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Compás 5' })).toBeVisible();

  await page.keyboard.press('Control+z');
  await expect(page.getByRole('heading', { name: 'Compás 2' })).toBeVisible();
  await expect(casilla(page, 'Caja', 1)).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Control+y');
  await expect(casilla(page, 'Caja', 1)).toHaveAttribute('aria-pressed', 'true');
});

test('[PRD 4.4] deshacer y rehacer con el botón: el foco no se pierde al quedar sin pasos', async ({
  page,
}) => {
  await inicio(page);
  await irACasilla(page, CAJA, 1);
  await page.keyboard.press('Enter');
  const deshacer = boton(page, 'Deshacer');
  const rehacer = boton(page, 'Rehacer');
  await ir(page, deshacer, 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(deshacer).toBeDisabled();
  // El navegador quita el foco a lo desactivado algo después, no en el mismo instante.
  await page.waitForTimeout(200);
  await expect(deshacer).toBeFocused();
  await expect(deshacer).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(rehacer).toBeEnabled();
  await pulsar(page, rehacer);
  await expect(rehacer).toBeDisabled();
  await page.waitForTimeout(200);
  await expect(rehacer).toBeFocused();
});

test('[PRD 4.4] flujo 5 con teclado: llevar el ritmo a un vídeo', async ({ page }) => {
  await inicio(page);
  await pulsar(page, boton(page, 'Descargar audio'));
  await expect(descarga(page)).toBeVisible();
  await ir(page, descarga(page).getByRole('textbox', { name: 'Nombre' }));
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Mi vídeo');
  const dos = descarga(page).getByRole('button', { name: /^2 veces/ });
  await pulsar(page, dos, 'Space');
  await expect(dos).toHaveAttribute('aria-pressed', 'true');
  await ir(page, boton(page, 'Descargar'));
  const [archivo] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Enter'),
  ]);
  expect(archivo.suggestedFilename()).toBe('Mi vídeo.wav');
  await expect(page.getByRole('status')).toContainText('«Mi vídeo.wav»');
  await expect(boton(page, 'Descargar audio')).toBeFocused();
});

test('[PRD 4.4] flujo 6 con teclado: seguir otro día', async ({ page }) => {
  await cargar(page);
  await irACasilla(page, CAJA, 2);
  await page.keyboard.press('Enter');
  await page.reload();
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
  await pulsar(page, boton(page, 'Mis ritmos'));
  await pulsar(page, abrirRitmo(page, MUESTRAS[2].nombre));
  await expect(panel(page)).toHaveCount(0);
  await expect(nombre(page)).toHaveValue(MUESTRAS[2].nombre);
  await expect(boton(page, 'Reproducir')).toBeVisible();
});

test('[PRD 4.4] el espacio funciona desde que aparece la pantalla', async ({ page }) => {
  // Lo pulsa en el mismo instante en que se dibuja la cuadrícula.
  await page.addInitScript(() => {
    const vigia = new MutationObserver(() => {
      if (!document.querySelector('[aria-label="Caja, casilla 2"]')) return;
      vigia.disconnect();
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
      );
    });
    vigia.observe(document, { subtree: true, childList: true });
  });
  await page.goto('/');
  await expect(boton(page, 'Parar')).toBeVisible();
});

test('[PRD 4.4] flujo 7 con teclado: otro ritmo con los mismos sonidos', async ({ page }) => {
  await cargar(page);
  await pulsar(page, boton(page, 'Mis ritmos'));
  await pulsar(page, boton(page, `Duplicar ${MUESTRAS[1].nombre}`));
  await expect(nombre(page)).toHaveValue(`${MUESTRAS[1].nombre} (2)`);
  await pulsar(page, boton(page, 'Vaciar'));
  await pulsar(page, boton(page, 'Todo el ritmo').and(vaciar(page).getByRole('button')));
  await expect(compas(page, 1)).toHaveAccessibleName(/vacío/);
  await irACasilla(page, BOMBO, 1);
  await page.keyboard.press('Enter');
  await expect(casilla(page, 'Bombo', 1)).toHaveAttribute('aria-pressed', 'true');
});

test('[PRD 4.4] flujo 8 con teclado: borrar un ritmo, cancelando antes', async ({ page }) => {
  await cargar(page);
  const abierto = MUESTRAS[0].nombre;
  await pulsar(page, boton(page, 'Mis ritmos'));
  await pulsar(page, boton(page, `Borrar ${abierto}`));
  await expect(pregunta(page)).toContainText(abierto);
  await page.keyboard.press('Escape');
  await expect(pregunta(page)).toHaveCount(0);
  await expect(boton(page, `Borrar ${abierto}`)).toBeFocused();
  await page.keyboard.press('Enter');
  await pulsar(page, boton(page, 'Borrar ritmo'));
  await expect(abrirRitmo(page, abierto)).toHaveCount(0);
  // El foco queda en la fila que ocupa su sitio, no perdido.
  await expect(panel(page).locator('li button:focus')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(nombre(page)).not.toHaveValue(abierto);
  await expect(boton(page, 'Mis ritmos')).toBeFocused();
});

test('[PRD 4.4] el tabulador entra y sale de las 64 casillas de una vez', async ({ page }) => {
  await inicio(page);
  await irACasilla(page, CAJA, 7);
  await page.keyboard.press('Tab');
  await expect(boton(page, 'Platillo')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(casilla(page, 'Caja', 7)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(boton(page, 'Caja')).toBeFocused();
});

/** Recorre una vuelta de tabulador y comprueba que en cada parada se ve qué está elegido. */
async function recorrer(page: Page, minimo: number) {
  const vistas = new Set<string>();
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press('Tab');
    const parada = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (el === document.body) return null;
      const estilo = getComputedStyle(el);
      const caja = el.getBoundingClientRect();
      // Cuánto de él queda dentro de la ventana del navegador.
      const ancho = Math.min(caja.right, innerWidth) - Math.max(caja.left, 0);
      const alto = Math.min(caja.bottom, innerHeight) - Math.max(caja.top, 0);
      el.dataset.parada ??= String(document.querySelectorAll('[data-parada]').length);
      return {
        id: el.dataset.parada,
        que: el.getAttribute('aria-label') ?? el.textContent ?? el.tagName,
        contorno: estilo.outlineStyle !== 'none' && Number.parseFloat(estilo.outlineWidth) >= 2,
        visible: Math.max(0, ancho) * Math.max(0, alto) >= 0.9 * caja.width * caja.height,
      };
    });
    // Desde el último se pasa por la barra del navegador, que la página ve como `body`.
    if (!parada) continue;
    expect(parada, parada.que).toMatchObject({
      contorno: true,
      visible: true,
    });
    if (vistas.has(parada.id as string)) break;
    vistas.add(parada.id as string);
  }
  expect(vistas.size).toBeGreaterThanOrEqual(minimo);
}

/** Abre cada ventana con el teclado, la revisa y la cierra con Esc. */
async function cadaVentana(page: Page, revisar: (minimo: number) => Promise<void>) {
  await pulsar(page, boton(page, 'Mis ritmos'));
  await expect(panel(page)).toBeVisible();
  await revisar(16);
  await pulsar(page, boton(page, `Borrar ${MUESTRAS[3].nombre}`));
  await expect(pregunta(page)).toBeVisible();
  await revisar(2);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);

  for (const [abre, ventana, minimo] of [
    ['Copiar en…', copiarEn(page), 8],
    ['Vaciar', vaciar(page), 2],
    ['Descargar audio', descarga(page), 6],
  ] as const) {
    await pulsar(page, boton(page, abre));
    await expect(ventana).toBeVisible();
    await revisar(minimo);
    await page.keyboard.press('Escape');
    await expect(ventana).toHaveCount(0);
    await expect(boton(page, abre)).toBeFocused();
  }
}

test('[PRD 4.4] se ve qué está elegido en cada parada de la pantalla y de cada ventana', async ({
  page,
}) => {
  await cargar(page);
  await recorrer(page, 25);
  await cadaVentana(page, (minimo) => recorrer(page, minimo));
});

test('[PRD 4.4] al cerrarse un aviso con el teclado, se sigue viendo dónde se está', async ({
  page,
}) => {
  await page.clock.install();
  await inicio(page);
  const guardarCopia = async () => {
    await pulsar(page, boton(page, 'Mis ritmos'));
    await pulsar(page, boton(page, 'Guardar copia de seguridad'));
    await ir(page, boton(page, 'Cerrar aviso'));
  };
  const pantalla = page.locator('[data-pantalla]');

  await guardarCopia();
  await page.keyboard.press('Enter');
  await expect(pantalla).toBeFocused();
  await expect(pantalla).toHaveCSS('outline-offset', '-3px');

  // Y si se va solo a los 8 segundos con el foco en su botón.
  await guardarCopia();
  await page.clock.fastForward(9000);
  await expect(boton(page, 'Cerrar aviso')).toHaveCount(0);
  await expect(pantalla).toBeFocused();
});

test('[PRD 4.4] con 200 % de zoom se llega a todo', async ({ page }) => {
  await page.setViewportSize({ width: 683, height: 314 });
  await cargar(page);
  await recorrer(page, 25);
  await cadaVentana(page, (minimo) => recorrer(page, minimo));

  // Las casillas, con las flechas, de una esquina a la otra.
  await irACasilla(page, BOMBO, 16);
  await expect(casilla(page, 'Bombo', 16)).toBeInViewport({ ratio: 0.9 });
  await irACasilla(page, PLATILLO + 1, 1);
  await expect(casilla(page, 'Palmada', 1)).toBeInViewport({ ratio: 0.9 });
});

test('[PRD 4.4] lo que suena no se distingue solo por el color', async ({ page }) => {
  await inicio(page);
  await page.keyboard.press('Space');
  await expect(compas(page, 1)).toContainText('suena');
  await expect(page.locator('[aria-hidden] span[data-activa]')).toHaveCSS('box-shadow', /inset/);
});

async function sinInfracciones(page: Page, estado: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const resumen = violations.map((v) => ({
    regla: v.id,
    donde: v.nodes.map((n) => `${n.target.join(' ')}: ${n.failureSummary}`),
  }));
  expect.soft(resumen, estado).toEqual([]);
}

test('[PRD 4.4] axe: pantalla, sonando, compás vacío y ventanas', async ({ page }) => {
  await cargar(page);
  await sinInfracciones(page, 'ejemplo');
  await boton(page, 'Reproducir').click();
  await expect(boton(page, 'Parar')).toBeVisible();
  await expect(compas(page, 1)).toContainText('uena');
  await sinInfracciones(page, 'sonando');
  await boton(page, 'Parar').click();

  await boton(page, 'Mis ritmos').click();
  await expect(panel(page)).toBeVisible();
  await sinInfracciones(page, 'Mis ritmos');
  await boton(page, `Borrar ${MUESTRAS[0].nombre}`).click();
  await expect(pregunta(page)).toBeVisible();
  await sinInfracciones(page, 'pregunta de borrar');
  await page.keyboard.press('Escape');
  await boton(page, 'Nuevo ritmo').click();
  await expect(page.getByText('Pulsa una casilla para añadir un golpe')).toBeVisible();
  await sinInfracciones(page, 'compás vacío');

  await boton(page, 'Descargar audio').click();
  await expect(descarga(page)).toContainText('No hay nada que descargar');
  await sinInfracciones(page, 'descargar mudo');
  await page.keyboard.press('Escape');
  await casilla(page, 'Bombo', 1).click();
  await boton(page, 'Copiar en…').click();
  await expect(copiarEn(page)).toBeVisible();
  await sinInfracciones(page, 'copiar en');
  await page.keyboard.press('Escape');
  await boton(page, 'Vaciar').click();
  await expect(vaciar(page)).toBeVisible();
  await sinInfracciones(page, 'vaciar');
  await page.keyboard.press('Escape');
  await boton(page, 'Descargar audio').click();
  await expect(boton(page, 'Descargar')).toBeEnabled();
  await sinInfracciones(page, 'descargar');
});

test('[PRD 4.4] axe: aviso informativo y de error', async ({ page }) => {
  await inicio(page);
  await boton(page, 'Mis ritmos').click();
  await boton(page, 'Guardar copia de seguridad').click();
  await expect(page.getByRole('status')).toContainText('Copia de seguridad guardada');
  await sinInfracciones(page, 'aviso informativo');
  await boton(page, 'Mis ritmos').click();
  await page
    .getByLabel('Archivo de la copia')
    .setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('no') });
  await expect(page.getByRole('alert')).toContainText('Archivo dañado');
  await sinInfracciones(page, 'aviso de error');
});

test('[PRD 4.4] axe: el navegador no deja guardar', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('lleno', 'QuotaExceededError');
    };
  });
  await inicio(page);
  await casilla(page, 'Caja', 1).click();
  await expect(page.getByRole('alert')).toContainText('no deja guardar');
  await sinInfracciones(page, 'no deja guardar');
});

test('[PRD 4.4] axe: abierto en otra pestaña', async ({ page, context }) => {
  await inicio(page);
  const otra = await context.newPage();
  await otra.goto('/');
  await expect(otra.getByRole('alertdialog')).toBeVisible();
  await sinInfracciones(otra, 'otra pestaña');
});
