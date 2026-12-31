import { expect, type Page, test } from '@playwright/test';

// Las filas del apartado 5 que ya se comprueban en otro archivo están en `pruebas/LEEME.md`.

const boton = (page: Page, nombre: string) =>
  page.getByRole('button', { name: nombre, exact: true });
const casilla = (page: Page, sonido: string, n: number) => boton(page, `${sonido}, casilla ${n}`);
const nombre = (page: Page) => page.getByRole('textbox', { name: 'Nombre del ritmo' });
const error = (page: Page, titulo: string) => page.getByRole('alert').filter({ hasText: titulo });
const noSuena = (page: Page) => error(page, 'No se puede reproducir el sonido');
const apartado = (page: Page) => error(page, 'Hay ritmos que no se han podido abrir');

/** La pantalla sigue cabiendo entera y los controles de la cabecera y de abajo se ven. */
async function cabeTodo(page: Page) {
  for (const control of await page.locator('[data-pantalla] :is(button, input)').all()) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  const sobra = await page.evaluate(() => {
    const d = document.documentElement;
    return [d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight];
  });
  expect(sobra).toEqual([0, 0]);
}

/** El navegador se niega a abrir el audio mientras `window.sinAudio` sea verdad. */
const estropearAudio = (page: Page) =>
  page.addInitScript(() => {
    const ventana = window as unknown as { sinAudio: boolean; contextos: AudioContext[] };
    const Real = window.AudioContext;
    ventana.sinAudio = true;
    ventana.contextos = [];
    window.AudioContext = class extends Real {
      constructor(opciones?: AudioContextOptions) {
        if (ventana.sinAudio) throw new DOMException('sin salida', 'NotSupportedError');
        super(opciones);
        ventana.contextos.push(this);
      }
    };
  });
const arreglarAudio = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { sinAudio: boolean }).sinAudio = false;
  });

test('[PRD 5] no se puede reproducir: avisa, conserva el ritmo y deja reintentar', async ({
  page,
}) => {
  await page.clock.install();
  await estropearAudio(page);
  await page.goto('/');
  await casilla(page, 'Caja', 2).click();
  // El golpe al marcar ya falla.
  await expect(noSuena(page)).toBeVisible();
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');

  // Cada intento fallido vuelve a sacar el aviso, aunque se haya cerrado.
  for (const intento of ['Reproducir', 'Escuchar', 'Reproducir']) {
    await boton(page, 'Cerrar aviso').click();
    await expect(noSuena(page)).toHaveCount(0);
    await boton(page, intento).click();
    await expect(noSuena(page)).toContainText('Tu ritmo sigue igual. Vuelve a intentarlo');
    await expect(boton(page, 'Reproducir')).toBeVisible();
  }
  // Los de error no desaparecen solos.
  await page.clock.fastForward(20_000);
  await expect(noSuena(page)).toBeVisible();
  await cabeTodo(page);
  await page.screenshot({ path: 'test-results/aviso-no-suena.png' });

  await arreglarAudio(page);
  await boton(page, 'Reproducir').click();
  await expect(boton(page, 'Parar')).toBeVisible();
  await expect(noSuena(page)).toHaveCount(0);

  // Si el audio se corta mientras suena, también avisa; «Escuchar» con éxito lo quita.
  await page.evaluate(() =>
    (window as unknown as { contextos: AudioContext[] }).contextos.at(-1)?.suspend(),
  );
  await expect(noSuena(page)).toBeVisible();
  await expect(boton(page, 'Reproducir')).toBeVisible();
  await expect(casilla(page, 'Caja', 2)).toHaveAttribute('aria-pressed', 'true');
  await boton(page, 'Escuchar').click();
  await expect(noSuena(page)).toHaveCount(0);
});

test('[PRD 5] ritmos guardados que no se entienden: avisa y no borra nada', async ({ page }) => {
  const estropeado = '{"version":1,"ritmos":[{"nombre":"A medias"';
  await page.clock.install();
  await page.addInitScript((texto) => {
    if (!localStorage.getItem('pulso')) localStorage.setItem('pulso', texto);
  }, estropeado);
  await page.goto('/');
  await expect(apartado(page)).toContainText('No se ha borrado nada.');
  await page.clock.fastForward(20_000);
  await expect(apartado(page)).toBeVisible();
  await cabeTodo(page);
  await page.screenshot({ path: 'test-results/aviso-apartado.png' });
  const apartados = await page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([clave]) => clave.startsWith('pulso-apartado-'))
      .map(([, valor]) => valor),
  );
  expect(apartados).toEqual([estropeado]);

  await boton(page, 'Cerrar aviso').click();
  await expect(apartado(page)).toHaveCount(0);
});

for (const caso of ['informativo', 'de error'] as const) {
  test(`[PRD 5] el navegador no deja guardar y a la vez hay un aviso ${caso}: nada se tapa`, async ({
    page,
  }) => {
    await estropearAudio(page);
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('lleno', 'QuotaExceededError');
      };
    });
    await page.goto('/');
    await nombre(page).fill('Músicas para el vídeo de las vacaciones de verano en Menorca');
    await nombre(page).press('Enter');
    if (caso === 'informativo') {
      await boton(page, 'Guardar copia de seguridad').click();
      await expect(page.getByRole('status')).toContainText('Copia de seguridad guardada');
    } else {
      await boton(page, 'Reproducir').click();
      await expect(noSuena(page)).toBeVisible();
    }
    await expect(error(page, 'no deja guardar')).toBeVisible();
    await cabeTodo(page);
    // Acortado, pero se reconoce.
    expect((await nombre(page).boundingBox())?.width).toBeGreaterThanOrEqual(120);
    await page.screenshot({ path: `test-results/dos-avisos-${caso.replace(' ', '-')}.png` });
  });
}
