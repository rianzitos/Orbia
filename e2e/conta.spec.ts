import { expect, test } from '@playwright/test';
import { signUp, unique } from './pessoas';

test('edita o perfil e troca a foto', async ({ page }) => {
  await signUp(page, 'Bia Teste');
  await page.goto('/conta');

  await page
    .locator('input[type=file]')
    .setInputFiles('supabase/seed-images/10000000-0000-4000-8000-000000000008/travessia.webp');
  await expect(page.getByRole('button', { name: 'Tirar foto' })).toBeVisible();

  const username = unique('b_').slice(0, 24);
  await page.getByLabel('Seu nome').fill('Beatriz Teste');
  await page.getByLabel('Nome de usuário').fill(username);
  await page.getByLabel('Sobre você (opcional)').fill('Gosto de testes que passam.');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();

  await expect(page).toHaveURL(`/u/${username}`);
  await expect(page.getByRole('heading', { name: 'Beatriz Teste', level: 1 })).toBeVisible();
  await expect(page.getByText('Gosto de testes que passam.')).toBeVisible();
});

test('avisa que o nome de usuário já tem dono antes de enviar', async ({ page }) => {
  await page.goto('/cadastro');
  await page.getByLabel('Nome de usuário').fill('helena');
  await page.getByLabel('E-mail').click();
  await expect(page.getByText(/já (está|foi|tem)/)).toBeVisible();
});

test('entra e sai de uma comunidade', async ({ page }) => {
  await signUp(page, 'Leo Teste');
  await page.goto('/c/teclados');
  await page
    .getByRole('main')
    .getByRole('button', { name: /^(Entrar|Participar)/ })
    .click();
  await expect(page.getByRole('main').getByRole('button', { name: /^Sair/ })).toBeVisible();
  await page.reload();
  await page.getByRole('main').getByRole('button', { name: /^Sair/ }).click();
  await expect(
    page.getByRole('main').getByRole('button', { name: /^(Entrar|Participar)/ }),
  ).toBeVisible();
});
