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

test('editar y eliminar un deseo conserva los demás productos', async ({page}) => {
  await page.goto('/app/deseos');
  const vanesa = page.getByRole('region', {name: 'Vanesa', exact: true});
  const jaime = page.getByRole('region', {name: 'Jaime', exact: true});

  await vanesa.getByLabel('Producto deseado').fill('Cámara');
  await vanesa.getByLabel('Enlace (opcional)').fill('https://tienda.example/camara');
  await vanesa.getByRole('button', {name: 'Añadir'}).click();
  await jaime.getByLabel('Producto deseado').fill('Libro');
  await jaime.getByRole('button', {name: 'Añadir'}).click();

  const camera = vanesa.getByRole('listitem');
  await camera.getByRole('button', {name: 'Editar Cámara'}).click();
  await expect(camera.getByLabel('Nombre del producto')).toHaveValue('Cámara');
  await expect(camera.getByLabel('Enlace (opcional)')).toHaveValue('https://tienda.example/camara');
  await camera.getByLabel('Nombre del producto').fill('Prismáticos');
  await camera.getByRole('button', {name: 'Cancelar'}).click();
  await expect(camera.getByRole('link')).toHaveText('Cámara');

  await camera.getByRole('button', {name: 'Editar Cámara'}).click();
  await camera.getByLabel('Nombre del producto').fill('Prismáticos');
  await camera.getByLabel('Enlace (opcional)').clear();
  await camera.getByRole('button', {name: 'Guardar'}).click();
  await page.reload();
  await expect(camera).toHaveText('Prismáticos');
  await expect(camera.getByRole('link')).toHaveCount(0);

  page.once('dialog', dialog => dialog.dismiss());
  await camera.getByRole('button', {name: 'Eliminar Prismáticos'}).click();
  await expect(camera).toHaveText('Prismáticos');

  page.once('dialog', dialog => dialog.accept());
  await camera.getByRole('button', {name: 'Eliminar Prismáticos'}).click();
  await expect(vanesa.getByText('Aún no hay deseos.')).toBeVisible();
  await page.reload();
  await expect(vanesa.getByRole('listitem')).toHaveCount(0);
  await expect(jaime.getByRole('listitem')).toHaveText('Libro');
});
