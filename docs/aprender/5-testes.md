# 5. Testes

Teste automático é um programa que usa o seu programa e confere o resultado. Serve para mudar o código amanhã sem medo de quebrar o que funciona hoje.

## Quatro níveis

| Nível | Pergunta | Ferramenta | Onde |
| --- | --- | --- | --- |
| Unidade | Esta função faz a conta certa? | Vitest | `src/**/*.spec.ts` |
| Componente | Clicar neste botão muda a tela certo? | Vitest + Angular | `vote-ring.spec.ts` |
| Banco | A regra de permissão segura? | pgTAP | `supabase/tests/` |
| Ponta a ponta | Uma pessoa consegue usar o site? | Playwright | `e2e/` |

Quanto mais embaixo na tabela, mais realista e mais lento. Por isso há muitos dos primeiros e poucos dos últimos.

## Unidade: entrada, saída

📄 `src/app/features/posts/posts.spec.ts`

```ts
it('troca de lado mexendo nos dois totais', () => {
  expect(applyVote({ up: 3, down: 1, mine: 1 }, -1)).toEqual({ up: 2, down: 2, mine: -1 });
});
```

Lê-se como uma frase: "espero que trocar de lado dê isto". O nome do teste descreve o **comportamento**, não a função. Quando ele falhar, o nome já conta o que quebrou.

Fácil assim só porque `applyVote` é uma **função pura**: mesma entrada, mesma saída, sem tocar em mais nada. Boa parte do projeto foi separada pensando nisso. `orbit-math.ts` e `tier-draft.ts` não conhecem a tela. **Código difícil de testar costuma ser código misturado.**

## Escolher o que testar

Não é tudo. Pergunte: "se isto quebrar, alguém percebe antes de dar prejuízo?". Os melhores alvos:

- **As bordas.** Lista vazia, texto só com espaços, o item 61 de um limite de 60.
- **O caminho triste.** Sem internet, sem permissão, resposta atrasada.
- **O que já quebrou.** Corrigiu um erro? Escreva o teste que teria pego.

Um exemplo do segundo tipo, em `feed-store.spec.ts`:

```ts
it('ignora a resposta atrasada de um filtro que já mudou', async () => {
  let answerLate!: (value: FeedPage) => void;
  feed.mockReturnValueOnce(new Promise((resolve) => (answerLate = resolve)));
  feed.mockResolvedValueOnce(page(['certa']));

  const slow = store.open({ sort: 'hot' });      // pedido 1, que vai demorar
  await store.open({ sort: 'recent' });          // pedido 2, que responde logo
  answerLate(page(['atrasada']));                // agora o 1 responde
  await slow;

  expect(ids()).toEqual(['certa']);
});
```

Esse erro, na vida real, aparece uma vez a cada mil cliques. No teste, aparece sempre.

## Componente: com serviços falsos

📄 `src/app/features/posts/vote-ring.spec.ts`

O componente é montado de verdade, mas o serviço é de mentira. `vi.fn()` cria uma função que você controla:

```ts
vote.mockRejectedValue(new AppError('Sem conexão.', 'offline'));
up().click();
await fixture.whenStable();
expect(score()).toBe('3');   // voltou ao que era
```

Assim dá para testar "e se a internet cair no meio do voto?" sem derrubar a internet.

## Banco: a parte que mais importa aqui

📄 `supabase/tests/01_permissoes.test.sql`

As regras de segurança estão no banco, então é lá que precisam de teste. Cada arquivo cria pessoas, "entra" como cada uma e tenta fazer o que não devia:

```sql
select tests.login('bia');
select throws_ok(
  $$ select moderate_content('comment', '...', 'remove') $$,
  'PT403', null, 'participante não modera'
);
```

`throws_ok` passa quando dá erro. O mais importante sobre permissão é provar que o **não** funciona. Que o dono consegue editar todo mundo confere; que o vizinho não consegue, quase ninguém.

Tudo roda entre `begin` e `rollback`: no fim, o banco volta como se nada tivesse acontecido.

## Ponta a ponta: uma pessoa de mentira

📄 `e2e/jornada.spec.ts`

O Playwright abre um navegador e faz o que uma pessoa faria:

```ts
await page.getByLabel('Título').fill('Minha primeira volta');
await page.getByRole('button', { name: 'Publicar' }).click();
await expect(page.getByRole('heading', { name: 'Minha primeira volta' })).toBeVisible();
```

Repare em como ele acha as coisas: pelo **rótulo** e pelo **papel**, nunca por classe CSS. Dois ganhos. Mudar o visual não quebra o teste. E se o campo não tiver rótulo, o teste não acha, assim como um leitor de tela não acharia.

Para assistir, rode com o modo visual:

```bash
npx playwright test --ui
```

### Acessibilidade automática

📄 `e2e/acessibilidade.spec.ts` passa o axe em cada tela, nos dois temas. Ele mede contraste e acha campo sem rótulo. Encontra uma parte dos problemas, não todos. O resto é usar o site só com o teclado.

## Erros que os testes acharam neste projeto

1. **Editar tier list não salvava.** O efeito que carregava os dados rodava de novo a cada mudança. (Playwright; explicado no [capítulo 2](2-angular.md#effect-fazer-algo-fora-do-mundo-dos-signals))
2. **O botão "Publicar" não tinha nome no celular.** Lá ele é só um ícone, e faltava o `aria-label`. (Playwright)
3. **Texto claro demais.** A aba "Recentes" tinha contraste de 2,65, e o mínimo para aquele tamanho é 3. (axe)

4. **Quem não conseguia se ligar na sala de voz nunca ficava sabendo.** Cada nova tentativa zerava a contagem de espera. Apareceu ao proibir um dos navegadores de conectar, para imitar duas redes incompatíveis.
5. **O anel de quem fala às vezes não acendia.** O medidor escutava 10 milissegundos de cada 100 e perdia sons curtos. O teste da sala falhava de vez em quando, e a saída fácil era rodar de novo. Teste que falha "às vezes" quase sempre está contando alguma coisa. (Playwright)

Nenhum deles tinha sido notado olhando a tela.

## CI: os testes que rodam sozinhos

📄 `.github/workflows/ci.yml`

A cada pull request, o GitHub instala tudo do zero e roda lint, testes e build em um computador limpo. "Na minha máquina funciona" deixa de ser argumento.

## Fazer sozinho

1. Em `applyVote`, troque um `+` por `-` e rode `npm test`. Leia a mensagem com calma: ela mostra o esperado e o recebido.
2. Escreva um teste para `fitWithin` com uma imagem quadrada de 1600 por 1600.
3. Escreva um teste de ponta a ponta que cria uma comunidade com um endereço já usado e confere o aviso.
4. Antes de mudar qualquer coisa, escreva o teste. Veja falhar. Faça passar. Isso é TDD, e agora você já pode dizer que experimentou.

**Para ir além:** [Vitest](https://vitest.dev/guide/), [Playwright](https://playwright.dev/docs/intro) e [pgTAP](https://pgtap.org/).

Próximo: [Praticar e explicar](6-praticar.md)
