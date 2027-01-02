import { type Page, expect, test } from '@playwright/test';

// Cada página tem o próprio arquivo, e ele muda de nome quando o site é atualizado. Para quem
// estava com o site aberto, o arquivo antigo deixa de existir.

const SCRIPT = /\.js(\?|$)/;
const privacy = (page: Page) => page.getByRole('link', { name: 'O que guardamos sobre você' });

test('quem estava com o site aberto numa atualização continua navegando', async ({ page }) => {
  await page.goto('/regras');
  await expect(privacy(page)).toBeVisible();

  await page.route(SCRIPT, (route) => route.fulfill({ status: 404 }), { times: 1 });
  const fromServer = page.waitForRequest((request) => request.isNavigationRequest());
  await privacy(page).click();
  await fromServer;

  await expect(page).toHaveURL('/privacidade');
  await expect(page.getByRole('heading', { name: 'O que guardamos sobre você' })).toBeVisible();
});

test('se o arquivo falta até na versão nova, a página não fica recarregando', async ({ page }) => {
  const existing = new Set<string>();
  const remember = (request: { url(): string }) => existing.add(request.url());
  page.on('request', remember);
  await page.goto('/regras');
  await expect(privacy(page)).toBeVisible();
  page.off('request', remember);

  let loads = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) loads++;
  });
  await page.route(SCRIPT, (route) =>
    existing.has(route.request().url()) ? route.continue() : route.fulfill({ status: 404 }),
  );
  await privacy(page).click();
  await expect.poll(() => loads).toBe(1);
  await page.waitForTimeout(1000);
  expect(loads).toBe(1);
});
