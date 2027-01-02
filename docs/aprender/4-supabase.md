# 4. Supabase e SQL

O Supabase é um PostgreSQL com serviços em volta: login, arquivos e uma API gerada a partir das tabelas. Não há um back-end nosso. O navegador conversa direto com o banco.

Isso assusta, e deveria. Se o navegador fala com o banco, o que impede alguém de apagar tudo? **A resposta é este capítulo.**

## As migrations, na ordem

📁 `supabase/migrations`

Uma migration é um arquivo SQL que leva o banco de um estado ao seguinte. O histórico fica no Git, e qualquer pessoa recria o banco idêntico.

| Arquivo | Responde |
| --- | --- |
| `0100_schema` | Quais dados existem e que formato têm? |
| `0200_triggers` | O que acontece junto com uma escrita? |
| `0300_policies` | Quem pode o quê? |
| `0400_api` | Que consultas e ações o site usa? |
| `0500_storage` | Quem pode enviar e apagar arquivos? |
| `20270101000100_tier_list_versions` | De onde veio uma versão, e quem pode copiar as imagens? |
| `20270102000100_notifications` | O que aconteceu com o que é meu? |
| `20270102000200_delete_account` | O que fica quando alguém vai embora? |
| `20270102000300_voice_room` | Quem entra na sala de voz, e como dois navegadores se acham? |
| `20270102000400_missing_profiles` | E se a conta existir, mas o perfil não? |
| `20270102000500_community_look` | Que cor e que imagens tem uma comunidade, e quem pode mudar? |

Depois de aplicada, uma migration não se edita. Mudou de ideia? Migration nova. A `tier_list_versions` é um exemplo: ela acrescenta uma coluna, refaz a view do feed e troca uma função, sem tocar nos arquivos de cima.

## Tabelas que se defendem

📄 `0100_schema.sql`

```sql
create table public.votes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  primary key (post_id, user_id)
);
```

Leia as regras embutidas:

- `references`: não existe voto em publicação que não existe.
- `on delete cascade`: apagou a publicação, os votos vão junto.
- `check`: só -1 ou 1.
- `primary key (post_id, user_id)`: **a dupla** é única. É isso, e não um `if` no site, que impede alguém de votar duas vezes. Mesmo com dois cliques no mesmo milésimo, o segundo é recusado.

O formulário também valida. Ele serve à pessoa, avisando na hora. O banco serve aos dados, e não confia em ninguém.

## Permissões: duas portas

📄 `0300_policies.sql`

Existem dois papéis: `anon` (visitante) e `authenticated` (quem entrou). Para uma operação passar, precisa atravessar duas portas.

**Porta 1, GRANT: quais comandos e quais colunas.**

```sql
grant update (title, body, image_alt) on public.posts to authenticated;
```

`up_count` não está na lista. Mandar `{ up_count: 9999 }` pela API nem chega a ser avaliado: o banco recusa a coluna.

**Porta 2, POLICY: quais linhas.** É a famosa RLS, *Row Level Security*.

```sql
create policy "quem publicou edita" on public.posts
  for update to authenticated
  using (author_id = (select auth.uid()) and removed_at is null)
  with check (author_id = (select auth.uid()));
```

- `using`: quais linhas **existentes** você alcança. As outras são como se não existissem.
- `with check`: como a linha pode **ficar** depois. Sem ele, daria para passar a sua publicação para o nome de outra pessoa.

`auth.uid()` é quem está logado. Vem de dentro do token, que é assinado pelo servidor. Trocar o id no navegador estraga a assinatura.

Na prática, este código no site:

```ts
await db.from('posts').delete().eq('id', idDeOutraPessoa);
```

roda sem erro e apaga **zero** linhas. Por isso `posts.ts` termina com `.select('id').single()`: pede a linha de volta e, se não vier nenhuma, vira erro de verdade.

### A chave no site é um vazamento?

Não. Abra as ferramentas do navegador em qualquer site com Supabase e ela está lá. A chave *publishable* só diz "sou o site tal, visitante". O que ela pode fazer está nas duas portas acima. A chave *secret* é outra história: ela pula as duas. Por isso o `write-env.mjs` se recusa a rodar com ela.

## Triggers: o que acontece junto

📄 `0200_triggers.sql`

Um trigger é uma função que o banco dispara sozinho quando algo é escrito. Votou? O total da publicação muda na mesma operação:

```sql
create trigger vote_counts
  after insert or update of value or delete on public.votes
  for each row execute function private.sync_vote_counts();
```

Por que guardar a contagem, se dá para contar? Porque o feed mostra 12 publicações, e contar milhares de votos para cada uma, a cada abertura, sairia caro. É uma troca comum: **um pouco mais de trabalho ao escrever para ler muito mais rápido.** O nome disso é desnormalização.

E por que no banco, e não no site? Porque o site pode ser enganado, e porque dois votos ao mesmo tempo dariam conta errada: os dois leriam 10 e os dois gravariam 11.

### `security definer`

O trigger precisa mexer em `up_count`, coluna que a pessoa não pode tocar. `security definer` faz a função rodar com os poderes de quem a **criou**. É poderoso e perigoso, então todas seguem dois cuidados: `set search_path = ''` com nomes completos (para ninguém colocar uma função falsa no caminho) e o schema `private`, que a API não publica.

## Popularidade

Ordenar só por votos deixaria a mesma publicação no topo para sempre. Só por data, uma boa sumiria em minutos.

```
popularidade = log10(votos + metade dos comentários) + idade
```

- O **logaritmo** faz os primeiros votos valerem mais. Ir de 1 para 10 soma o mesmo que ir de 10 para 100.
- A **idade** dá um ponto a cada 12h30. Uma publicação nova com 10 votos empata com uma de 12h30 atrás com 100.

O valor fica salvo em `hot_rank`, com índice. Ordenar o feed vira ler um índice de cima para baixo.

## Funções: quando várias coisas precisam acontecer juntas

📄 `0400_api.sql`

Salvar uma tier list grava em três tabelas. Com três pedidos separados, a internet podia cair no meio e sobrar uma tier list sem itens. Dentro de uma função, é uma **transação**: tudo ou nada.

```ts
await this.db.rpc('save_tier_list', { p_id: ..., p_tiers: ... });
```

`rpc` chama uma função do banco como se fosse um endpoint.

### Pedir de novo sem repetir

A internet falha depois de gravar e antes de responder. O site acha que deu errado, a pessoa clica de novo e a publicação sai em dobro. Para evitar, o id nasce **no navegador**, um por rascunho. A segunda tentativa leva o mesmo id, e o banco percebe que já existe.

Isso se chama **idempotência**: repetir não muda o resultado. `cast_vote` segue a mesma ideia: ela recebe "meu voto é 1", e não "some 1".

## Páginas sem número

📄 `feed` em `src/app/features/posts/posts.ts`

O jeito comum é "pule 12, traga 12". Dois problemas: se alguém publicar enquanto você rola, uma publicação aparece duas vezes; e pular 10.000 linhas obriga o banco a ler as 10.000.

Aqui a pergunta é outra: "traga 12 que venham **depois desta**".

```sql
where hot_rank < X or (hot_rank = X and id < Y)
order by hot_rank desc, id desc
```

O `id` desempata quando duas têm o mesmo valor. É a **paginação por cursor**, e é o que os feeds grandes usam.

## Uma view para o feed

O feed precisa da publicação, do nome da comunidade, do autor, do meu voto e da tier list. Em vez de cinco pedidos por item, a view `feed_posts` entrega tudo pronto em um.

```sql
create view public.feed_posts with (security_invoker = true) as ...
```

Não esqueça do `security_invoker`. Sem ele, a view roda com os poderes do dono e **ignora a RLS**. É um dos furos mais comuns em projetos com Supabase.

## Busca

"Receitas" precisa achar "receita", e "varzea" precisa achar "várzea". O Postgres faz isso sem serviço extra: `to_tsvector('portuguese', ...)` reduz as palavras à raiz, `unaccent` tira os acentos e o `pg_trgm` acha pedaços, então "tecl" encontra "Teclado". Índices GIN deixam rápido.

## Arquivos

📄 `0500_storage.sql`

Cada pessoa só escreve na pasta com o próprio id: `<id>/<nome>.webp`. A política compara o começo do caminho com `auth.uid()`.

A exceção são o banner e o ícone das comunidades, em `20270102000500_community_look.sql`. Ali a pasta tem o id **da comunidade**, e a política pergunta se quem está enviando modera. Se a pasta fosse da pessoa, quem assumisse a moderação não conseguiria trocar um banner antigo.

Antes de enviar, `core/images.ts` redesenha a foto em um `<canvas>`. Ela fica menor, e os dados escondidos (inclusive a localização) somem no caminho.

## Sala de voz: dois navegadores se achando

📄 `20270102000300_voice_room.sql`, `features/voice/voice-call.ts`

A voz vai direto de um navegador para o outro, com **WebRTC**. Mas um navegador não sabe o endereço do outro, e alguém precisa apresentar os dois. Esse é o papel do banco:

```
Ana entra             enter_voice()         o banco confere os 3 dias e dá um lugar a ela
Ana liga para Caio    send_voice_signal()   "sou eu, meu endereço é este"
o banco cutuca Caio   realtime.send()       "há novidade para você"
Caio busca            sync_voice()          recebe o bilhete, e o banco o apaga
Caio responde         send_voice_signal()   "achei você, o meu é este"
                                            daqui em diante, a voz não passa mais pelo banco
```

Como Ana descobre o próprio endereço? Atrás do roteador de casa, o computador só conhece o endereço de dentro. Um servidor **STUN** responde "visto de fora, você é este".

E se os dois ligassem ao mesmo tempo, um para o outro? As ligações se atropelariam. Por isso cada lugar tem um número que só cresce, e **quem chegou por último liga**. Os dois fazem a mesma conta e chegam à mesma resposta, sem precisar combinar.

Repare no que `send_voice_signal` **não** confia: o navegador diz para quem é o bilhete, mas quem escreve o remetente é o banco. Senão, daria para ligar em nome de outra pessoa.

### Uma lista em vez de muitos eventos

"Entrou", "saiu", "caiu", "foi tirado", "fechou a aba". Tratar cada um separado deixa buracos: e se o aviso de "saiu" se perder? Em vez disso, `sync_voice()` devolve sempre **a lista inteira de quem está**, e `update()` compara com a que tinha. Está na lista e não está ligado? Liga. Saiu dela? Desliga. Um aviso perdido se conserta na volta seguinte.

## Experimente quebrar

Com o site aberto e logado, abra o console do navegador (F12). Pegue a URL e a chave do `.env` e o token em *Application > Local Storage*, no item que começa com `sb-`:

```js
await fetch('SUA_URL/rest/v1/posts?id=eq.ID_DE_OUTRA_PESSOA', {
  method: 'PATCH',
  headers: { apikey: 'SUA_CHAVE', Authorization: 'Bearer SEU_TOKEN',
             'Content-Type': 'application/json', Prefer: 'return=representation' },
  body: JSON.stringify({ title: 'Invadi' }),
}).then((r) => r.json());
```

Volta `[]`: nenhuma linha alterada. Agora troque o corpo por `{ up_count: 9999 }` e leia o erro. Mostrar isso ao vivo impressiona mais que qualquer explicação.

## Fazer sozinho

1. No Studio, rode `select title, up_count, down_count, hot_rank from posts order by hot_rank desc`. Explique a ordem.
2. Crie a tabela `saved_posts` (publicações salvas) numa migration nova: `npx supabase migration new publicacoes-salvas`. Que chave primária impede salvar duas vezes? Que políticas ela precisa?
3. Escreva os testes dela em `supabase/tests`, incluindo "não vejo o que outra pessoa salvou".

**Para ir além:** [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) na documentação do Supabase, o [tutorial do PostgreSQL](https://www.postgresql.org/docs/current/tutorial.html) e o site [Use The Index, Luke](https://use-the-index-luke.com/), sobre índices.

Próximo: [Testes](5-testes.md)
