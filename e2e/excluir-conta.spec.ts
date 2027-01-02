import { type Page, expect, test } from '@playwright/test';
import { moveByMenu, picture, startTierList } from './listas';
import { createCommunity, signUp } from './pessoas';

async function comment(page: Page, text: string): Promise<void> {
  await page.getByLabel('Escreva um comentário').fill(text);
  await page.getByRole('button', { name: 'Comentar', exact: true }).click();
  await expect(page.getByText(text)).toBeVisible();
}

async function deleteAccount(page: Page, choice: RegExp): Promise<void> {
  await page.goto('/conta');
  await page.getByRole('link', { name: 'Excluir a conta' }).click();
  await page.getByRole('radio', { name: choice }).check();
  await page.getByLabel('Sua senha').fill('orbita123');
  await page.getByRole('button', { name: 'Excluir minha conta' }).click();
  await expect(page.getByText('Sua conta foi excluída.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
}

test('sai deixando o que escreveu, sem o nome', async ({ page }) => {
  const username = await signUp(page, 'Rui Teste');
  const slug = await createCommunity(page);
  await page.goto(`/publicar?em=${slug}`);
  await page.getByLabel('Título').fill('Fica depois de mim');
  await page.getByLabel('Texto').fill('Este texto continua.');
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { name: 'Fica depois de mim' })).toBeVisible();
  const address = page.url();
  await comment(page, 'E este comentário também.');

  // Senha errada não exclui nada.
  await page.goto('/conta/excluir');
  await page.getByLabel('Sua senha').fill('outrasenha1');
  await page.getByRole('button', { name: 'Excluir minha conta' }).click();
  await expect(page.getByRole('alert')).toHaveText('A senha não confere.');

  await deleteAccount(page, /Deixar no ar/);
  await page.goto(address);
  await expect(page.getByText('Este texto continua.')).toBeVisible();
  await expect(page.getByText('E este comentário também.')).toBeVisible();
  await expect(page.getByText('Usuário excluído')).toHaveCount(2);
  await expect(page.getByText('Rui Teste')).toHaveCount(0);

  // Visitante também "não é ninguém", e nem por isso vira dono do que ficou sem autor.
  await page.getByRole('button', { name: 'Mais ações', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Denunciar' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Excluir' })).toHaveCount(0);

  await page.goto(`/u/${username}`);
  await expect(page.getByRole('heading', { name: 'Ninguém com este nome' })).toBeVisible();
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(`${username}@teste.dev`);
  await page.getByLabel('Senha').fill('orbita123');
  await page.getByRole('main').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('E-mail ou senha não conferem.')).toBeVisible();
});

test('apaga tudo, menos a conversa dos outros, e passa a comunidade adiante', async ({
  page,
  browser,
}) => {
  test.slow(); // dois navegadores e a jornada inteira, do cadastro à exclusão
  const slug = await startTierList(page, 'Some comigo', ['Texto']);
  await page.getByLabel('Imagens para virar itens').setInputFiles([picture('capa.webp')]);
  await moveByMenu(page, 'Capa', 'S');
  await expect(page.getByText('Enviando')).toBeHidden();
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { name: 'Some comigo' })).toBeVisible();
  const address = page.url();
  await page.getByRole('button', { name: 'Faixas' }).click();
  const image = (await page.getByRole('img', { name: 'Capa' }).getAttribute('src'))!;
  expect((await page.request.get(image)).ok()).toBe(true);

  const other = await browser.newContext();
  const bia = await other.newPage();
  await signUp(bia, 'Bia Teste');
  await bia.goto(address);
  await comment(bia, 'Discordo da capa.');
  await bia.goto(`/c/${slug}`);
  await bia.getByRole('button', { name: 'Participar Comunidade de teste' }).click();
  await expect(bia.getByRole('button', { name: /^Sair/ })).toBeVisible();

  await page.goto('/conta/excluir');
  await expect(page.getByText('passa para Bia Teste')).toBeVisible();
  await deleteAccount(page, /Apagar tudo/);

  await bia.goto(address);
  await expect(bia.getByRole('heading', { name: 'Publicação excluída' })).toBeVisible();
  await expect(bia.getByText('Discordo da capa.')).toBeVisible();
  await expect(bia.getByText('Some comigo')).toHaveCount(0);
  await expect.poll(async () => (await bia.request.get(image)).ok()).toBe(false);

  await bia.getByRole('link', { name: /^Notificações/ }).click();
  await bia.getByRole('link', { name: /Você agora é responsável por Comunidade de teste/ }).click();
  await expect(bia).toHaveURL(`/c/${slug}`);
  await expect(bia.getByText('Publicação excluída')).toHaveCount(0); // não enche o feed
  await bia.goto(`/c/${slug}/moderacao`);
  await expect(bia.getByText('passou a ser responsável pela comunidade')).toBeVisible();
  await other.close();
});
