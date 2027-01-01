import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { createCommunity, signUp } from './pessoas';

const PICTURE = readFileSync(
  'supabase/seed-images/10000000-0000-4000-8000-000000000008/travessia.webp',
);
const picture = (name: string) => ({ name, mimeType: 'image/webp', buffer: PICTURE });

async function startTierList(page: Page, title: string, items: string[]): Promise<void> {
  await signUp(page, 'Rui Teste');
  const slug = await createCommunity(page);
  await page.goto(`/publicar?em=${slug}`);
  await page.getByRole('button', { name: 'Tier list' }).click();
  await page.getByLabel('Título').fill(title);
  await page.getByLabel('Itens', { exact: true }).fill(items.join('\n'));
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
}

async function moveByMenu(page: Page, item: string, tier: string): Promise<void> {
  await page.getByRole('button', { name: item, exact: true }).click();
  await page.getByRole('menuitem', { name: `Mover para ${tier}`, exact: true }).click();
}

test('monta pelo menu de cada item, publica e edita', async ({ page }) => {
  await startTierList(page, 'Pães do teste', ['Francês', 'Broa', 'Sonho']);
  await moveByMenu(page, 'Broa', 'A');
  await moveByMenu(page, 'Francês', 'S');

  await expect(page.getByRole('list', { name: 'Categoria S' }).getByText('Francês')).toBeVisible();
  // O foco acompanha o item: quem usa teclado não perde o lugar.
  await expect(page.getByRole('button', { name: 'Francês', exact: true })).toBeFocused();

  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { name: 'Pães do teste' })).toBeVisible();
  await page.getByRole('button', { name: 'Faixas' }).click();
  await expect(page.locator('dd').first()).toHaveText('Francês');

  await page.getByRole('button', { name: 'Mais ações' }).first().click();
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  await moveByMenu(page, 'Sonho', 'S');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await page.getByRole('button', { name: 'Faixas' }).click();
  await expect(page.locator('dd').first()).toContainText('Sonho');
});

test('arrasta um item até uma categoria', async ({ page, isMobile }) => {
  test.skip(isMobile, 'O gesto com o dedo começa com um toque longo; o menu cobre o celular.');
  await page.setViewportSize({ width: 1280, height: 1000 }); // cabe tudo sem rolar
  await startTierList(page, 'Arrastando', ['Pudim']);

  const item = page.getByRole('button', { name: 'Pudim', exact: true });
  const target = page.getByRole('list', { name: 'Categoria B' });
  const from = (await item.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 4 });
  await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();

  await expect(target.getByText('Pudim')).toBeVisible();
});

test('avisa antes de perder o rascunho', async ({ page }) => {
  await startTierList(page, 'Quase perdi', ['Média']);
  await page.getByRole('link', { name: 'ORBIA, página inicial' }).click();
  const warning = page.getByRole('alertdialog');
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Média', exact: true })).toBeVisible();
});

async function downloadImage(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Baixar imagem' }).click(),
  ]);
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

test('monta só com imagens: o nome fica escondido até alguém pedir', async ({ page }) => {
  await startTierList(page, 'Só capas', ['Sem capa']);
  await page
    .getByLabel('Imagens para virar itens')
    .setInputFiles([picture('hollow-knight.webp'), picture('IMG_2034.webp')]);

  // O nome do arquivo vira a descrição; quando ele não diz nada, a pessoa renomeia.
  await expect(page.getByRole('img', { name: 'Hollow knight' })).toBeVisible();
  await page.getByRole('button', { name: 'Imagem 1', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Mudar o nome' }).click();
  await page.getByLabel('Nome', { exact: true }).fill('Travessia');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Travessia', exact: true })).toBeFocused();

  await moveByMenu(page, 'Hollow knight', 'S');
  await moveByMenu(page, 'Travessia', 'S');
  await moveByMenu(page, 'Sem capa', 'A');
  await expect(page.getByText('Enviando')).toBeHidden();
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { name: 'Só capas' })).toBeVisible();

  await page.getByRole('button', { name: 'Faixas' }).click();
  const best = page.locator('dd').first();
  await expect(best.getByRole('img')).toHaveCount(2);
  await expect(page.locator('dd').nth(1)).toHaveText('Sem capa');

  const name = best.getByText('Travessia');
  await expect(name.locator('..')).toHaveCSS('opacity', '0');
  await best.getByRole('img', { name: 'Travessia' }).click();
  await expect(name.locator('..')).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Nomes' }).click();
  await expect(best.getByText('Hollow knight').locator('..')).toHaveCSS('opacity', '1');

  // Um ponto no meio da primeira capa: claro, porque a foto é clara e o fundo é quase preto.
  const { bytes } = await downloadImage(page);
  const [red] = await page.evaluate(
    async (data) => {
      const picture = await createImageBitmap(new Blob([new Uint8Array(data)]));
      const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
      pen.drawImage(picture, 0, 0);
      return [...pen.getImageData(560, 490, 1, 1).data];
    },
    [...bytes],
  );
  expect(red).toBeGreaterThan(120);
});

test('quem não tem conta também baixa a tier list', async ({ page }) => {
  await page.goto('/p/20000000-0000-4000-8000-000000000010');
  const { name, bytes } = await downloadImage(page);
  expect(name).toMatch(/^tudo-que-sai-do-balcao.*\.png$/);
  // Um PNG guarda a largura em quatro bytes, a partir do 16º.
  expect(bytes.readUInt32BE(16)).toBe(2160);
});

test('uma imagem solta numa categoria já entra nela', async ({ page }) => {
  await startTierList(page, 'Soltando', ['Pudim']);
  const transfer = await page.evaluateHandle(
    (bytes) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(bytes)], 'mina-7.webp', { type: 'image/webp' }));
      data.items.add(new File(['x'], 'musica.mp3', { type: 'audio/mpeg' }));
      return data;
    },
    [...PICTURE],
  );
  const target = page.getByRole('list', { name: 'Categoria B' });
  await target.dispatchEvent('drop', { dataTransfer: transfer });

  await expect(target.getByRole('img', { name: 'Mina 7' })).toBeVisible();
  await expect(page.getByText('1 arquivo ficou de fora')).toBeVisible();
});

test('excluir leva junto a imagem do item que ficou sem categoria', async ({ page, request }) => {
  await startTierList(page, 'Vai sumir', ['Classificado']);
  await page.getByLabel('Imagens para virar itens').setInputFiles([picture('sobrou.webp')]);
  await moveByMenu(page, 'Classificado', 'S');
  await expect(page.getByText('Enviando')).toBeHidden();
  await page.getByRole('main').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('heading', { name: 'Vai sumir' })).toBeVisible();
  await page.getByRole('button', { name: 'Faixas' }).click();
  const address = (await page.getByRole('img', { name: 'Sobrou' }).getAttribute('src'))!;
  expect((await request.get(address)).ok()).toBe(true);

  await page.getByRole('button', { name: 'Mais ações' }).first().click();
  await page.getByRole('menuitem', { name: 'Excluir' }).click();
  await page.getByRole('button', { name: 'Excluir publicação' }).click();
  await expect(page.getByText('Publicação excluída.')).toBeVisible();
  await expect.poll(async () => (await request.get(address)).ok()).toBe(false);
});
