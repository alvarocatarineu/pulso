import { chromium, expect, type Page, test } from '@playwright/test';

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const casilla = (page: Page, sonido: string, n: number) => boton(page, `${sonido}, casilla ${n}`);
const nombre = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });
const velocidad = (page: Page) => page.getByRole('spinbutton', { name: 'Velocidad' });
const tono = (page: Page) => page.getByRole('slider', { name: 'Tono', exact: true });
const guardado = (page: Page) => page.getByText('Guardado automático');
const aviso = (page: Page) => page.getByRole('alert').filter({ hasText: 'no deja guardar' });

/** Cambia casillas, sonido, velocidad, modo y nombre, y deja abierto otro compás y sonando. */
async function componer(page: Page) {
  await casilla(page, 'Caja', 2).click();
  await casilla(page, 'Bombo', 1).click();
  await boton(page, 'Caja').click();
  await tono(page).fill('77');
  await velocidad(page).fill('93');
  await boton(page, 'Este compás').click();
  await nombre(page).fill('Mi intro');
  await nombre(page).press('Enter');
  await page.getByRole('button', { name: /^Compás 3,/ }).click();
  await boton(page, 'Reproducir').click();
  await expect(boton(page, 'Parar')).toBeVisible();
}

async function comprobar(page: Page) {
  await expect(nombre(page)).toHaveValue('Mi intro');
  // Parado, en el compás 1 y con el bombo.
  await expect(boton(page, 'Reproducir')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Compás 1' })).toBeVisible();
  await expect(boton(page, 'Bombo')).toHaveAttribute('aria-pressed', 'true');
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(casilla(page, 'Bombo', 1)).toHaveAttribute('aria-pressed', 'false');
  await expect(casilla(page, 'Bombo', 5)).toHaveAttribute('aria-pressed', 'true');
  await expect(velocidad(page)).toHaveValue('93');
  await expect(boton(page, 'Este compás')).toHaveAttribute('aria-pressed', 'true');
  await expect(guardado(page)).toBeVisible();
  await boton(page, 'Caja').click();
  await expect(tono(page)).toHaveValue('77');
}

/** Varios cambios en el mismo instante: el último queda pendiente cuando la página se cierra. */
const arrastrarVelocidad = (page: Page, yDespues: 'recargar' | 'nada') =>
  page.evaluate((despues) => {
    const control = document.querySelector('input[aria-label^="Velocidad"]') as HTMLInputElement;
    const poner = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    for (let bpm = 130; bpm <= 171; bpm++) {
      poner?.call(control, String(bpm));
      control.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (despues === 'recargar') location.reload();
  }, yDespues);

test('[PRD 3.4] al recargar, todo sigue igual, parado y en el compás 1', async ({ page }) => {
  await page.goto('/');
  await componer(page);
  await page.reload();
  await comprobar(page);
});

test('[PRD 3.4] cerrar justo después de un cambio no lo pierde', async ({ page, context }) => {
  await page.goto('/');
  await expect(velocidad(page)).toBeVisible();
  const recargada = page.waitForEvent('load');
  await arrastrarVelocidad(page, 'recargar');
  await recargada;
  await expect(velocidad(page)).toHaveValue('171');

  await velocidad(page).fill('100');
  await velocidad(page).press('Enter');
  await arrastrarVelocidad(page, 'nada');
  const cerrada = page.waitForEvent('close');
  await page.close({ runBeforeUnload: true });
  await cerrada;

  const otra = await context.newPage();
  await otra.goto('/');
  await expect(velocidad(otra)).toHaveValue('171');
});

test('[PRD 3.4] recargar con un nombre o una velocidad a medio escribir no los pierde', async ({
  page,
}) => {
  await page.goto('/');
  await velocidad(page).fill('97');
  await page.reload();
  await expect(velocidad(page)).toHaveValue('97');

  await nombre(page).fill('Desde arriba');
  await page.reload();
  await expect(nombre(page)).toHaveValue('Desde arriba');

  await boton(page, 'Mis ritmos').click();
  await boton(page, 'Cambiar el nombre de Desde arriba').click();
  await page.getByRole('textbox', { name: 'Nombre nuevo' }).fill('Desde la lista');
  await page.reload();
  await expect(nombre(page)).toHaveValue('Desde la lista');

  await boton(page, 'Descargar audio').click();
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Al descargar');
  await page.reload();
  await expect(nombre(page)).toHaveValue('Al descargar');

  // Escribir y cerrar en el mismo instante, sin tiempo de dibujar.
  const recargada = page.waitForEvent('load');
  await page.evaluate(() => {
    const campo = document.querySelector('#bpm') as HTMLInputElement;
    const poner = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    poner?.call(campo, '141');
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    location.reload();
  });
  await recargada;
  await expect(velocidad(page)).toHaveValue('141');
});

test('[PRD 8.5] al cerrar el navegador entero y volver, todo sigue igual', async ({
  baseURL,
  channel,
  viewport,
}, info) => {
  const perfil = info.outputPath('perfil');
  const abrir = () =>
    chromium.launchPersistentContext(perfil, { channel, baseURL, viewport, locale: 'es-ES' });

  let navegador = await abrir();
  let page = await navegador.newPage();
  await page.goto('/');
  await componer(page);
  await navegador.close();

  navegador = await abrir();
  page = await navegador.newPage();
  await page.goto('/');
  await comprobar(page);
  await navegador.close();
});

test('[PRD 5] almacén bloqueado: avisa sin cortar nada y deja componer', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('bloqueado', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await expect(aviso(page)).toBeVisible();
  await expect(guardado(page)).toHaveCount(0);

  await casilla(page, 'Caja', 2).click();
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(aviso(page)).toBeVisible();
  await page.screenshot({ path: 'test-results/aviso-no-guarda.png' });

  await nombre(page).fill('Músicas para el vídeo de las vacaciones de verano en Menorca');
  await nombre(page).press('Enter');
  expect((await nombre(page).inputValue()).length).toBe(60);
  for (const control of [
    boton(page, 'Mis ritmos'),
    nombre(page),
    aviso(page),
    boton(page, 'Guardar copia de seguridad'),
    boton(page, 'Descargar audio'),
  ]) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  const sobra = await page.evaluate(() => {
    const d = document.documentElement;
    return [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight];
  });
  expect(sobra).toEqual([0, 0]);
  await page.screenshot({ path: 'test-results/aviso-no-guarda-60.png' });
});

test('[PRD 5] almacén lleno: avisa y, al haber sitio, vuelve a guardar', async ({ page }) => {
  await page.goto('/');
  await expect(guardado(page)).toBeVisible();
  await page.evaluate(() => {
    // Un solo relleno que crece: así no queda libre ni un carácter.
    let relleno = '';
    for (let trozo = 2 ** 22; trozo >= 1; ) {
      try {
        localStorage.setItem('relleno', relleno + 'x'.repeat(trozo));
        relleno += 'x'.repeat(trozo);
      } catch {
        trozo = Math.floor(trozo / 2);
      }
    }
  });
  // Una casilla más ocupa más sitio, y ya no queda.
  await casilla(page, 'Caja', 2).click();
  await expect(aviso(page)).toBeVisible();
  await casilla(page, 'Caja', 4).click();
  await expect(casilla(page, 'Caja', 4)).toHaveAttribute('aria-pressed', 'true');

  await page.evaluate(() => localStorage.removeItem('relleno'));
  await casilla(page, 'Caja', 6).click();
  await expect(guardado(page)).toBeVisible();
  await expect(aviso(page)).toHaveCount(0);
  await page.reload();
  for (const n of [2, 4, 6]) {
    await expect(casilla(page, 'Caja', n)).toHaveAttribute('aria-pressed', 'true');
  }
});
