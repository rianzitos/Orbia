import { type Page, expect, test } from '@playwright/test';
import { createCommunity, signUp } from './pessoas';

async function startTierList(page: Page, title: string, items: string[]): Promise<void> {
  await signUp(page, 'Rui Teste');
  const slug = await createCommunity(page);
  await page.goto(`/publicar?em=${slug}`);
  await page.getByRole('button', { name: 'Tier list' }).click();
  await page.getByLabel('Título').fill(title);
  await page.getByLabel('Itens', { exact: true }).fill(items.join('\n'));
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
}

async function moveByMenu(page: Page, item: string, tier: string): Promise<void> {
  await page.getByRole('button', { name: item, exact: true }).click();
  await page.getByRole('menuitem', { name: `Mover para ${tier}`, exact: true }).click();
}

test('monta pelo menu de cada item, publica e edita', async ({ page }) => {
  await startTierList(page, 'Pães do teste', ['Francês', 'Broa', 'Sonho']);
  await moveByMenu(page, 'Broa', 'A');
  await moveByMenu(page, 'Francês', 'S');

  await expect(page.getByRole('list', { name: 'Categoria S' }).getByText('Francês')).toBeVisible();
  // O foco acompanha o item: quem usa teclado não perde o lugar.
  await expect(page.getByRole('button', { name: 'Francês', exact: true })).toBeFocused();

  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { name: 'Pães do teste' })).toBeVisible();
  await page.getByRole('button', { name: 'Faixas' }).click();
  await expect(page.locator('dd').first()).toHaveText('Francês');

  await page.getByRole('button', { name: 'Mais ações' }).first().click();
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  await moveByMenu(page, 'Sonho', 'S');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await page.getByRole('button', { name: 'Faixas' }).click();
  await expect(page.locator('dd').first()).toContainText('Sonho');
});

test('arrasta um item até uma categoria', async ({ page, isMobile }) => {
  test.skip(isMobile, 'O gesto com o dedo começa com um toque longo; o menu cobre o celular.');
  await page.setViewportSize({ width: 1280, height: 1000 }); // cabe tudo sem rolar
  await startTierList(page, 'Arrastando', ['Pudim']);

  const item = page.getByRole('button', { name: 'Pudim', exact: true });
  const target = page.getByRole('list', { name: 'Categoria B' });
  const from = (await item.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();

  await expect(target.getByText('Pudim')).toBeVisible();
});

test('avisa antes de perder o rascunho', async ({ page }) => {
  await startTierList(page, 'Quase perdi', ['Média']);
  await page.getByRole('link', { name: 'ORBIA, página inicial' }).click();
  const warning = page.getByRole('alertdialog');
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Média', exact: true })).toBeVisible();
});
