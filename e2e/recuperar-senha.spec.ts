import { type Page, expect, test } from '@playwright/test';
import { signIn, signUp } from './pessoas';

const MAILBOX = 'http://127.0.0.1:54324/api/v1';

async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Sua conta' }).click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page.getByRole('link', { name: 'Entrar' }).first()).toBeVisible();
}

/** O link que chegou na caixa de entrada falsa do Supabase local. */
async function linkSentTo(page: Page, email: string): Promise<string> {
  let id = '';
  await expect(async () => {
    const found = await page.request.get(`${MAILBOX}/search`, { params: { query: `to:${email}` } });
    id = (await found.json()).messages[0].ID;
  }).toPass();
  const message = await (await page.request.get(`${MAILBOX}/message/${id}`)).json();
  return /https?:\/\/[^\s)]+\/verify\?[^\s)]+/.exec(message.Text)![0];
}

test('esqueceu a senha: cria outra e volta para a própria conta', async ({ page, context }) => {
  const username = await signUp(page, 'Caio Teste');
  const email = `${username}@teste.dev`;
  await signOut(page);

  // Outra pessoa usou o mesmo navegador antes.
  await signIn(page, 'helena');
  await signOut(page);

  await page.goto('/entrar');
  await page.getByRole('link', { name: /Esqueci/ }).click();
  await page.getByLabel('E-mail da conta').fill(email);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByText('já está a caminho')).toBeVisible();

  // O link do e-mail abre em outra aba.
  const other = await context.newPage();
  await other.goto(await linkSentTo(page, email));
  await other.getByLabel('Senha nova').fill('outrasenha9');
  await other.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(other.getByText('Senha alterada.')).toBeVisible();

  await other.goto('/conta');
  await expect(other.getByLabel('Seu nome')).toHaveValue('Caio Teste');
  await expect(other.getByLabel('Nome de usuário')).toHaveValue(username);

  await signOut(other);
  await other.goto('/entrar?voltar=/conta');
  await other.getByLabel('E-mail').fill(email);
  await other.getByLabel('Senha').fill('outrasenha9');
  await other.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
  await expect(other.getByLabel('Seu nome')).toHaveValue('Caio Teste');
});

test('o perfil não carregou: a tela diz isso e deixa tentar de novo', async ({ page }) => {
  const username = await signUp(page, 'Nina Teste');
  const profile = '**/rest/v1/profiles?select=*&id=eq.*';
  await page.route(profile, (route) =>
    route.fulfill({ status: 406, json: { code: 'PGRST116', message: 'nenhuma linha' } }),
  );

  await page.goto('/conta');
  await expect(page.getByRole('alert')).toContainText('Seu perfil não carregou');
  await expect(page.getByRole('alert')).toContainText(`${username}@teste.dev`);

  await page.unroute(profile);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByLabel('Seu nome')).toHaveValue('Nina Teste');
});
