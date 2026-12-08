import {test, expect} from '@playwright/test';

test('cada miembro conserva sus deseos y los enlaces se abren en otra pestaña', async ({page, context}) => {
  await page.goto('/app/compra');
  await page.getByRole('navigation').getByRole('link', {name: 'Lista de deseos'}).click();
  const vanesa = page.getByRole('region', {name: 'Vanesa', exact: true});
  const jaime = page.getByRole('region', {name: 'Jaime', exact: true});
  const a = await vanesa.boundingBox();
  const b = await jaime.boundingBox();
  expect(a.y).toBe(b.y);
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width);

  await vanesa.getByLabel('Producto deseado').fill('Cámara');
  await jaime.getByLabel('Producto deseado').fill('Libro');
  await jaime.getByRole('button', {name: 'Añadir'}).click();
  const url = 'https://tienda.example/camara';
  await vanesa.getByLabel('Enlace (opcional)').fill(url);
  await vanesa.getByRole('button', {name: 'Añadir'}).click();
  await page.reload();
  await expect(jaime.getByRole('listitem')).toHaveText('Libro');
  await expect(jaime.getByRole('link')).toHaveCount(0);
  await expect(vanesa.getByRole('listitem')).toHaveText('Cámara');
  await context.route(url, route => route.fulfill({body: 'Cámara'}));
  const popup = page.waitForEvent('popup');
  await vanesa.getByRole('link', {name: 'Cámara'}).click();
  await expect(await popup).toHaveURL(url);
  await expect(page).toHaveURL(/\/app\/deseos$/);
});
