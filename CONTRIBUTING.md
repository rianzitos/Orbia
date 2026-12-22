# Como contribuir

Toda ajuda vale: código, texto, tradução, relato de problema.

## Relatar um problema ou sugerir algo

Abra uma [issue](https://github.com/rianzitos/Orbia/issues/new/choose). Para falha de segurança, não abra issue pública: use a aba **Security** do repositório, em "Report a vulnerability".

## Mudar o código

1. Prepare o ambiente com [docs/INSTALACAO.md](docs/INSTALACAO.md).
2. Crie um branch a partir de `main` com um nome que diga o assunto, como `corrige-voto-no-celular`.
3. Faça a mudança. Se ela muda um comportamento, mude ou crie um teste.
4. Confira:

   ```bash
   npm run lint
   ```

   ```bash
   npm test
   ```

5. Abra o pull request contando o que muda para quem usa.

## Combinados do código

- **Nomes em inglês, comentários em português.** O comentário explica o motivo; o código já diz o que faz.
- **Regra que protege dados mora no banco.** O site pode esconder um botão, mas quem impede é a política.
- **Mudou o banco? Migration nova.** Nunca edite uma que já foi aplicada. Crie com `npx supabase migration new nome-da-mudanca`, teste em `supabase/tests` e rode `npm run db:types`.
- **Mudou a tela? Confira** no celular, no tema escuro e só com o teclado.
- **Cor só por variável** (`var(--ink)`, `text-soft`). Valor solto quebra um dos temas.
- **Um assunto por pull request.** Fica mais fácil revisar e mais fácil desfazer.

## Mensagens de commit

Em português, começando pelo que o commit faz: "Corrige o voto que voltava sozinho no celular". Se o motivo não for óbvio, explique no corpo.
