import { expect, test } from '@playwright/test';

test('[PLAN 0.2] Pulso se abre sin errores y en español', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  page.on('console', (mensaje) => {
    if (mensaje.type() === 'error') errores.push(mensaje.text());
  });

  await page.goto('/');

  await expect(page).toHaveTitle('Pulso');
  await expect(page.getByRole('heading', { name: 'Pulso' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  expect(errores).toEqual([]);
});
