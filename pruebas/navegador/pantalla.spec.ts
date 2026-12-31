import { expect, type Page, test } from '@playwright/test';

const casilla = (page: Page, sonido: string, n: number) =>
  page.getByRole('button', { name: `${sonido}, casilla ${n}`, exact: true });
const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const compas = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^Compás ${n},`) });
const velocidad = (page: Page) => page.getByRole('spinbutton', { name: 'Velocidad' });
const deslizador = (page: Page, nombre: string) =>
  page.getByRole('slider', { name: nombre, exact: true });
const nombre = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });

const sobrante = (page: Page) =>
  page.evaluate(() => {
    const d = document.documentElement;
    return { ancho: d.scrollWidth - d.clientWidth, alto: d.scrollHeight - d.clientHeight };
  });

async function ritmoVacio(page: Page) {
  // Sin «Mis ritmos» todavía, se vacían a mano las casillas del compás 1 del ejemplo.
  for (const [sonido, casillas] of [
    ['Bombo', [1, 5, 9, 13]],
    ['Platillo', [3, 7, 11, 15]],
    ['Palmada', [5, 13]],
  ] as const) {
    for (const n of casillas) await casilla(page, sonido, n).click();
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('[PRD 4.2] a 1366 × 628 cabe entera y con letra de 14 px o más', async ({ page }) => {
  await expect(boton(page, 'Restablecer')).toBeInViewport({ ratio: 1 });
  expect(await sobrante(page)).toEqual({ ancho: 0, alto: 0 });

  const pequenas = await page.evaluate(() =>
    [...document.querySelectorAll('#raiz *')]
      .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
      .filter((e) => Number.parseFloat(getComputedStyle(e).fontSize) < 14)
      .map((e) => e.textContent),
  );
  expect(pequenas).toEqual([]);
  await page.screenshot({ path: 'test-results/pantalla-ejemplo.png' });
});

test('[PRD 4.2] en una ventana menor aparece desplazamiento sin perder nada', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 500 });
  const { ancho, alto } = await sobrante(page);
  expect(ancho).toBeGreaterThan(0);
  expect(alto).toBeGreaterThan(0);
  for (const control of [boton(page, 'Descargar audio'), deslizador(page, 'Volumen')]) {
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeInViewport({ ratio: 1 });
  }
});

test('[PRD 4.2] con más altura crecen las casillas hasta un máximo', async ({ page }) => {
  const alto = async () => (await casilla(page, 'Bombo', 1).boundingBox())?.height ?? 0;
  const base = await alto();
  await page.setViewportSize({ width: 1366, height: 800 });
  expect(await alto()).toBeGreaterThan(base);
  await page.setViewportSize({ width: 1366, height: 1400 });
  expect(await alto()).toBeLessThanOrEqual(101);
});

test('[PRD 3.1] marcar, desmarcar y la frase del compás vacío', async ({ page }) => {
  const c = casilla(page, 'Caja', 2);
  const frase = page.getByText('Pulsa una casilla para añadir un golpe');
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await c.click();
  await expect(c).toHaveAttribute('aria-pressed', 'true');
  await c.click();
  await expect(c).toHaveAttribute('aria-pressed', 'false');

  await expect(frase).toBeHidden();
  await ritmoVacio(page);
  await expect(frase).toBeVisible();
  await expect(compas(page, 1)).toHaveAccessibleName('Compás 1, abierto, vacío');
  await page.screenshot({ path: 'test-results/pantalla-vacia.png' });
});

test('[PRD 4.2] elegir sonido; marcar en otra fila no lo cambia', async ({ page }) => {
  await expect(boton(page, 'Bombo')).toHaveAttribute('aria-pressed', 'true');
  await boton(page, 'Platillo').click();
  await expect(page.getByRole('heading', { name: 'Sonido: Platillo' })).toBeVisible();
  await casilla(page, 'Caja', 1).click();
  await expect(boton(page, 'Platillo')).toHaveAttribute('aria-pressed', 'true');
});

test('[PRD 3.1] cambiar de compás y mapa', async ({ page }) => {
  await compas(page, 3).click();
  await expect(page.getByRole('heading', { name: 'Compás 3' })).toBeVisible();
  await expect(compas(page, 3)).toHaveAttribute('aria-current', 'true');
  await expect(compas(page, 3)).toContainText('Abierto');
  await expect(compas(page, 1)).toHaveAttribute('aria-current', 'false');
  await casilla(page, 'Caja', 1).click();
  await compas(page, 1).click();
  await expect(casilla(page, 'Caja', 1)).toHaveAttribute('aria-pressed', 'false');
});

test('[PRD 3.1] deshacer y rehacer con botón y teclado abren el compás afectado', async ({
  page,
}) => {
  const c = casilla(page, 'Caja', 1);
  await expect(boton(page, 'Deshacer')).toBeDisabled();
  await expect(boton(page, 'Rehacer')).toBeDisabled();
  await compas(page, 2).click();
  await c.click();
  await compas(page, 5).click();

  await boton(page, 'Deshacer').click();
  await expect(page.getByRole('heading', { name: 'Compás 2' })).toBeVisible();
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await boton(page, 'Rehacer').click();
  await expect(c).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press('Control+z');
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Control+y');
  await expect(c).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Meta+z');
  await expect(c).toHaveAttribute('aria-pressed', 'false');
});

test('[PRD 3.2] controles de sonido: un tirón es un solo paso y Restablecer', async ({ page }) => {
  const tono = deslizador(page, 'Tono');
  await expect(tono).toHaveValue('20');
  const caja = await tono.boundingBox();
  if (!caja) throw new Error('Sin deslizador');
  const y = caja.y + caja.height / 2;
  await page.mouse.move(caja.x + 10, y);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width * 0.8, y, { steps: 8 });
  await page.mouse.up();
  await expect(tono).not.toHaveValue('20');
  await boton(page, 'Deshacer').click();
  await expect(tono).toHaveValue('20');
  await expect(boton(page, 'Deshacer')).toBeDisabled();

  await tono.press('ArrowRight');
  await boton(page, 'Restablecer').click();
  await expect(tono).toHaveValue('20');
});

test('[PRD 3.3] velocidad: número, límites, texto y deslizador', async ({ page }) => {
  const v = velocidad(page);
  const escribir = async (texto: string) => {
    await v.fill(texto);
    await v.press('Enter');
  };
  await escribir('90');
  await expect(v).toHaveValue('90');
  await escribir('500');
  await expect(v).toHaveValue('180');
  await escribir('3');
  await expect(v).toHaveValue('60');
  await escribir('');
  await expect(v).toHaveValue('60');
  await v.press('Control+a');
  await v.press('e');
  await v.press('Tab');
  await expect(v).toHaveValue('60');
  await v.fill('100');
  await boton(page, 'Este compás').focus();
  await expect(v).toHaveValue('100');

  await deslizador(page, 'Velocidad, con deslizador').press('ArrowRight');
  await expect(v).toHaveValue('101');
  await page.keyboard.press('Control+z');
  await expect(v).toHaveValue('100');
});

test('[PRD 3.3] los dos modos de repetir', async ({ page }) => {
  await expect(boton(page, 'Todo el ritmo')).toHaveAttribute('aria-pressed', 'true');
  await boton(page, 'Este compás').click();
  await expect(boton(page, 'Este compás')).toHaveAttribute('aria-pressed', 'true');
  await expect(boton(page, 'Todo el ritmo')).toHaveAttribute('aria-pressed', 'false');
});

test('[PRD 3.4] nombre: fija con Intro o al salir; Esc y en blanco conservan', async ({ page }) => {
  const campo = nombre(page);
  await campo.fill('Verano');
  await campo.press('Enter');
  await expect(campo).toHaveValue('Verano');
  await expect(campo).not.toBeFocused();
  await campo.fill('Otro');
  await campo.press('Escape');
  await expect(campo).toHaveValue('Verano');
  await campo.fill('   ');
  await campo.press('Tab');
  await expect(campo).toHaveValue('Verano');
  await campo.fill('Invierno');
  await boton(page, 'Mis ritmos').focus();
  await expect(campo).toHaveValue('Invierno');
});

test('[PRD 4.4] la cuadrícula es una parada de tabulador; flechas e Intro', async ({ page }) => {
  await expect(page.locator('[data-casilla][tabindex="0"]')).toHaveCount(1);
  await casilla(page, 'Bombo', 1).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(casilla(page, 'Bombo', 1)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const c = casilla(page, 'Caja', 2);
  await expect(c).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(c).toHaveAttribute('aria-pressed', 'true');
  await expect(c).toHaveAttribute('tabindex', '0');
  await expect(page.locator('[data-casilla][tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(boton(page, 'Platillo')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(c).toBeFocused();
});

test('[PRD 4.4] el espacio reproduce y para sin activar el botón enfocado', async ({ page }) => {
  const c = casilla(page, 'Caja', 1);
  await c.focus();
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Space');
  await expect(boton(page, 'Reproducir')).toBeVisible();

  await boton(page, 'Reproducir').focus();
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(boton(page, 'Reproducir')).toBeVisible();

  await deslizador(page, 'Tono').focus();
  await page.keyboard.press('Space');
  await expect(boton(page, 'Parar')).toBeVisible();
});

test('[PRD 4.4] dentro del nombre o la velocidad, las teclas son del campo', async ({ page }) => {
  await casilla(page, 'Caja', 1).click();
  await nombre(page).fill('Mi');
  await page.keyboard.press('Space');
  await page.keyboard.type('ritmo');
  await expect(nombre(page)).toHaveValue('Mi ritmo');
  await page.keyboard.press('Control+z');
  await expect(casilla(page, 'Caja', 1)).toHaveAttribute('aria-pressed', 'true');
  await velocidad(page).focus();
  await page.keyboard.press('Space');
  await expect(boton(page, 'Reproducir')).toBeVisible();
});
