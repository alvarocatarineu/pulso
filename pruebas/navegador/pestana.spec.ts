import { expect, type Page, test } from '@playwright/test';

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const casilla = (page: Page, sonido: string, n: number) => boton(page, `${sonido}, casilla ${n}`);
const velocidad = (page: Page) => page.getByRole('spinbutton', { name: 'Velocidad' });
const ventana = (page: Page) =>
  page.getByRole('alertdialog', { name: 'Pulso ya está abierto en otra pestaña' });

async function abrir(page: Page): Promise<Page> {
  await page.goto('/');
  return page;
}

/** Apunta cada intento de escribir que haga esta página, aunque no cambie nada. */
async function vigilarEscrituras(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const contador = window as unknown as { escrituras: number };
    contador.escrituras = 0;
    for (const metodo of ['setItem', 'removeItem', 'clear'] as const) {
      const original = Storage.prototype[metodo] as (...a: string[]) => void;
      Storage.prototype[metodo] = function (this: Storage, ...datos: string[]) {
        contador.escrituras++;
        original.apply(this, datos);
      };
    }
  });
  return () => page.evaluate(() => (window as unknown as { escrituras: number }).escrituras);
}

test('[PRD 5] la segunda pestaña avisa, no deja editar y no escribe', async ({ page, context }) => {
  await abrir(page);
  await expect(casilla(page, 'Caja', 2)).toBeVisible();
  await expect(ventana(page)).toHaveCount(0);
  await casilla(page, 'Caja', 2).click();
  await velocidad(page).fill('93');
  await velocidad(page).press('Enter');
  await page.waitForTimeout(300);

  const otra = await context.newPage();
  const errores: string[] = [];
  otra.on('pageerror', (error) => errores.push(error.message));
  const escrituras = await vigilarEscrituras(otra);
  await abrir(otra);
  await expect(ventana(otra)).toBeVisible();
  await expect(ventana(otra)).toBeFocused();

  // Detrás se ve el ritmo guardado, pero ni el teclado ni el ratón llegan a él.
  const fondo = otra.locator('[inert]');
  await expect(fondo.locator('[aria-label="Caja, casilla 2"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(fondo.locator('input[type="number"]')).toHaveValue('93');
  const admiteFoco = await fondo.locator('[aria-label="Caja, casilla 4"]').evaluate((el) => {
    (el as HTMLElement).focus();
    return document.activeElement === el;
  });
  expect(admiteFoco).toBe(false);
  await otra.screenshot({ path: 'test-results/otra-pestana.png' });

  const antes = await fondo.innerHTML();
  await otra.keyboard.press('Escape');
  await otra.keyboard.press('Space');
  await otra.keyboard.press('Control+z');
  const caja = await fondo.locator('[aria-label="Caja, casilla 1"]').boundingBox();
  if (!caja) throw new Error('Sin casilla');
  await otra.mouse.click(caja.x + 5, caja.y + 5);
  await otra.keyboard.press('Space');
  await otra.keyboard.press('Control+z');
  await otra.keyboard.press('Tab');
  await expect(boton(otra, 'Reintentar')).toBeFocused();
  await otra.keyboard.press('Tab');
  await expect(boton(otra, 'Reintentar')).toBeFocused();
  await otra.waitForTimeout(300);
  expect(await fondo.innerHTML()).toBe(antes);
  await expect(ventana(otra)).toBeVisible();
  expect(await escrituras()).toBe(0);
  expect(errores).toEqual([]);

  // Tampoco al cerrarse o recargarse, que es cuando se guarda lo pendiente.
  const guardado = await page.evaluate(() => localStorage.getItem('pulso'));
  await otra.reload();
  await expect(ventana(otra)).toBeVisible();
  await otra.close({ runBeforeUnload: true });
  expect(await page.evaluate(() => localStorage.getItem('pulso'))).toBe(guardado);
  await casilla(page, 'Caja', 4).click();
  await expect(casilla(page, 'Caja', 4)).toHaveAttribute('aria-pressed', 'true');
});

test('[PRD 5] «Reintentar» con la primera abierta no entra y lo dice', async ({
  page,
  context,
}) => {
  await abrir(page);
  const otra = await context.newPage();
  const escrituras = await vigilarEscrituras(otra);
  await abrir(otra);
  const aviso = ventana(otra).getByRole('status');
  await expect(aviso).toBeEmpty();

  await boton(otra, 'Reintentar').click();
  await expect(aviso).toHaveText('Pulso sigue abierto en la otra pestaña.');
  await otra.screenshot({ path: 'test-results/otra-pestana-reintentar.png' });

  // Otra vez, ahora con el espacio: es de la ventana, no de la pantalla de detrás.
  await otra.keyboard.press('Space');
  await expect(aviso).toBeEmpty();
  await expect(aviso).toHaveText('Pulso sigue abierto en la otra pestaña.');
  await expect(boton(otra, 'Reintentar')).toBeFocused();
  expect(await escrituras()).toBe(0);
});

test('[PRD 5] al cerrar la primera, «Reintentar» trae sus últimos cambios y deja editar', async ({
  page,
  context,
}) => {
  await abrir(page);
  const otra = await abrir(await context.newPage());
  await expect(ventana(otra)).toBeVisible();

  // Con las dos abiertas: un cambio ya guardado y otros justo antes de cerrar.
  await casilla(page, 'Caja', 2).click();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const control = document.querySelector('input[aria-label^="Velocidad"]') as HTMLInputElement;
    const poner = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    for (let bpm = 130; bpm <= 171; bpm++) {
      poner?.call(control, String(bpm));
      control.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  const cerrada = page.waitForEvent('close');
  await page.close({ runBeforeUnload: true });
  await cerrada;

  await boton(otra, 'Reintentar').click();
  await expect(ventana(otra)).toHaveCount(0);
  await expect(velocidad(otra)).toHaveValue('171');
  await expect(casilla(otra, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');

  // Ya es una pestaña normal: edita, deshace, suena y guarda.
  await casilla(otra, 'Caja', 4).click();
  await otra.keyboard.press('Control+z');
  await expect(casilla(otra, 'Caja', 4)).toHaveAttribute('aria-pressed', 'false');
  await otra.keyboard.press('Control+y');
  await otra.keyboard.press('Space');
  await expect(boton(otra, 'Parar')).toBeVisible();
  await otra.reload();
  await expect(casilla(otra, 'Caja', 4)).toHaveAttribute('aria-pressed', 'true');

  const tercera = await abrir(await context.newPage());
  await expect(ventana(tercera)).toBeVisible();
});

test('[PRD 5] si el turno se libera justo después de «Reintentar», entra sin pulsar otra vez', async ({
  page,
  context,
}) => {
  await abrir(page);
  const otra = await abrir(await context.newPage());
  await boton(otra, 'Reintentar').click();
  await expect(ventana(otra).getByRole('status')).toHaveText(
    'Pulso sigue abierto en la otra pestaña.',
  );
  await page.close();
  await expect(ventana(otra)).toHaveCount(0);
  await casilla(otra, 'Caja', 4).click();
  await expect(casilla(otra, 'Caja', 4)).toHaveAttribute('aria-pressed', 'true');
});

test('[PRD 5] recargar la única pestaña no la deja bloqueada', async ({ page }) => {
  await abrir(page);
  for (let i = 0; i < 8; i++) {
    await page.reload();
    await expect(casilla(page, 'Caja', 1)).toBeVisible();
    await expect(ventana(page)).toHaveCount(0);
  }
});

test('[PRD 5] al volver con Atrás, solo recarga si ha perdido el turno', async ({ page }) => {
  await abrir(page);
  await casilla(page, 'Caja', 2).click();
  const volver = () =>
    page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
  await volver();
  await page.waitForTimeout(300);
  // Si hubiera recargado, no quedaría nada que deshacer.
  await expect(boton(page, 'Deshacer')).toBeEnabled();

  await page.evaluate(() => {
    navigator.locks.query = async () => ({ held: [], pending: [] });
  });
  await volver();
  await expect(boton(page, 'Deshacer')).toBeDisabled();
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');
});

for (const caso of ['falta', 'falla'] as const) {
  test(`[PRD 5] si el reparto de turnos ${caso}, deja componer, avisa y no escribe`, async ({
    page,
  }) => {
    await page.addInitScript((como) => {
      const locks =
        como === 'falta'
          ? undefined
          : { request: () => Promise.reject(new DOMException('no', 'SecurityError')) };
      Object.defineProperty(navigator, 'locks', { value: locks });
    }, caso);
    const escrituras = await vigilarEscrituras(page);
    await abrir(page);
    await expect(page.getByRole('alert').filter({ hasText: 'no deja guardar' })).toBeVisible();
    await casilla(page, 'Caja', 2).click();
    await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');
    expect(await escrituras()).toBe(0);
  });
}
