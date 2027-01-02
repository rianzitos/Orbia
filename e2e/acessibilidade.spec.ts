import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { signIn } from './pessoas';

// O axe encontra o que dá para medir: contraste, campo sem rótulo, papel ARIA errado.
// Ele não substitui usar o site com teclado e leitor de tela.
const PUBLIC_PAGES = {
  feed: '/',
  comunidade: '/c/padaria',
  'comunidade com foto': '/c/trilhas',
  explorar: '/comunidades',
  'tier list': '/p/20000000-0000-4000-8000-000000000010',
  busca: '/busca?q=pao',
  perfil: '/u/tiago',
  cadastro: '/cadastro',
  privacidade: '/privacidade',
  regras: '/regras',
};

// Para entrar na sala de voz: um microfone de mentira, liberado sem perguntar.
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

// Os testes rodam juntos, e cada pessoa só pode estar em um lugar da sala por vez.
const SPEAKERS = {
  light: { computador: 'bruna', celular: 'davi' },
  dark: { computador: 'yasmin', celular: 'lia' },
};

async function expectNoProblems(page: Page, ignore: string[] = []): Promise<void> {
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.locator('app-loader')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page })
    // O axe trata o disco como um quadrado e acha que os nomes estão em cima do violeta.
    .exclude('app-dial .label')
    .exclude('app-rules-dial .label')
    .disableRules(ignore)
    .analyze();
  const problems = violations.flatMap(({ id, nodes }) =>
    nodes.map((node) => `${id} em ${node.target.join(' ')}: ${node.failureSummary ?? ''}`),
  );
  expect(problems).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`tema ${theme}`, () => {
    test.beforeEach(({ page }) =>
      page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' }),
    );

    for (const [name, path] of Object.entries(PUBLIC_PAGES)) {
      test(name, async ({ page }) => {
        await page.goto(path);
        await expectNoProblems(page);
      });
    }

    test('editor de tier list', async ({ page }) => {
      await signIn(page, 'demo', '/publicar?em=padaria');
      await page.getByRole('button', { name: 'Tier list' }).click();
      await page.getByLabel('Itens', { exact: true }).fill('Pudim\nBroa');
      await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
      await page
        .getByLabel('Imagens para virar itens')
        .setInputFiles('supabase/seed-images/10000000-0000-4000-8000-000000000008/travessia.webp');
      await expect(page.getByRole('img', { name: 'Travessia' })).toBeVisible();
      await expectNoProblems(page);
      await page.getByRole('button', { name: 'Pudim', exact: true }).click();
      await expect(page.getByRole('menu')).toBeVisible();
      // Um menu aberto fica por cima da página, fora dos marcos, e isso é o esperado.
      await expectNoProblems(page, ['region']);
    });

    test('versão da tier list de outra pessoa', async ({ page }) => {
      await signIn(page, 'davi', '/publicar?de=20000000-0000-4000-8000-000000000010');
      await expect(page.getByRole('heading', { name: 'Fazer a minha versão' })).toBeVisible();
      await expectNoProblems(page);
    });

    test('notificações', async ({ page }) => {
      await signIn(page, 'yasmin', '/notificacoes');
      await expect(page.getByRole('link', { name: /comentou em/ }).first()).toBeVisible();
      await expectNoProblems(page);
    });

    test('sala de voz', async ({ page }, { project }) => {
      const who = SPEAKERS[theme][project.name as 'computador' | 'celular'];
      await signIn(page, who, '/c/primeiro-emprego-dev/voz');
      const enter = page.getByRole('button', { name: 'Entrar na sala' });
      await expect(enter).toBeVisible();
      await expectNoProblems(page);

      await enter.click();
      await page.getByRole('button', { name: 'Desligar microfone' }).click();
      await expect(page.getByRole('listitem').filter({ hasText: 'Você' })).toBeVisible();
      await expectNoProblems(page);

      await page.getByRole('link', { name: 'Primeiro emprego dev' }).first().click();
      await expect(
        page.getByRole('complementary', { name: 'Sala de voz em andamento' }),
      ).toBeVisible();
      await expectNoProblems(page);
    });

    test('excluir a conta', async ({ page }) => {
      await signIn(page, 'helena', '/conta/excluir');
      await expect(page.getByText(/passa para/).first()).toBeVisible();
      await expectNoProblems(page);
    });

    test('conta e moderação', async ({ page }) => {
      await signIn(page, 'demo', '/conta');
      await expectNoProblems(page);
      await page.goto('/c/padaria/moderacao');
      await expectNoProblems(page);
      await page.goto('/c/padaria/editar');
      await expectNoProblems(page);
    });
  });
}
