import { expect, test } from '@playwright/test';
import { createCommunity, signUp } from './pessoas';

// O critério de pronto da especificação: uma pessoa cria a conta, entra numa comunidade,
// publica texto, imagem e tier list, comenta e vota.
test('da conta nova à primeira conversa', async ({ page }) => {
  await signUp(page, 'Nina Teste');
  const slug = await createCommunity(page);
  await expect(page.getByRole('heading', { name: 'Comunidade de teste', level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Publicar', exact: true }).first().click();
  await expect(page.getByLabel('Comunidade', { exact: true })).toHaveValue(/.+/);
  await page.getByLabel('Título').fill('Minha primeira volta');
  await page.getByLabel('Texto', { exact: true }).fill('Isto é **importante**.');
  await page.getByRole('button', { name: 'Ver como fica' }).click();
  await expect(page.locator('strong', { hasText: 'importante' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();

  await expect(page.getByRole('heading', { name: 'Minha primeira volta' })).toBeVisible();

  const votes = page.getByRole('group', { name: 'Votos' });
  await votes.getByRole('button', { name: 'Votar a favor' }).click();
  await expect(votes.getByRole('button', { name: 'Votar a favor' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByLabel('Escreva um comentário').fill('Começando a conversa.');
  await page.getByRole('button', { name: 'Comentar' }).click();
  await expect(page.getByRole('heading', { name: '1 comentário' })).toBeVisible();

  await page.getByRole('button', { name: 'Responder' }).click();
  await page.getByLabel('Responder a Nina Teste').fill('E respondendo a mim mesma.');
  await page.getByRole('button', { name: 'Responder' }).last().click();
  await expect(page.getByText('E respondendo a mim mesma.')).toBeVisible();

  // O voto sobreviveu a uma recarga? Então foi mesmo para o banco.
  await page.reload();
  await expect(votes.getByRole('button', { name: 'Votar a favor' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.goto(`/c/${slug}`);
  await expect(page.getByRole('link', { name: 'Minha primeira volta' })).toBeVisible();
});

test('publica uma imagem', async ({ page }) => {
  await signUp(page, 'Ana Teste');
  const slug = await createCommunity(page);
  await page.goto(`/publicar?em=${slug}`);
  await page.getByRole('button', { name: 'Imagem' }).click();
  await page.getByLabel('Título').fill('Foto do balcão');
  await page
    .locator('input[type=file]')
    .setInputFiles('supabase/seed-images/10000000-0000-4000-8000-000000000003/layout-65.webp');
  await expect(page.getByAltText('Imagem escolhida')).toBeVisible();
  await page.getByLabel('Descrição da imagem').fill('Um teclado sobre o balcão');
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();

  const image = page.getByRole('img', { name: 'Um teclado sobre o balcão' });
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Mais ações' }).first().click();
  await page.getByRole('menuitem', { name: 'Excluir' }).click();
  await page.getByRole('button', { name: 'Excluir publicação' }).click();
  await expect(page).toHaveURL(`/c/${slug}`);
});

test('visitante lê tudo e é levado a entrar quando tenta participar', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Votar a favor' }).first().click();
  await expect(page).toHaveURL(/\/entrar\?voltar=/);

  await page.goto('/publicar?em=padaria');
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fpublicar%3Fem%3Dpadaria/);
});
