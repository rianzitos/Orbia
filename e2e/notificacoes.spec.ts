import { type Page, expect, test } from '@playwright/test';
import { createCommunity, signUp } from './pessoas';

const bell = (page: Page) => page.getByRole('link', { name: /^Notificações/ });
const group = (page: Page, name: string) => page.getByRole('region', { name });

async function comment(page: Page, text: string): Promise<void> {
  await page.getByLabel('Escreva um comentário').fill(text);
  await page.getByRole('button', { name: 'Comentar', exact: true }).click();
  await expect(page.getByText(text)).toBeVisible();
}

test('avisa de comentário, resposta e voto, e leva até o comentário', async ({ page, browser }) => {
  // Rui publica.
  await signUp(page, 'Rui Teste');
  const slug = await createCommunity(page);
  await page.goto(`/publicar?em=${slug}`);
  await page.getByLabel('Título').fill('Vale a pena?');
  await page.getByLabel('Texto').fill('Me digam.');
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { name: 'Vale a pena?' })).toBeVisible();
  const address = page.url();
  await expect(bell(page)).toHaveAccessibleName('Notificações');

  // Bia comenta e vota a favor.
  const other = await browser.newContext();
  const bia = await other.newPage();
  await signUp(bia, 'Bia Teste');
  await bia.goto(address);
  await comment(bia, 'Vale, e muito.');
  await bia.getByRole('button', { name: /Votar a favor/ }).click();
  await expect(bia.getByRole('button', { name: /Votar a favor/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // Rui vê as duas. O voto não diz de quem foi.
  await page.reload();
  await expect(bell(page)).toHaveAccessibleName('Notificações, 2 novas');
  await bell(page).click();
  await expect(group(page, 'Novas').getByRole('listitem')).toHaveCount(2);
  const votes = group(page, 'Novas').getByRole('link', { name: '1 voto a favor' });
  await expect(votes).toBeVisible();
  await expect(votes).not.toContainText('Bia');
  await expect(bell(page)).toHaveAccessibleName('Notificações');

  // O aviso leva até o comentário, e Rui responde.
  await page.getByRole('link', { name: 'Bia Teste comentou em' }).click();
  const target = page.getByRole('article').filter({ hasText: 'Vale, e muito.' }).last();
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  await target.getByRole('button', { name: 'Responder' }).click();
  await page.getByLabel('Responder a Bia Teste').fill('Então vou tentar.');
  await target.getByRole('button', { name: 'Responder' }).last().click();
  await expect(page.getByText('Então vou tentar.')).toBeVisible();

  // Ao voltar, só a que foi aberta saiu das novas.
  await bell(page).click();
  await expect(group(page, 'Novas').getByRole('listitem')).toHaveCount(1);
  await expect(group(page, 'Já vistas').getByRole('listitem')).toHaveCount(1);

  // Bia fica sabendo ao voltar para a aba, sem recarregar a página.
  await bia.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(bell(bia)).toHaveAccessibleName('Notificações, 1 nova');
  await bell(bia).click();
  await expect(bia.getByRole('link', { name: 'Rui Teste respondeu você em' })).toBeVisible();
  await other.close();
});

test('pede para entrar e mostra o que esperar quando está vazia', async ({ page }) => {
  await page.goto('/notificacoes');
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fnotificacoes/);
  await signUp(page, 'Novo Teste');
  await page.goto('/notificacoes');
  await expect(page.getByRole('heading', { name: 'Nada por aqui ainda' })).toBeVisible();
});
