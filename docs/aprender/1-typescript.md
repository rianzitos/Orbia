# 1. TypeScript

TypeScript é JavaScript com tipos. Os tipos somem quando o código vai para o navegador: servem para o editor e o compilador acharem erros **antes** de alguém usar o site.

## O básico em uma tela

```ts
const title: string = 'Oi';          // o tipo depois dos dois-pontos
const total = 3;                      // sem anotar: ele deduz que é number

interface Point {                     // o formato de um objeto
  x: number;
  y: number;
}

function plural(count: number, one: string, many = `${one}s`): string { ... }
//              ^ parâmetros tipados          ^ valor padrão     ^ o que devolve
```

Regra prática que o projeto segue: **anote parâmetros de função e o que ela devolve; deixe o resto ser deduzido.**

## Tipos que vêm do banco

📄 `src/app/core/models.ts`

Escrever à mão um tipo `Profile` com as mesmas colunas da tabela seria pedir para os dois divergirem um dia. Aqui o caminho é outro: um comando lê o banco e gera `database.types.ts`, e o resto do código **deriva** dele.

```ts
type Tables = Database['public']['Tables'];

export type Profile = Tables['profiles']['Row'];
```

Os colchetes funcionam como em um objeto, só que em tipos: "pegue o tipo que está na chave `profiles`, dentro de `Tables`".

O ganho aparece quando o banco muda. Renomeie uma coluna numa migration, rode `npm run db:types`, e o TypeScript sublinha cada lugar do código que ficou para trás.

## Montar tipos a partir de outros

Quem aparece ao lado de um comentário não precisa do perfil inteiro:

```ts
export type Person = Pick<Profile, 'username' | 'display_name' | 'avatar_path'>;
```

`Pick` escolhe campos. Seus parentes, todos usados aqui:

| Utilitário | O que faz | Onde ver |
| --- | --- | --- |
| `Pick<T, 'a' \| 'b'>` | Só esses campos | `models.ts`, `Person` |
| `Omit<T, 'a'>` | Todos menos esse | `comments.ts`, `PostComment` |
| `Partial<T>` | Todos viram opcionais | `tier-draft.ts`, `editTier` |
| `Record<K, V>` | Objeto com chaves K e valores V | `errors.ts`, `AUTH_MESSAGES` |
| `NonNullable<T>` | Tira `null` e `undefined` | `errors.ts`, `unwrap` |

Eles se combinam. Em `tier-draft.ts`:

```ts
editTier(tierId: string, changes: Partial<Pick<DraftTier, 'label' | 'color_key'>>): void
```

Leia de dentro para fora: pegue só `label` e `color_key`, e deixe os dois opcionais. Resultado: dá para mudar o nome, a cor ou ambos, e **não compila** se alguém tentar mudar o `id`.

## Uniões: só estes valores

```ts
export type FeedSort = 'hot' | 'recent';
export type Vote = -1 | 0 | 1;
```

`Vote` não é "um número". É um destes três. Escreva `posts.vote(id, 5)` e o editor reclama na hora. Uma união vale mais que um comentário dizendo "use apenas -1, 0 ou 1", porque comentário ninguém confere.

Em `feed-store.ts`, a mesma ideia organiza a tela:

```ts
type Status = 'loading' | 'loading-more' | 'ready' | 'error';
```

Compare com três variáveis `isLoading`, `isError`, `isReady`. Com elas daria para ter `isLoading` e `isError` verdadeiros juntos, o que não faz sentido. Com a união, estado impossível nem existe.

## `unknown`: não sei o que é, então vou verificar

📄 `src/app/core/errors.ts`

O que chega num `catch`? Pode ser um erro do Supabase, uma falha de rede, qualquer coisa. Há dois jeitos de tipar isso:

- `any`: "confie em mim". O TypeScript para de ajudar.
- `unknown`: "não sei". O TypeScript **não deixa usar** até você verificar.

```ts
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;               // daqui para dentro, ele sabe que é AppError
  }
  ...
}
```

Isso se chama **narrowing** (estreitamento): cada `if` diminui as possibilidades, e o TypeScript acompanha. Funciona com `instanceof`, `typeof`, `=== null` e `in`:

```ts
if (typeof value === 'object' && value !== null && key in value) {
```

O projeto inteiro não usa `any` nenhuma vez. O lint proíbe.

## Genéricos: o tipo como parâmetro

O Supabase não lança exceção. Ele devolve `{ data, error }` e espera que você confira. Esquecer essa conferência é um erro clássico, então uma função cuida disso:

```ts
export function unwrap<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) {
    throw toAppError(result.error);
  }
  return result.data as NonNullable<T>;
}
```

O `<T>` é um buraco que se preenche sozinho no uso. Passe um resultado com `Community[]` e ela devolve `Community[]`. Passe um `Profile` e devolve `Profile`. Uma função, todos os tipos, sem perder informação.

Quem usa escreve só:

```ts
return unwrap(await this.db.from('communities').select('*').eq('slug', slug).single());
```

O `as` na última linha merece atenção. Ele é uma afirmação: "confie em mim, aqui não é nulo". Use pouco, e só quando você sabe algo que o compilador não tem como saber. Aqui sabemos: sem erro, o dado veio.

## Avançado: percorrer as chaves de um tipo

Esta é a parte mais difícil do arquivo `models.ts`. Pode pular na primeira leitura.

**O problema.** O Postgres não informa quais colunas de uma *view* podem ser nulas. O gerador, por segurança, marca todas como `| null`. Daí `post.title` viraria `string | null`, e cada uso pediria uma verificação inútil.

**A solução.** Um tipo que passa por todas as chaves e corrige cada uma:

```ts
type KnownNulls<T, Nullable extends keyof T> = {
  [K in keyof T]: K extends Nullable ? T[K] : NonNullable<T[K]>;
};
```

- `keyof T`: a união dos nomes dos campos.
- `[K in keyof T]`: "para cada campo K", como um `for`, mas em tipos.
- `K extends Nullable ? A : B`: um `if`. Se K está na lista dos que podem ser nulos, fica como está; senão, tira o nulo.

Em português: "todos os campos são garantidos, menos estes que eu listei".

## Detalhes que aparecem o tempo todo

| Escrita | Significa |
| --- | --- |
| `import type { Tier }` | Importa só o tipo; não vira código no navegador |
| `a?.b` | Se `a` for nulo, para e devolve `undefined` |
| `a ?? b` | Usa `b` só se `a` for `null` ou `undefined` (0 e '' continuam valendo) |
| `a ??= b` | Guarda `b` em `a` se ele estiver vazio |
| `{ ...item, label: 'x' }` | Cópia do objeto com um campo trocado |
| `readonly x` | Não pode ser trocado depois de criado |
| `private` / `protected` | Só a classe usa / a classe e o template usam |
| `as const` | Trata os valores como fixos, não como "um texto qualquer" |
| `x satisfies T` | Confere se `x` cumpre `T` sem perder os detalhes de `x`. Veja `SORT_COLUMN` em `posts.ts` |

## Fazer sozinho

1. Abra `core/models.ts`, crie `type Test = FeedPost['tiers']` e passe o mouse por cima. O que aparece?
2. Em `posts.ts`, troque `applyVote(tally: VoteTally, next: Vote)` para receber `next: number`. Onde o TypeScript reclama, e por quê?
3. Escreva uma função `firstOf<T>(list: T[]): T | undefined` que devolve o primeiro item. Depois chame com uma lista de textos e uma de números e veja o tipo que sai.

**Para ir além:** o [Handbook oficial](https://www.typescriptlang.org/docs/handbook/intro.html), capítulos *Everyday Types*, *Narrowing* e *Generics*, nesta ordem.

Próximo: [Angular](2-angular.md)
