import { expect, test } from '@playwright/test';
import { signUp, unique } from './pessoas';

test('o disco leva até a regra e acompanha a leitura', async ({ page }) => {
  await page.goto('/regras');
  const dial = page.getByRole('navigation', { name: 'Regras' });
  await expect(dial.getByRole('link', { name: 'Respeito' })).toHaveAttribute(
    'aria-current',
    'location',
  );

  await dial.getByRole('link', { name: 'Privacidade' }).click();
  await expect(page).toHaveURL(/\/regras#privacidade$/);
  const heading = page.getByRole('heading', { name: 'Não mostre o que é da vida dos outros' });
  await expect(heading).toBeInViewport();
  await expect(heading).toBeFocused();
  await expect(dial.getByRole('link', { name: 'Privacidade' })).toHaveAttribute(
    'aria-current',
    'location',
  );

  await page.getByRole('heading', { name: 'E quando alguém descumpre?' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(dial.getByRole('link', { name: 'Descumpriu?' })).toHaveAttribute(
    'aria-current',
    'location',
  );
});

test('o link de uma regra abre direto nela', async ({ page }) => {
  await page.goto('/regras#credito');
  await expect(page.getByRole('heading', { name: 'Diga de quem é' })).toBeInViewport();
});

test('não dá para criar conta sem aceitar as regras', async ({ page }) => {
  const username = unique('r_').slice(0, 24);
  await page.goto('/cadastro');
  await page.getByLabel('Seu nome').fill('Rita Teste');
  await page.getByLabel('Nome de usuário').fill(username);
  await page.getByLabel('E-mail').fill(`${username}@teste.dev`);
  await page.getByLabel('Senha').fill('orbita123');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByText('Para continuar, você precisa aceitar.')).toBeVisible();

  // O link abre em outra aba: o que já foi digitado continua aqui.
  const [rules] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: /regras da ORBIA/ }).click(),
  ]);
  await expect(rules.getByRole('heading', { name: 'Regras da ORBIA' })).toBeVisible();
  await rules.close();

  await page.getByRole('checkbox', { name: /regras da ORBIA/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('button', { name: 'Sua conta' })).toBeVisible();
});

test('as regras ficam a um clique de quem participa', async ({ page }) => {
  await signUp(page, 'Caio Teste');
  await page.getByRole('button', { name: 'Sua conta' }).click();
  await page.getByRole('menuitem', { name: 'Regras' }).click();
  await expect(page).toHaveURL('/regras');
  // Quem já tem conta não recebe convite para criar outra.
  await expect(page.getByRole('main').getByRole('link', { name: 'Criar conta' })).toHaveCount(0);
});

test('quem só está visitando acha as regras, a privacidade e o código', async ({ page }) => {
  await page.goto('/comunidades');
  const about = page.getByRole('navigation', { name: 'Sobre a ORBIA' });
  await expect(about.getByRole('link', { name: 'Código no GitHub' })).toHaveAttribute(
    'href',
    /^https:\/\/github\.com\//,
  );
  await about.getByRole('link', { name: 'O que guardamos sobre você' }).click();
  await expect(page).toHaveURL('/privacidade');
  await page.goBack();
  await about.getByRole('link', { name: 'Regras' }).click();
  await expect(page).toHaveURL('/regras');
});
