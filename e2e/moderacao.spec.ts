import { expect, test } from '@playwright/test';
import { createCommunity, signIn, signUp } from './pessoas';

test('denúncia vira decisão, e a decisão pode ser desfeita', async ({ page, browser }) => {
  test.slow(); // dois navegadores e a jornada mais longa: precisa de um limite maior

  // Responsável pela comunidade publica algo.
  await signUp(page, 'Dora Responsável');
  const slug = await createCommunity(page);
  await page.goto(`/publicar?em=${slug}`);
  await page.getByLabel('Título').fill('Publicação que vai ser denunciada');
  await page.getByLabel('Texto', { exact: true }).fill('Compre agora!');
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Publicação que vai ser denunciada',
  );
  const address = page.url();

  // Outra pessoa, em outro navegador, denuncia.
  const other = await (await browser.newContext()).newPage();
  await signIn(other, 'helena', new URL(address).pathname);
  await other.getByRole('button', { name: 'Mais ações' }).first().click();
  await other.getByRole('menuitem', { name: 'Denunciar' }).click();
  await other.getByLabel('Propaganda ou spam').check();
  await other.getByRole('button', { name: 'Enviar denúncia' }).click();
  await expect(other.getByText('Denúncia enviada')).toBeVisible();

  // A moderação remove: some para todo mundo.
  await page.goto(`/c/${slug}/moderacao`);
  await page.getByRole('button', { name: 'Remover' }).click();
  await expect(page.getByText('Nenhuma denúncia para avaliar.')).toBeVisible();
  await other.goto(address);
  await expect(other.getByText('Esta publicação não está mais aqui')).toBeVisible();

  // E restaura.
  await page.getByRole('button', { name: 'Restaurar' }).click();
  await expect(page.getByText('Conteúdo restaurado.')).toBeVisible();
  await other.reload();
  await expect(other.getByRole('heading', { level: 1 })).toHaveText(
    'Publicação que vai ser denunciada',
  );
});

test('quem não modera não vê a página de moderação', async ({ page }) => {
  await signIn(page, 'helena', '/c/teclados/moderacao');
  await expect(page.getByText('Só a moderação vê esta página')).toBeVisible();
});
