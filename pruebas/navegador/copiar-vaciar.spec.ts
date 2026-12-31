import { expect, type Page, test } from '@playwright/test';

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const casilla = (page: Page, sonido: string, n: number) => boton(page, `${sonido}, casilla ${n}`);
const compas = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^Compás ${n},`) });
const copiar = (page: Page) => page.getByRole('dialog', { name: 'Copiar compás' });
const vaciar = (page: Page) => page.getByRole('dialog', { name: 'Vaciar' });
const destino = (page: Page, n: number) =>
  copiar(page).getByRole('button', { name: new RegExp(`^${n}`) });

async function esperarMapa(page: Page, conGolpes: number[]) {
  for (let n = 1; n <= 8; n++) {
    const estado = conGolpes.includes(n) ? 'con golpes' : 'vacío';
    await expect(compas(page, n)).toHaveAccessibleName(new RegExp(`^Compás ${n},.* ${estado}$`));
  }
}

async function vaciarCompas(page: Page, n: number) {
  await compas(page, n).click();
  await boton(page, 'Vaciar').click();
  await boton(page, `Solo el compás ${n}`).click();
}

/** Deja golpes en los compases 1, 3 y 4, con el 1 abierto. */
async function prepararHuecos(page: Page) {
  for (const n of [2, 5, 6, 7, 8]) await vaciarCompas(page, n);
  await compas(page, 1).click();
}

const elegidos = async (page: Page) => {
  const lista: number[] = [];
  for (let n = 1; n <= 8; n++) {
    if ((await destino(page, n).getAttribute('aria-pressed')) === 'true') lista.push(n);
  }
  return lista;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('[PRD 3.1] vienen elegidos los vacíos y se avisa de lo que se sustituye', async ({ page }) => {
  await prepararHuecos(page);
  await boton(page, 'Copiar en…').click();

  await expect(copiar(page).getByRole('heading')).toHaveText('Copiar el compás 1 en');
  expect(await elegidos(page)).toEqual([2, 5, 6, 7, 8]);
  await expect(destino(page, 1)).toBeDisabled();
  await expect(copiar(page)).toContainText('Los vacíos ya están elegidos.');

  await destino(page, 4).click();
  await destino(page, 3).click();
  await expect(copiar(page)).toContainText('Se sustituirá lo que hay en: 3, 4.');

  for (const n of [2, 3, 4, 5, 6, 7, 8]) await destino(page, n).click();
  await expect(copiar(page)).toContainText('Elige al menos un compás.');
  await expect(copiar(page).getByRole('button', { name: 'Copiar', exact: true })).toBeDisabled();
});

test('[PRD 3.1] copiar en siete compases se deshace de una vez y abre el primero', async ({
  page,
}) => {
  await boton(page, 'Vaciar').click();
  await vaciar(page).getByRole('button', { name: 'Todo el ritmo' }).click();
  await compas(page, 5).click();
  await casilla(page, 'Caja', 1).click();

  await boton(page, 'Copiar en…').click();
  expect(await elegidos(page)).toEqual([1, 2, 3, 4, 6, 7, 8]);
  await copiar(page).getByRole('button', { name: 'Copiar', exact: true }).click();
  await expect(copiar(page)).toBeHidden();
  await esperarMapa(page, [1, 2, 3, 4, 5, 6, 7, 8]);

  await compas(page, 8).click();
  await boton(page, 'Deshacer').click();
  await esperarMapa(page, [5]);
  await expect(compas(page, 1)).toHaveAttribute('aria-current', 'true');
});

test('[PRD 3.1] copiar sustituye lo que había en el destino', async ({ page }) => {
  await casilla(page, 'Caja', 2).click();
  await boton(page, 'Copiar en…').click();
  expect(await elegidos(page)).toEqual([]);
  await destino(page, 3).click();
  await expect(copiar(page)).toContainText('Se sustituirá lo que hay en: 3.');
  await copiar(page).getByRole('button', { name: 'Copiar', exact: true }).click();

  await compas(page, 3).click();
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');
  await compas(page, 2).click();
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'false');
});

test('[PRD 3.1] vaciar un compás o todo el ritmo conserva los sonidos y se deshace', async ({
  page,
}) => {
  const tono = page.getByRole('slider', { name: 'Tono', exact: true });
  await tono.fill('70');

  await compas(page, 2).click();
  await boton(page, 'Vaciar').click();
  await expect(vaciar(page)).toContainText(
    'Los sonidos no cambian. Puedes volver atrás con Deshacer.',
  );
  await boton(page, 'Solo el compás 2').click();
  await esperarMapa(page, [1, 3, 4, 5, 6, 7, 8]);
  await expect(tono).toHaveValue('70');

  await boton(page, 'Vaciar').click();
  await vaciar(page).getByRole('button', { name: 'Todo el ritmo' }).click();
  await esperarMapa(page, []);
  await expect(tono).toHaveValue('70');

  await boton(page, 'Deshacer').click();
  await esperarMapa(page, [1, 3, 4, 5, 6, 7, 8]);
  await boton(page, 'Deshacer').click();
  await esperarMapa(page, [1, 2, 3, 4, 5, 6, 7, 8]);
  await expect(tono).toHaveValue('70');
});

test('[PRD 4.4] la ventana recibe el foco, no lo deja salir y Esc lo devuelve', async ({
  page,
}) => {
  for (const [abre, ventana] of [
    ['Copiar en…', copiar(page)],
    ['Vaciar', vaciar(page)],
  ] as const) {
    await boton(page, abre).focus();
    await page.keyboard.press('Enter');
    await expect(ventana).toBeFocused();
    for (const tecla of ['Shift+Tab', ...Array<string>(12).fill('Tab')]) {
      await page.keyboard.press(tecla);
      await expect(ventana.locator(':focus')).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
    await expect(ventana).toBeHidden();
    await expect(boton(page, abre)).toBeFocused();
  }
});

test('[PRD 4.4] con la ventana abierta, espacio y Ctrl+Z no actúan debajo', async ({ page }) => {
  await casilla(page, 'Caja', 1).click();
  await boton(page, 'Vaciar').click();
  await page.keyboard.press(' ');
  await page.keyboard.press('Control+z');
  await expect(boton(page, 'Reproducir')).toBeVisible();
  await expect(casilla(page, 'Caja', 1)).toHaveAttribute('aria-pressed', 'true');
  await expect(vaciar(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await expect(casilla(page, 'Caja', 1)).toHaveAttribute('aria-pressed', 'false');
});

test('[PRD 4.4] se cierra al pulsar fuera o su propio botón', async ({ page }) => {
  await boton(page, 'Copiar en…').click();
  await boton(page, 'Vaciar').click();
  await expect(copiar(page)).toBeHidden();
  await expect(vaciar(page)).toBeVisible();
  await boton(page, 'Vaciar').click();
  await expect(vaciar(page)).toBeHidden();
  await boton(page, 'Copiar en…').click();
  await compas(page, 3).click();
  await expect(copiar(page)).toBeHidden();
  await expect(compas(page, 3)).toBeFocused();
});

test('[PRD 4.2] las dos ventanas caben enteras', async ({ page }, info) => {
  await prepararHuecos(page);
  await boton(page, 'Copiar en…').click();
  await destino(page, 3).click();
  await destino(page, 4).click();
  await expect(copiar(page)).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `test-results/copiar-${info.project.name}.png` });
  await page.keyboard.press('Escape');

  await boton(page, 'Vaciar').click();
  await expect(vaciar(page)).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `test-results/vaciar-${info.project.name}.png` });
});
