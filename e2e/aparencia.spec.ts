import { type Locator, type Page, expect, test } from '@playwright/test';
import { createCommunity, signUp, unique } from './pessoas';

const BANNER = 'supabase/seed-community-images/40000000-0000-4000-8000-000000000007/serra.webp';
const ICON = 'supabase/seed-community-images/40000000-0000-4000-8000-000000000009/xicara.webp';

/** O banner que aparece: em cima do título no computador, dentro do disco no celular. */
const bannerOf = (page: Page) => page.locator('app-community-banner:visible');
const iconOf = (page: Page) => page.locator('app-dial .center app-community-glyph img');
const disc = (page: Page) => page.locator('app-dial .disc');

async function expectLoaded(image: Locator): Promise<void> {
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);
}

async function choosePictures(page: Page): Promise<void> {
  await page.locator('input[data-kind=banner]').setInputFiles(BANNER);
  await expect(page.getByRole('button', { name: 'Tirar banner' })).toBeVisible();
  await page.locator('input[data-kind=icon]').setInputFiles(ICON);
  await expect(page.getByRole('button', { name: 'Tirar ícone' })).toBeVisible();
}

test('a moderação muda a cor, o banner e o ícone, e depois volta ao desenho', async ({ page }) => {
  await signUp(page, 'Cora Teste');
  const slug = await createCommunity(page);
  await expect(bannerOf(page).locator('svg')).toBeVisible();

  await page.getByRole('link', { name: 'Editar' }).click();
  await page.locator('label', { hasText: 'Verde' }).click();
  await expect(page.getByRole('radio', { name: 'Verde' })).toBeChecked();
  await page.locator('input[data-kind=banner]').setInputFiles({
    name: 'nota.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('isto não é uma imagem'),
  });
  await expect(page.getByText('Use uma imagem JPEG, PNG ou WebP.')).toBeVisible();
  await choosePictures(page);
  await page.getByRole('button', { name: 'Salvar alterações' }).click();

  await expect(page).toHaveURL(`/c/${slug}`);
  await expect(disc(page)).toHaveCSS('background-color', 'rgb(20, 118, 58)');

  // Recarregar prova que foi para o banco, e não só para a memória da página.
  await page.reload();
  await expectLoaded(bannerOf(page).locator('img'));
  await expectLoaded(iconOf(page));
  await expect(disc(page)).toHaveCSS('background-color', 'rgb(20, 118, 58)');

  await page.getByRole('link', { name: 'Editar' }).click();
  await page.getByRole('button', { name: 'Tirar banner' }).click();
  await page.getByRole('button', { name: 'Tirar ícone' }).click();
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page).toHaveURL(`/c/${slug}`);
  await expect(bannerOf(page).locator('svg')).toBeVisible();
  await expect(iconOf(page)).toHaveCount(0);
});

test('uma comunidade já pode nascer com imagens, e visitantes as veem', async ({
  page,
  browser,
}) => {
  await signUp(page, 'Davi Teste');
  const slug = unique('teste-');
  await page.goto('/comunidades/nova');
  await page.getByLabel('Nome').fill('Comunidade com cara própria');
  await page.getByLabel('Endereço').fill(slug);
  await page.getByLabel('Sobre o que é').fill('Criada pelos testes de ponta a ponta.');
  await choosePictures(page);
  await page.getByRole('button', { name: 'Criar comunidade' }).click();
  await expect(page).toHaveURL(`/c/${slug}`);

  const visitor = await browser.newContext();
  const visit = await visitor.newPage();
  await visit.goto(`/c/${slug}`);
  await expectLoaded(bannerOf(visit).locator('img'));
  await expectLoaded(iconOf(visit));
  await expect(visit.getByRole('link', { name: 'Editar' })).toHaveCount(0);
  await visitor.close();
});

test('participar acende o seu ponto no banner', async ({ page }) => {
  await signUp(page, 'Eva Teste');
  await page.goto('/c/teclados');
  const mine = bannerOf(page).locator('.me');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: /^Participar/ }).click();
  await expect(mine).toBeVisible();
  await main.getByRole('button', { name: /^Sair/ }).click();
  await expect(mine).toHaveCount(0);
});

test('entre a comunidade e uma publicação dela, o disco fica parado', async ({ page }) => {
  await page.goto('/c/padaria');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Segura a resposta: é no meio do caminho que o disco voltava para "Todas".
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/rest/v1/feed_posts*', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/p\//);
  await expect(page.getByText('Carregando publicação')).toBeAttached();
  await expect(page.locator('app-dial [aria-current=page]')).toHaveText('Padaria de bairro');
  release();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('app-dial [aria-current=page]')).toHaveText('Padaria de bairro');
});
