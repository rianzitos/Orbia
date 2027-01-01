# 2. Angular

Angular é um framework: ele traz pronto o jeito de criar telas, navegar entre elas, validar formulários e organizar o código. Se você já viu tutorial antigo com `NgModule`, `*ngIf` e `ngOnInit`, vai estranhar este projeto. Ele usa o Angular atual, que mudou muito.

| Antes | Agora, e aqui |
| --- | --- |
| `NgModule` | Componente importa direto o que usa |
| `*ngIf`, `*ngFor` | `@if`, `@for`, `@switch` |
| `@Input()`, `@Output()` | `input()`, `output()` |
| `constructor(private x: X)` | `inject(X)` |
| Variável comum + zone.js | Signals, sem zone.js |
| `@Injectable({ providedIn: 'root' })` | `@Service()` |

## Componente: um pedaço de tela com nome

📄 `src/app/features/feed/sort-tabs.ts` é um dos menores. Vale abrir inteiro.

```ts
@Component({
  selector: 'app-sort-tabs',     // como ele é chamado no HTML: <app-sort-tabs />
  imports: [RouterLink],         // o que o template dele usa
  template: `...`,               // o HTML
  styles: `...`,                 // CSS que só vale aqui dentro
})
export class SortTabs {
  readonly sort = input.required<FeedSort>();   // o que ele recebe de fora
}
```

Os dados descem por `input()` e os avisos sobem por `output()`:

```html
<app-post-entry [post]="post" (removed)="feed.drop(post.id)" />
```

`[colchetes]` entregam um valor. `(parênteses)` escutam um evento. O filho avisa "fui removido"; quem decide o que fazer é o pai.

## Signals: valores que avisam quando mudam

É a ideia mais importante do capítulo. Um signal é uma caixa com um valor. Quem **lê** a caixa fica inscrito nela, sem pedir. Quando o valor muda, só quem leu é atualizado.

Há quatro peças:

### `signal`: a caixa

```ts
protected readonly busy = signal(false);

this.busy();           // lê (com parênteses)
this.busy.set(true);   // troca
this.turn.update((n) => n + 1);   // troca a partir do valor atual
```

### `computed`: um valor calculado a partir de outros

📄 `src/app/features/posts/vote-ring.ts`

```ts
protected readonly total = computed(() => this.tally().up + this.tally().down);
protected readonly share = computed(() => (this.total() ? this.tally().up / this.total() : 0));
```

Ninguém precisa lembrar de atualizar `total` depois de um voto. Ele se refaz quando `tally` muda, e só se alguém estiver usando. **Regra: se dá para calcular, não guarde.** Dois valores guardados que dependem um do outro acabam discordando.

### `linkedSignal`: calculado, mas editável

O voto começa com o que veio do banco, mas precisa mudar na hora do clique:

```ts
protected readonly tally = linkedSignal<VoteTally>(() => ({
  up: this.post().up_count,
  down: this.post().down_count,
  mine: this.post().my_vote as Vote,
}));
```

Com `computed` não daria para escrever nele. Com `signal` ele não acompanharia uma publicação nova. O `linkedSignal` faz os dois: aceita `.set()`, e se `post` mudar, recomeça.

### `effect`: fazer algo fora do mundo dos signals

📄 `src/app/features/feed/feed-list.ts`

```ts
effect(() => void this.feed.open(this.query()));
```

"Toda vez que o filtro mudar, busque de novo." Use com moderação: se o objetivo é calcular um valor, o certo é `computed`.

**Um erro real deste projeto.** A página de edição tinha este efeito:

```ts
effect(() => {
  if (this.existing.hasValue()) {
    this.tierList.load(post.tiers ?? [], post.pool);   // parecia inofensivo
  }
});
```

Só que `load` *lê* o rascunho por dentro. Então o efeito se inscreveu no rascunho. A pessoa movia um item, o rascunho mudava, o efeito rodava de novo e desfazia a mudança. A correção foi dizer "leia, mas não se inscreva":

```ts
untracked(() => this.tierList.load(post.tiers ?? [], post.pool));
```

Quem achou foi o teste de ponta a ponta. É uma ótima história para contar em entrevista.

## Buscar dados: `resource`

📄 `src/app/features/posts/post-page.ts`

```ts
protected readonly post = resource({
  params: () => ({ id: this.id(), viewer: this.session.userId() }),
  loader: ({ params }) => this.posts.byId(params.id),
});
```

Leia assim: "os parâmetros são estes signals; quando algum mudar, carregue de novo". No template, as três situações possíveis:

```html
@if (post.error()) {
  <app-notice heading="A publicação não carregou" ... />
} @else if (post.value(); as data) {
  <h1>{{ data.title }}</h1>
} @else {
  <app-loader label="Carregando publicação" />
}
```

Três detalhes que valem uma conversa:

- Se `params` devolve `undefined`, o `loader` não roda. É assim que a página espera saber a comunidade antes de buscá-la.
- `userId` está nos parâmetros porque "meu voto" depende de quem está logado. Entrou na conta? A publicação recarrega sozinha.
- Leia `hasValue()` antes de `value()`: com erro, `value()` lança exceção.

O feed não usa `resource`, porque ele **soma** páginas em vez de trocar o valor. Para isso existe o `FeedStore`, logo abaixo.

## Serviços e injeção de dependência

Um serviço é uma classe com trabalho que não é de tela. `Posts` conversa com a tabela de publicações, `Session` sabe quem está logado.

```ts
@Service()
export class Posts {
  private readonly db = inject(SUPABASE);
```

Quem precisa não cria com `new`. **Pede**, com `inject(Posts)`, e o Angular entrega a mesma instância para todo mundo.

Por que não usar `new Posts()`? Porque aí ninguém consegue trocar. No teste do voto, trocamos o serviço de verdade por um falso em uma linha:

```ts
{ provide: Posts, useValue: { vote } }
```

O componente não sabe a diferença. Esse é o motivo de a injeção de dependência existir.

### Um serviço por lista, não um para todos

📄 `src/app/features/feed/feed-store.ts`

O feed inicial, a página da comunidade e o perfil têm, cada um, a sua lista. Se o `FeedStore` fosse global, uma apagaria a outra. Por isso ele usa `@Injectable()` (sem ser global) e cada lista declara:

```ts
providers: [FeedStore],
```

Agora cada `<app-feed-list>` tem o seu, que morre junto com ela.

### Resposta atrasada

Troque de "Populares" para "Recentes" bem rápido. Dois pedidos saem. E se o primeiro responder **depois** do segundo? A lista errada apareceria. O `FeedStore` cancela o pedido anterior:

```ts
this.request?.abort();
const request = (this.request = new AbortController());
```

Isso se chama *race condition* (condição de corrida). O voto resolve o mesmo problema de outro jeito, com um contador: só a resposta do último clique pode mexer na tela.

## Atualização otimista

Esperar o servidor para pintar o voto deixaria o site com cara de lento. Então:

```ts
const before = this.tally();
this.tally.set(applyVote(before, next));       // 1. muda já
try {
  const official = await this.posts.vote(this.post().id, next);
  this.tally.set(official);                     // 2. a contagem do banco vale mais
} catch (error) {
  this.tally.set(before);                       // 3. deu errado: volta e avisa
  this.toasts.error(error);
}
```

(No arquivo há também a conferência do último clique.) O passo 3 é o que muita gente esquece. Otimismo sem volta vira mentira.

## Rotas

📄 `src/app/app.routes.ts`

```ts
{
  path: 'p/:id',
  loadComponent: () => import('./features/posts/post-page').then((m) => m.PostPage),
}
```

`loadComponent` baixa o código da página só quando alguém a abre. Quem lê o feed não carrega o editor de tier list.

Com `withComponentInputBinding()`, o `:id` da URL e os `?parâmetros` chegam como `input()`:

```ts
readonly id = input.required<string>();   // de /p/:id
readonly ordem = input<string>();          // de ?ordem=recentes
```

A ordenação do feed mora na URL, e não numa variável. Por isso dá para mandar o link, atualizar a página e usar o botão "voltar". **Se a pessoa esperaria encontrar aquilo ao recarregar, o lugar é a URL.**

### Guards: porteiros de rota

📄 `src/app/core/guards.ts`

`requireAccount` manda quem não entrou para o login e guarda o destino. `keepDraft` pergunta antes de jogar fora um texto pela metade.

Leia o comentário no topo do arquivo: guard melhora a navegação, **não protege dado**. Qualquer pessoa altera o JavaScript no próprio navegador. A proteção está no banco.

## Formulários

📄 `src/app/features/auth/sign-up-page.ts`

O projeto usa Reactive Forms: o formulário é um objeto no TypeScript, e o HTML só se liga a ele.

```ts
protected readonly form = inject(FormBuilder).nonNullable.group({
  email: ['', [Validators.required, Validators.email]],
  username: ['', [Validators.required, usernamePattern], usernameFree(inject(Profiles))],
});
```

São três posições: valor inicial, validadores que respondem na hora e validador que pergunta ao servidor.

### Um validador é só uma função

Recebe o campo, devolve `null` (certo) ou um objeto dizendo o que está errado. Veja `shared/validators.ts`. Os textos também ficam lá: o componente só pergunta `fieldError(control)`.

### O validador que consulta o banco, e o RxJS

📄 `src/app/features/profile/username-free.ts`

```ts
timer(400).pipe(
  switchMap(() => from(profiles.isUsernameFree(control.value))),
  map((isFree) => (isFree ? null : { taken: true })),
  catchError(() => of(null)),
);
```

RxJS trata coisas que acontecem ao longo do tempo, passando por uma sequência de etapas:

1. `timer(400)`: espera 0,4 s. Se a pessoa digitar de novo, o Angular cancela e recomeça.
2. `switchMap`: troca a espera pelo pedido ao banco.
3. `map`: traduz sim/não para o formato de validador.
4. `catchError`: sem internet, não acusa a pessoa de nada. O banco confere depois.

#### A armadilha do "pendente"

📄 `canSubmit`, em `shared/validators.ts`

Um formulário do Angular tem quatro estados, e não dois: válido, inválido, desligado e **pendente**. Enquanto o pedido ao banco não volta, ele fica pendente, mesmo que outro campo esteja errado. Então isto deixava criar a conta sem aceitar as regras, se a pessoa clicasse rápido:

```ts
if (this.form.invalid) return;   // pendente não é inválido: passa direto
```

A saída é esperar a resposta e só então perguntar se está **válido**. Quem achou o problema foi um teste de ponta a ponta, que preenche tudo mais rápido que uma pessoa.

Quase todo o resto do projeto usa signals. RxJS ficou onde é melhor: esperar, cancelar, combinar eventos.

## Sem zone.js

Por anos o Angular usou uma biblioteca que vigiava **tudo** (cliques, timers, pedidos) e, a cada coisa, conferia a página inteira. Com signals ele sabe exatamente o que mudou e atualiza só aquilo. Menos código para baixar e menos trabalho por clique. É o padrão nas versões atuais.

O preço: uma variável comum que muda não atualiza a tela. Tem que ser signal.

## Fazer sozinho

1. No `vote-ring.ts`, crie um `computed` chamado `isControversial`, verdadeiro quando há 4 votos ou mais e menos de 60% a favor. Mostre um texto quando for.
2. Crie a ordenação "Mais comentadas". Comece acrescentando `'discussed'` em `FeedSort`, no `models.ts`. O TypeScript aponta para `posts.ts`, onde falta dizer a coluna. Depois mexa em `sort-tabs.ts`: a opção nova e a leitura da URL.
3. Crie um componente `app-character-count` que recebe um texto e um limite por `input()` e mostra quantas letras faltam. Use no formulário de comentário.

**Para ir além:** o tutorial oficial em [angular.dev/tutorials](https://angular.dev/tutorials) e o guia de [signals](https://angular.dev/guide/signals). Depois procure *Signal Forms*, o sucessor dos Reactive Forms: migrar um formulário daqui é um ótimo próximo passo.

Próximo: [Interface](3-interface.md)
