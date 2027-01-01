import { type Page, expect } from '@playwright/test';

/** Um nome que não se repete entre execuções, porque o banco local guarda tudo. */
export function unique(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
}

export async function signUp(page: Page, name: string): Promise<string> {
  const username = unique('t_').slice(0, 24);
  await page.goto('/cadastro');
  await page.getByLabel('Seu nome').fill(name);
  await page.getByLabel('Nome de usuário').fill(username);
  await page.getByLabel('E-mail').fill(`${username}@teste.dev`);
  await page.getByLabel('Senha').fill('orbita123');
  await page.getByRole('checkbox', { name: /regras da ORBIA/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('button', { name: 'Sua conta' })).toBeVisible();
  return username;
}

/** Entra com uma das contas do seed.sql. */
export async function signIn(page: Page, who: string, returnTo = '/'): Promise<void> {
  await page.goto(`/entrar?voltar=${encodeURIComponent(returnTo)}`);
  await page.getByLabel('E-mail').fill(`${who}@orbia.dev`);
  await page.getByLabel('Senha').fill('orbita123');
  await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('button', { name: 'Sua conta' })).toBeVisible();
}

export async function createCommunity(page: Page): Promise<string> {
  const slug = unique('teste-');
  await page.goto('/comunidades/nova');
  await page.getByLabel('Nome').fill('Comunidade de teste');
  await page.getByLabel('Endereço').fill(slug);
  await page.getByLabel('Sobre o que é').fill('Criada pelos testes de ponta a ponta.');
  await page.getByRole('button', { name: 'Criar comunidade' }).click();
  await expect(page).toHaveURL(`/c/${slug}`);
  return slug;
}
