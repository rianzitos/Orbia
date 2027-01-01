import { type Page, expect, test } from '@playwright/test';
import { moveByMenu, picture, startTierList } from './listas';
import { signUp } from './pessoas';

/** Conferir que a imagem abriu de verdade, e não só que a tag está lá. */
const isLoaded = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;

async function publish(page: Page): Promise<void> {
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page).toHaveURL(/\/p\/[\da-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test('faz a própria versão, que sobrevive à original', async ({ page, browser }) => {
  // Rui publica a original.
  await startTierList(page, 'Jogos do Rui', ['Sem capa']);
  await page.getByLabel('Imagens para virar itens').setInputFiles([picture('mina-7.webp')]);
  await moveByMenu(page, 'Mina 7', 'S');
  await expect(page.getByText('Enviando')).toBeHidden();
  await publish(page);
  const original = page.url();
  await expect(page.getByRole('link', { name: 'Fazer a minha versão' })).toBeHidden();

  // Bia não participa da comunidade: entra nela sem sair da página.
  const other = await browser.newContext();
  const bia = await other.newPage();
  await signUp(bia, 'Bia Teste');
  await bia.goto(original);
  await bia.getByRole('link', { name: 'Fazer a minha versão' }).click();
  await bia.getByRole('button', { name: 'Participar Comunidade de teste' }).click();
  await expect(bia.getByRole('combobox', { name: 'Comunidade' })).toContainText(
    'Comunidade de teste',
  );
  await expect(bia.getByLabel('Título')).toHaveValue('Jogos do Rui');
  await expect(bia.getByRole('list', { name: 'Categoria S' }).getByRole('img')).toHaveCount(0);

  // Uma segunda aba fica com a versão pela metade, para publicar só depois da exclusão.
  const late = await other.newPage();
  await late.goto(bia.url());
  await moveByMenu(late, 'Mina 7', 'B');

  await moveByMenu(bia, 'Mina 7', 'A');
  await publish(bia);
  await expect(bia.getByRole('link', { name: 'tier list de Rui Teste' })).toHaveAttribute(
    'href',
    new URL(original).pathname,
  );

  // Rui exclui a original, e as imagens dela vão junto.
  await page.getByRole('button', { name: 'Mais ações' }).first().click();
  await page.getByRole('menuitem', { name: 'Excluir' }).click();
  await page.getByRole('button', { name: 'Excluir publicação' }).click();
  await expect(page.getByText('Publicação excluída.')).toBeVisible();

  await bia.reload();
  await bia.getByRole('button', { name: 'Faixas' }).click();
  const cover = bia.getByRole('img', { name: 'Mina 7' });
  await expect.poll(() => cover.evaluate(isLoaded)).toBe(true);
  await expect(bia.getByRole('link', { name: 'tier list de Rui Teste' })).toBeHidden();

  await publish(late);
  await expect(late.getByText('1 imagem não existe mais na original.')).toBeVisible();
  await late.getByRole('button', { name: 'Faixas' }).click();
  await expect(late.locator('dd').nth(2)).toHaveText('Mina 7');

  await bia.goto(`/publicar?de=${original.split('/').pop()}`);
  await expect(bia.getByRole('heading', { name: /original não está mais aqui/ })).toBeVisible();
  await other.close();
});

test('compartilha pelo aplicativo no celular e copia o link no computador', async ({
  page,
  context,
  isMobile,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    navigator.share = (data) => {
      document.title = `enviado: ${data?.url}`;
      return Promise.resolve();
    };
  });
  const path = '/p/20000000-0000-4000-8000-000000000010';
  await page.goto(path);
  await page.getByRole('button', { name: 'Compartilhar' }).click();

  const link = new URL(path, page.url()).href;
  if (isMobile) {
    await expect(page).toHaveTitle(`enviado: ${link}`);
  } else {
    await expect(page.getByText('Link copiado.')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  }
});
