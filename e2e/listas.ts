import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { createCommunity, signUp } from './pessoas';

export const PICTURE = readFileSync(
  'supabase/seed-images/10000000-0000-4000-8000-000000000008/travessia.webp',
);
export const picture = (name: string) => ({ name, mimeType: 'image/webp', buffer: PICTURE });

/** Cria conta e comunidade e deixa o editor aberto com os itens. Devolve o endereço da comunidade. */
export async function startTierList(page: Page, title: string, items: string[]): Promise<string> {
  await signUp(page, 'Rui Teste');
  const slug = await createCommunity(page);
  await page.goto(`/publicar?em=${slug}`);
  await page.getByRole('button', { name: 'Tier list' }).click();
  await page.getByLabel('Título').fill(title);
  await page.getByLabel('Itens', { exact: true }).fill(items.join('\n'));
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  return slug;
}

export async function moveByMenu(page: Page, item: string, tier: string): Promise<void> {
  await page.getByRole('button', { name: item, exact: true }).click();
  await page.getByRole('menuitem', { name: `Mover para ${tier}`, exact: true }).click();
}
