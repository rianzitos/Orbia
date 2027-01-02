import { type Browser, type Page, expect, test } from '@playwright/test';
import { createCommunity, signUp } from './pessoas';

// O navegador finge um microfone que apita sem parar, e libera sem perguntar.
// A voz passa mesmo de um navegador para o outro: é por ela que o anel de quem fala acende.
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

const room = (page: Page) => page.getByRole('region', { name: 'Você está na sala' });
const seats = (page: Page) => room(page).getByRole('listitem');

async function newcomer(browser: Browser, slug: string, name: string): Promise<Page> {
  const page = await (await browser.newContext({ permissions: ['microphone'] })).newPage();
  await signUp(page, name);
  await page.goto(`/c/${slug}`);
  await page.getByRole('button', { name: /^Participar/ }).click();
  await expect(page.getByRole('button', { name: /^Sair/ })).toBeVisible();
  return page;
}

test('conversar, silenciar, navegar sem cair e ser tirado da sala', async ({ page, browser }) => {
  test.slow(); // dois navegadores e uma ligação de verdade entre eles

  await signUp(page, 'Dora Responsável');
  const slug = await createCommunity(page);
  const other = await newcomer(browser, slug, 'Nilo Novato');

  // Quem acabou de chegar espera três dias. Quem cuida da comunidade, não.
  await other.getByRole('link', { name: /Sala de voz/ }).click();
  await expect(other.getByText('A sala abre depois de 3 dias participando')).toBeVisible();
  await expect(other.getByRole('button', { name: 'Entrar na sala' })).toHaveCount(0);

  await page.goto(`/c/${slug}/moderacao`);
  await page.getByLabel('Papel de Nilo Novato').selectOption('moderator');
  await expect(page.getByText(/mudou Nilo Novato para/)).toBeVisible();

  await page.goto(`/c/${slug}/voz`);
  await expect(page.getByText('Quem está na sala pode descobrir o seu IP')).toBeVisible();
  await page.getByRole('button', { name: 'Entrar na sala' }).click();
  await expect(seats(page)).toHaveCount(1);
  await expect(room(page)).toBeFocused(); // o botão sumiu, e o foco não pode se perder

  await other.reload();
  await expect(other.getByText('Dora Responsável está na sala')).toBeVisible();
  await other.getByRole('button', { name: 'Entrar na sala' }).click();

  // Cada lado ouve o outro.
  await expect(seats(page).filter({ hasText: 'Nilo Novato, falando' })).toBeVisible();
  await expect(seats(other).filter({ hasText: 'Dora Responsável, falando' })).toBeVisible();

  // Microfone desligado: o outro lado fica sabendo, e nenhum som chega mais.
  await other.getByRole('button', { name: 'Desligar microfone' }).click();
  await expect(seats(page).filter({ hasText: 'Nilo Novato, microfone desligado' })).toBeVisible();

  // Navegar pelo site não derruba a conversa.
  await other.getByRole('link', { name: 'Comunidade de teste' }).click();
  const bar = other.getByRole('complementary', { name: 'Sala de voz em andamento' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'Ligar microfone' }).click();
  await expect(seats(page).filter({ hasText: 'Nilo Novato, falando' })).toBeVisible();
  await expect(bar.getByText('Dora Responsável está falando')).toBeVisible();

  // A responsável tira a pessoa, e ela não volta.
  await seats(page)
    .getByRole('button', { name: /Nilo Novato/ })
    .click();
  await page.getByRole('menuitem', { name: 'Tirar da sala' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Tirar da sala' }).click();
  await expect(seats(page)).toHaveCount(1);
  await expect(other.getByText('A moderação tirou você da sala de voz.')).toBeVisible();
  await expect(bar).toHaveCount(0);
  await other.goto(`/c/${slug}/voz`);
  await expect(other.getByText('A moderação tirou você da sala', { exact: true })).toBeVisible();

  // A não ser que a moderação desfaça.
  await page.goto(`/c/${slug}/moderacao`);
  await expect(page.getByText(/tirou Nilo Novato da sala de voz/)).toBeVisible();
  await page.getByRole('button', { name: 'Deixar voltar' }).click();
  await expect(page.getByText(/deixou Nilo Novato voltar/)).toBeVisible();
  await other.reload();
  await expect(other.getByRole('button', { name: 'Entrar na sala' })).toBeVisible();
});

test('fechar a aba e sair da conta liberam o lugar', async ({ page, browser }) => {
  test.slow();
  await signUp(page, 'Dora Responsável');
  const slug = await createCommunity(page);
  const watcher = await newcomer(browser, slug, 'Nilo Novato');
  await watcher.goto(`/c/${slug}/voz`);
  const enter = async (where: Page) => {
    await where.goto(`/c/${slug}/voz`);
    await where.getByRole('button', { name: 'Entrar na sala' }).click();
    await expect(seats(where)).toHaveCount(1);
  };

  const tab = await page.context().newPage();
  await enter(tab);
  await watcher.reload();
  await expect(watcher.getByText('Dora Responsável está na sala')).toBeVisible();
  await tab.close();
  await watcher.waitForTimeout(500);
  await watcher.reload();
  await expect(watcher.getByText('Ninguém na sala agora')).toBeVisible();

  await enter(page);
  await page.getByRole('button', { name: 'Sua conta' }).click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page.getByRole('link', { name: 'Entrar' }).first()).toBeVisible();
  await watcher.reload();
  await expect(watcher.getByText('Ninguém na sala agora')).toBeVisible();
});
