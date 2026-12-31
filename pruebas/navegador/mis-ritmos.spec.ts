import { expect, type Page, test } from '@playwright/test';
import { MUESTRAS } from '../muestras/ritmos.ts';

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const casilla = (page: Page, sonido: string, n: number) => boton(page, `${sonido}, casilla ${n}`);
const compas = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^Compás ${n},`) });
const nombre = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });
const velocidad = (page: Page) => page.getByRole('spinbutton', { name: 'Velocidad' });
const tono = (page: Page) => page.getByRole('slider', { name: 'Tono', exact: true });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Mis ritmos' });
const pregunta = (page: Page) => page.getByRole('alertdialog', { name: 'Borrar ritmo' });
const filas = (page: Page) => panel(page).getByRole('listitem');
/** Los nombres de la lista, en orden. */
const lista = (page: Page) => filas(page).locator('button[aria-current] span:first-child');
/** El botón que abre un ritmo: su nombre empieza por el del ritmo y sigue con el detalle. */
const fila = (page: Page, ritmo: string) =>
  filas(page)
    .locator('button[aria-current]')
    .filter({ has: page.getByText(ritmo, { exact: true }) });

const abrirPanel = async (page: Page) => {
  await boton(page, 'Mis ritmos').click();
  await expect(panel(page)).toBeVisible();
};

async function renombrar(page: Page, antes: string, despues: string) {
  await boton(page, `Cambiar el nombre de ${antes}`).click();
  const campo = page.getByRole('textbox', { name: 'Nombre nuevo' });
  await campo.fill(despues);
  await campo.press('Enter');
}

async function borrar(page: Page, ritmo: string) {
  await boton(page, `Borrar ${ritmo}`).click();
  await boton(page, 'Borrar ritmo').click();
}

/** Deja guardados los cuatro ritmos de muestra antes de la primera visita, y solo entonces. */
async function cargarMuestras(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-30T18:00:00'));
  await page.addInitScript(
    (texto) => {
      if (sessionStorage.getItem('sembrado')) return;
      sessionStorage.setItem('sembrado', 'si');
      localStorage.setItem('pulso', texto);
    },
    JSON.stringify({ version: 1, actual: MUESTRAS[0].id, ritmos: MUESTRAS }),
  );
  await page.goto('/');
  await expect(nombre(page)).toHaveValue('Cabecera');
}

test('[PRD 3.4] la lista dice cuándo se usó cada ritmo, el más reciente arriba', async ({
  page,
}) => {
  await cargarMuestras(page);
  await abrirPanel(page);
  await expect(lista(page)).toHaveText(MUESTRAS.map((r) => r.nombre));
  await expect(fila(page, 'Cabecera')).toContainText('Abierto ahora, 120 BPM');
  await expect(fila(page, 'Cabecera')).toHaveAttribute('aria-current', 'true');
  await expect(fila(page, 'Cámara rápida')).toContainText('Usado ayer, 180 BPM');
  await expect(fila(page, 'Receta en 30 segundos')).toContainText(
    'Usado el 28 de diciembre, 100 BPM',
  );
  await page.screenshot({ path: 'test-results/mis-ritmos.png' });
  await boton(page, 'Borrar Receta en 30 segundos').click();
  await expect(pregunta(page)).toContainText('¿Borrar «Receta en 30 segundos»?');
  await expect(pregunta(page)).toContainText('no se puede deshacer');
  await page.screenshot({ path: 'test-results/mis-ritmos-borrar.png' });
  await boton(page, 'Cancelar').click();

  // Otro día y otro año.
  await boton(page, 'Cerrar').click();
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00'));
  await abrirPanel(page);
  await expect(fila(page, 'Cámara rápida')).toContainText('Usado el 29 de diciembre de 2026,');
  await fila(page, 'Créditos').click();
  await abrirPanel(page);
  await fila(page, 'Cabecera').click();
  await abrirPanel(page);
  await expect(lista(page)).toHaveText([
    'Cabecera',
    'Créditos',
    'Cámara rápida',
    'Receta en 30 segundos',
  ]);
  await expect(fila(page, 'Créditos')).toContainText('Usado hoy, 75 BPM');
});

test('[PRD flujo 2] crear un ritmo y componerlo', async ({ page }) => {
  await page.goto('/');
  await abrirPanel(page);
  await boton(page, 'Nuevo ritmo').click();
  await expect(panel(page)).toHaveCount(0);
  await expect(nombre(page)).toHaveValue('Ritmo 1');
  await expect(nombre(page)).not.toBeFocused();
  await expect(page.getByRole('heading', { name: 'Compás 1' })).toBeVisible();
  await expect(boton(page, 'Este compás')).toHaveAttribute('aria-pressed', 'true');
  await expect(compas(page, 1)).toHaveAccessibleName(/vacío/);

  await casilla(page, 'Bombo', 1).click();
  // El espacio reproduce porque el cursor no está en el nombre.
  await page.keyboard.press(' ');
  await expect(boton(page, 'Parar')).toBeVisible();
  await casilla(page, 'Caja', 5).click();
  await boton(page, 'Copiar en…').click();
  await boton(page, 'Copiar').click();
  await expect(compas(page, 8)).toHaveAccessibleName(/con golpes/);
  await compas(page, 3).click();
  await casilla(page, 'Platillo', 3).click();
  await boton(page, 'Todo el ritmo').click();
  await compas(page, 1).click();
  await expect(boton(page, 'Parar')).toBeVisible();
  await expect(boton(page, 'Todo el ritmo')).toHaveAttribute('aria-pressed', 'true');
});

test('[PRD flujo 6] seguir otro día y abrir otro ritmo', async ({ page }) => {
  await cargarMuestras(page);
  await casilla(page, 'Caja', 2).click();
  await page.reload();
  await expect(nombre(page)).toHaveValue('Cabecera');
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');

  await boton(page, 'Reproducir').click();
  await expect(boton(page, 'Parar')).toBeVisible();
  // Elegir el abierto solo cierra el panel.
  await abrirPanel(page);
  await fila(page, 'Cabecera').click();
  await expect(panel(page)).toHaveCount(0);
  await expect(boton(page, 'Parar')).toBeVisible();

  await abrirPanel(page);
  await fila(page, 'Cámara rápida').click();
  await expect(panel(page)).toHaveCount(0);
  await expect(boton(page, 'Reproducir')).toBeVisible();
  await expect(nombre(page)).toHaveValue('Cámara rápida');
  await expect(velocidad(page)).toHaveValue('180');
  await page.reload();
  await expect(nombre(page)).toHaveValue('Cámara rápida');
});

test('[PRD flujo 7] duplicar conserva los sonidos sin tocar el original', async ({ page }) => {
  await cargarMuestras(page);
  const original = await tono(page).inputValue();
  await boton(page, 'Reproducir').click();
  await abrirPanel(page);
  await boton(page, 'Duplicar Cabecera').click();
  await expect(panel(page)).toHaveCount(0);
  await expect(nombre(page)).toHaveValue('Cabecera (2)');
  await expect(boton(page, 'Reproducir')).toBeVisible();
  await expect(tono(page)).toHaveValue(original);

  await tono(page).fill('91');
  await expect(page.locator('[data-casilla][aria-pressed="true"]')).not.toHaveCount(0);
  await boton(page, 'Vaciar').click();
  const vaciar = page.getByRole('dialog', { name: 'Vaciar' });
  await vaciar.getByRole('button', { name: 'Todo el ritmo' }).click();
  await expect(vaciar).toHaveCount(0);
  await expect(page.locator('[data-casilla][aria-pressed="true"]')).toHaveCount(0);
  for (let n = 1; n <= 8; n++) await expect(compas(page, n)).toHaveAccessibleName(/vacío/);
  await expect(tono(page)).toHaveValue('91');

  await abrirPanel(page);
  await fila(page, 'Cabecera').click();
  await expect(tono(page)).toHaveValue(original);
  await expect(casilla(page, 'Bombo', 1)).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await abrirPanel(page);
  await expect(lista(page).first()).toHaveText('Cabecera');
  await expect(lista(page).nth(1)).toHaveText('Cabecera (2)');
});

test('[PRD flujo 8] borrar: preguntar, cancelar, confirmar y foco', async ({ page }) => {
  await cargarMuestras(page);
  await abrirPanel(page);

  // Cancelar con Esc cierra solo la pregunta y devuelve el foco a su botón.
  await boton(page, 'Borrar Cámara rápida').click();
  await expect(pregunta(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(pregunta(page)).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await expect(boton(page, 'Borrar Cámara rápida')).toBeFocused();

  // Uno que no está abierto.
  await borrar(page, 'Cámara rápida');
  await expect(panel(page)).toBeVisible();
  await expect(filas(page)).toHaveCount(3);
  await expect(fila(page, 'Receta en 30 segundos')).toBeFocused();
  await expect(nombre(page)).toHaveValue('Cabecera');

  // El abierto: se abre el usado más recientemente.
  await borrar(page, 'Cabecera');
  await expect(nombre(page)).toHaveValue('Receta en 30 segundos');
  await expect(fila(page, 'Receta en 30 segundos')).toContainText('Abierto ahora');

  // El de abajo del todo: el foco sube.
  await borrar(page, 'Créditos');
  await expect(fila(page, 'Receta en 30 segundos')).toBeFocused();

  // El último crea uno vacío.
  await borrar(page, 'Receta en 30 segundos');
  await expect(lista(page)).toHaveText(['Ritmo 1']);
  await expect(fila(page, 'Ritmo 1')).toBeFocused();
  await expect(nombre(page)).toHaveValue('Ritmo 1');
  await expect(compas(page, 1)).toHaveAccessibleName(/vacío/);
  await page.reload();
  await abrirPanel(page);
  await expect(lista(page)).toHaveText(['Ritmo 1']);
});

test('[PRD 3.4] cambiar el nombre en la fila: repetido, en blanco, largo y Esc', async ({
  page,
}) => {
  await cargarMuestras(page);
  await abrirPanel(page);
  const campo = page.getByRole('textbox', { name: 'Nombre nuevo' });

  await renombrar(page, 'Créditos', 'Cabecera');
  await expect(lista(page).nth(3)).toHaveText('Cabecera (2)');
  await expect(boton(page, 'Cambiar el nombre de Cabecera (2)')).toBeFocused();
  await expect(campo).toHaveCount(0);

  await renombrar(page, 'Cabecera (2)', '   ');
  await expect(lista(page).nth(3)).toHaveText('Cabecera (2)');

  await renombrar(page, 'Cabecera (2)', 'a'.repeat(80));
  await expect(lista(page).nth(3)).toHaveText('a'.repeat(60));
  await boton(page, `Borrar ${'a'.repeat(60)}`).click();
  await page.screenshot({ path: 'test-results/mis-ritmos-borrar-largo.png' });
  await page.keyboard.press('Escape');
  await page.screenshot({ path: 'test-results/mis-ritmos-largo.png' });

  // Salir del campo fija el nombre.
  await boton(page, 'Cambiar el nombre de Cabecera').click();
  await expect(campo).toBeFocused();
  await campo.fill('Intro');
  await panel(page).getByRole('heading', { name: 'Mis ritmos' }).click();
  await expect(nombre(page)).toHaveValue('Intro');

  // Esc deja el nombre y el panel; el segundo Esc ya cierra.
  await boton(page, 'Cambiar el nombre de Intro').click();
  await campo.fill('Otro');
  await campo.press('Escape');
  await expect(campo).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await expect(lista(page).first()).toHaveText('Intro');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(boton(page, 'Mis ritmos')).toBeFocused();
});

test('[PRD 4.2] una lista larga se desplaza sola y el resto sigue a la vista', async ({ page }) => {
  await page.goto('/');
  for (let i = 0; i < 12; i++) {
    await abrirPanel(page);
    await boton(page, 'Nuevo ritmo').click();
  }
  await abrirPanel(page);
  await expect(lista(page).first()).toHaveText('Ritmo 12');
  for (const control of [boton(page, 'Nuevo ritmo'), boton(page, 'Recuperar copia')]) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  await expect(fila(page, 'Ritmo de ejemplo')).not.toBeInViewport();
  await fila(page, 'Ritmo de ejemplo').scrollIntoViewIfNeeded();
  await expect(fila(page, 'Ritmo de ejemplo')).toBeInViewport({ ratio: 1 });
  await expect(boton(page, 'Nuevo ritmo')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'test-results/mis-ritmos-larga.png' });
});
