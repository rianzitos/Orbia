# Guia de aprendizado

Este guia explica as tecnologias da ORBIA usando o código da ORBIA. A ideia é você sair capaz de três coisas: entender o que cada parte faz, explicar por que ela é assim e escrever algo parecido sem ajuda.

| | Assunto | Você vai entender |
| --- | --- | --- |
| 1 | [TypeScript](1-typescript.md) | Tipos que vêm do banco, uniões, `unknown`, genéricos, tipos utilitários |
| 2 | [Angular](2-angular.md) | Componentes, signals, `resource`, rotas, formulários, injeção de dependência |
| 3 | [Interface](3-interface.md) | Tailwind com as cores da marca, a conta do disco, arrastar e soltar, acessibilidade |
| 4 | [Supabase e SQL](4-supabase.md) | Tabelas, permissões por linha, triggers, funções, paginação |
| 5 | [Testes](5-testes.md) | O que testar em cada nível e como |
| 6 | [Praticar e explicar](6-praticar.md) | Exercícios em ordem de dificuldade e perguntas de entrevista |

## Como usar

**Leia com o código aberto.** Cada seção cita o arquivo. Abra, ache o trecho e leia o que está em volta.

**Quebre as coisas.** Mude uma linha, veja o que acontece, desfaça com `git restore arquivo`. É o jeito mais rápido de descobrir para que ela servia.

**Explique em voz alta.** Se travar no meio de uma frase, é ali que falta entender. Volte e releia só aquilo.

**Não decore.** Ninguém decora a documentação do Angular. O que vale é saber que a ferramenta existe, que problema ela resolve e onde procurar.

## Primeiro, o mapa

Siga o que acontece quando alguém clica em "Votar a favor":

```
vote-ring.ts        a pessoa clica; a tela já mostra o voto novo
   │
posts.ts            chama a função cast_vote do banco
   │
supabase-js         manda um POST para /rest/v1/rpc/cast_vote, com o token de quem está logado
   │
0400_api.sql        cast_vote grava em "votes"
   │
0300_policies.sql   a política confere: esse voto é seu? a publicação está no ar?
   │
0200_triggers.sql   um trigger atualiza up_count na publicação
   │
vote-ring.ts        recebe a contagem oficial e corrige a tela, se for diferente
```

Quase tudo no projeto segue esse desenho: **componente → serviço → Supabase → regras do banco → de volta**. Se você entende este caminho, entende a arquitetura.

Um detalhe que muda tudo: não existe um servidor escrito por nós no meio. O navegador fala direto com o banco, por uma API que o Supabase gera. Por isso as regras de segurança estão em SQL, e não em TypeScript. O capítulo 4 trata disso.

## O tempo que leva

Um capítulo por dia, com os exercícios, dá uma semana. Se só puder ler um antes de uma entrevista, leia o 4: é o que mais diferencia este projeto de um CRUD comum.
