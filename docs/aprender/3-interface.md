# 3. Interface

Como a identidade visual virou código: cores, o disco, a tier list e o cuidado para todo mundo conseguir usar.

## Tailwind e as cores da marca

📄 `src/styles.css`

Tailwind é um conjunto de classes pequenas, cada uma com um trabalho:

```html
<p class="mt-1 text-sm text-soft">
```

`mt-1` é margem em cima, `text-sm` é o tamanho, `text-soft` é a cor secundária **da ORBIA**. Essa última não vem do Tailwind: foi criada em dois passos.

**Passo 1: dar nome às cores.** Uma variável por função, não por aparência. `--ink` é "cor do texto", não "preto", porque no tema escuro ela é quase branca:

```css
--page: light-dark(var(--cloud), var(--graphite));
--ink: light-dark(var(--navy), var(--cloud));
```

`light-dark(A, B)` é CSS puro e atual: usa A no tema claro e B no escuro. Cada cor é declarada uma vez, e nenhum componente precisa saber que existem dois temas.

**Passo 2: contar para o Tailwind.**

```css
@theme inline {
  --color-*: initial;          /* apaga as cores padrão dele */
  --color-ink: var(--ink);     /* cria text-ink, bg-ink, border-ink... */
}
```

Apagar as cores padrão foi de propósito. `text-blue-500` não funciona aqui, então ninguém foge da paleta sem querer.

### Classe do Tailwind ou CSS no componente?

- **Espaço, tamanho, alinhamento:** classes no HTML.
- **Desenho próprio** (o disco, o anel do voto): CSS no componente. Dez classes em sequência para um círculo giratório ninguém lê.
- **Peça que se repete** (`.btn`, `.input`): em `styles.css`.

## O disco: um número e uma conta

📄 `src/app/layouts/dial.ts` e `dial.css`

Parece complicado, mas todo o estado é **um número**: `position`, qual item está no centro. Se `position` é 2, o item 2 está no meio, o 3 está uma casa abaixo e o 1, uma acima. Essa distância se chama `offset`.

O TypeScript calcula o `offset` de cada item e entrega para o CSS:

```html
<li [style.--offset]="item.offset">
```

O CSS transforma distância em ângulo, e ângulo em posição:

```css
--angle: calc(var(--base) + var(--offset) * var(--turn));
transform: rotate(var(--angle)) translateX(var(--radius)) rotate(calc(var(--angle) * -1));
```

Leia a segunda linha como instruções para alguém parado no centro do disco:

1. **vire** para o ângulo do item;
2. **ande** até a borda;
3. **desvire**, para o texto não ficar inclinado.

Não tem seno nem cosseno. A rotação faz a conta.

No celular o mesmo código funciona com o disco em cima. Só mudam três variáveis: o centro, a direção e o sentido.

### Por que ele é infinito

Depois do último vem o primeiro, como em um relógio. O desafio: ir do item 9 para o 0 não pode girar nove casas para trás.

```ts
export function nearestTurn(from: number, index: number, count: number): number {
  return index + Math.round((from - index) / count) * count;
}
```

Com 10 itens, "0" e "10" são o mesmo lugar no aro. A função escolhe o número equivalente mais próximo de onde você está. De 9 para 0, ela responde 10: uma casa para a frente. Os testes em `dial.spec.ts` mostram três casos.

### Por que `@property`

O navegador não sabe animar uma variável CSS qualquer, porque para ele é só um texto. No fim de `styles.css`:

```css
@property --angle {
  syntax: '<angle>';
  ...
}
```

Isso declara que `--angle` é um ângulo. Aí a transição passa pelos valores do meio, e o item percorre a **curva**. Sem isso ele pularia.

## Símbolos gerados por código

📄 `src/app/shared/orbit-math.ts`, função `communityGlyph`

Cada comunidade precisa de um símbolo, sempre o mesmo, sem guardar nada. A receita:

1. `hash(slug)` transforma "padaria" num número. Mesmo texto, mesmo número.
2. `seeded(numero)` vira um sorteio **repetível**: com a mesma semente, sai a mesma sequência.
3. Os números sorteados viram ângulos de dois ou três arcos.

É a técnica por trás dos avatares automáticos do GitHub.

## O banner: um desenho feito de dados

📄 `src/app/shared/community-banner.ts` e `communityScene`, em `orbit-math.ts`

Sem imagem enviada, o banner é um `<svg>` em três camadas:

1. **As faixas.** Círculos com o mesmo centro, do maior para o menor. Só duas cores são declaradas; `color-mix()` calcula os passos entre elas.
2. **O símbolo.** O mesmo `communityGlyph` do disco, oito vezes maior.
3. **As pessoas.** Um ponto para cada participante, e o ciano é o seu.

O cuidado está na terceira. Os lugares são sorteados **todos de uma vez**, com o endereço da comunidade como semente, e quem entra ocupa o próximo da fila. Se cada visita sorteasse de novo, ou se o sorteio dependesse do total de pessoas, os pontos pulariam de lugar sempre que alguém entrasse.

Repare também no `(error)` da imagem. Se o arquivo enviado sumir do servidor, o desenho volta no lugar, e ninguém vê um ícone de imagem quebrada.

### Cores que um teste confere

📄 `community-colors.ts` e `community-colors.spec.ts`

Cada comunidade tem uma de oito cores, e o texto branco precisa ser legível em cima de todas. Olhar uma vez não basta: amanhã alguém ajusta um tom. O teste faz a conta de contraste de cada uma e falha se alguma ficar abaixo do mínimo.

## Tier list em órbita

📄 `layoutOrbit`, no mesmo arquivo

Meias-órbitas com o centro na borda esquerda. O problema difícil foi não deixar dois nomes se sobreporem.

A primeira ideia seria espaçar os itens por ângulo igual. Fica bonito com bolinhas, mas perto do topo da curva os nomes ficam na mesma altura e se atropelam. A solução foi espaçar por **altura** igual e depois descobrir onde a curva passa naquela altura, com Pitágoras:

```ts
const x = Math.sqrt(Math.max(radius ** 2 - y ** 2, 0));
```

O teste "nunca deixa dois nomes do mesmo anel mais próximos que uma linha" garante isso para sempre.

## Arrastar e soltar com o CDK

📄 `src/app/features/tier-lists/tier-dropzone.ts`

O Angular CDK dá o **comportamento** (arrastar, abrir menu, prender o foco num diálogo) e nenhuma aparência. A cara é toda nossa.

```html
<div cdkDropListGroup>                                   <!-- todas as listas se conversam -->
  <ul cdkDropList (cdkDropListDropped)="dropped($event)">  <!-- aqui dá para soltar -->
    <li cdkDrag [cdkDragData]="item.id">                   <!-- isto dá para arrastar -->
```

Ao soltar, o CDK avisa. Quem muda os dados somos nós, em `tier-draft.ts`, uma classe que não conhece a tela. Ela recebe "mova este item para lá" e devolve um estado novo. Por isso dá para testar cada regra dela sem abrir um navegador.

### Soltar arquivos do computador

📄 `filesDropped`, em `tier-editor.ts`

Arrastar um item dentro da página é com o CDK. Arrastar um **arquivo** para dentro dela é outra coisa: são os eventos `dragover` e `drop` do navegador. Duas pegadinhas:

- Sem `preventDefault()` no `dragover`, o navegador não deixa soltar.
- Se a pessoa erra o alvo, o navegador abre a imagem no lugar do site e o rascunho some. Por isso o editor escuta o documento inteiro, e não só a caixa.

As imagens sobem por uma fila atendida por três ao mesmo tempo. Uma de cada vez seria lento; sessenta juntas travariam um celular.

### A tier list vira um arquivo

📄 `src/app/features/tier-lists/tier-image.ts`

O botão "Baixar imagem" desenha num `<canvas>`, que é uma folha em branco: não existe CSS, `flex` nem quebra de linha. `wrapText` e `flow` fazem essas duas contas. São funções puras e recebem a régua de texto como parâmetro, então o teste usa uma régua de mentira em que toda letra mede 10.

Uma pegadinha: se a capa viesse de outro site sem permissão, o navegador "sujaria" o canvas e não deixaria salvar. Por isso a imagem é baixada com `fetch` antes de ser desenhada, e a que falha sai com o nome escrito.

### Estado novo, não estado alterado

```ts
return [...others.slice(0, at), item, ...others.slice(at)];
```

Em vez de mexer na lista, cria outra. Dois ganhos: o signal percebe que mudou, e saber se a pessoa mexeu em algo vira uma comparação simples: `this.state() !== this.pristine`.

### Quem não arrasta

Arrastar exige mouse ou dedo firme. Então **clicar em um item abre um menu** com "Mover para S", "Mover para A" e o resto. Funciona com Enter e setas, com leitor de tela e é melhor até para quem está no celular. Depois de mover, o foco acompanha o item e o `LiveAnnouncer` fala o que aconteceu.

## Acessibilidade: o que olhar

| Cuidado | Onde ver |
| --- | --- |
| Botão só com ícone tem `aria-label` | `vote-ring.ts` |
| Botão liga/desliga usa `aria-pressed` | `vote-ring.ts`, `tier-list-view.ts` |
| Todo campo tem `<label>` | Qualquer formulário |
| Erro é ligado ao campo e escrito em texto, não só em cor | `sign-up-page.ts` |
| O foco do teclado sempre aparece | `:focus-visible` em `styles.css` |
| "Pular para o conteúdo" na primeira tecla Tab | `app.ts` |
| Quem pede menos movimento é atendido | `prefers-reduced-motion` em `styles.css` |
| Contraste de 4,5:1 em texto comum | `--action`, em `styles.css` |

Sobre o último: branco sobre o violeta da marca (`#6366f1`) dá 4,46. Perto, mas não passa. Os botões usam um tom logo abaixo, e a cor original ficou para áreas grandes, como o disco. **Seguir a marca e ser legível cabem juntos.**

## Segurança no texto dos outros

📄 `src/app/shared/markdown-text.ts`

Markdown aceita HTML. Se alguém publicar `<img src=x onerror="roubaSessao()">` e o site mostrar como veio, o código roda no navegador de quem ler. O nome disso é **XSS**.

A defesa é uma lista do que **pode** (parágrafo, negrito, link, lista, tabela). O resto some. O contrário, listar o que não pode, falha no dia em que aparece um truque novo.

## Fazer sozinho

1. Em `dial.css`, mude `--turn` de `8.4deg` para `14deg`. O que muda? E `--radius`?
2. Crie uma cor `--gold` com versões clara e escura, conte para o Tailwind e use em algum lugar.
3. Desligue o mouse e monte uma tier list inteira só com o teclado.
4. Em `orbit-math.ts`, troque os limites de `outerSweep` e veja todos os símbolos mudarem.
5. Crie uma nona cor de comunidade. Comece pelo banco, com uma migration nova (`alter type ... add value`), rode `npm run db:types` e veja o TypeScript apontar sozinho o que falta. Por que ele sabe?

**Para ir além:** [documentação do Tailwind](https://tailwindcss.com/docs), [Angular CDK](https://material.angular.dev/cdk/categories) e o [guia de padrões ARIA](https://www.w3.org/WAI/ARIA/apg/patterns/).

Próximo: [Supabase e SQL](4-supabase.md)
