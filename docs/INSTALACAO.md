# Instalação

Do computador zerado até a ORBIA rodando. Os comandos funcionam no Windows (PowerShell), no macOS e no Linux. Reserve cerca de 30 minutos na primeira vez; boa parte é download.

1. [Instalar os programas](#1-instalar-os-programas)
2. [Baixar o projeto](#2-baixar-o-projeto)
3. [Criar o banco](#3-criar-o-banco): na nuvem (mais simples) ou no seu computador (com Docker)
4. [Abrir o site](#4-abrir-o-site)
5. [Rodar os testes](#5-rodar-os-testes)
6. [Colocar na internet](#6-colocar-na-internet)
7. [Quando algo dá errado](#7-quando-algo-dá-errado)

## 1. Instalar os programas

| Programa | Para quê | Onde |
| --- | --- | --- |
| Node.js, versão LTS | Roda o Angular, os testes e os comandos do projeto. Vem com o `npm` | [nodejs.org](https://nodejs.org) |
| Git | Baixa o código e guarda o histórico | [git-scm.com](https://git-scm.com) |
| VS Code | Editor | [code.visualstudio.com](https://code.visualstudio.com) |
| Docker Desktop | **Só** se você escolher o banco no seu computador | [docker.com](https://www.docker.com/products/docker-desktop/) |

No Windows dá para instalar pelo terminal:

```bash
winget install OpenJS.NodeJS.LTS
```

```bash
winget install Git.Git
```

```bash
winget install Microsoft.VisualStudioCode
```

Feche e abra o terminal. Confira:

```bash
node --version
```

Precisa aparecer `v24.15.0` ou mais novo (a linha 22 também serve, a partir da `v22.22.3`).

Você **não** precisa instalar Angular, TypeScript, Tailwind nem o programa do Supabase: o `npm install` coloca tudo dentro da pasta do projeto, na versão certa.

## 2. Baixar o projeto

```bash
git clone https://github.com/rianzitos/Orbia.git
```

```bash
cd Orbia
```

```bash
npm install
```

Abra a pasta no VS Code com `code .` e aceite as extensões recomendadas (Angular, Tailwind, ESLint e Prettier).

## 3. Criar o banco

Escolha **um** dos caminhos.

|  | A. Na nuvem | B. No seu computador |
| --- | --- | --- |
| Precisa de | Conta gratuita no Supabase | Docker Desktop aberto |
| Bom para | Começar agora, mostrar para alguém | Mexer no banco sem medo, rodar todos os testes |
| Internet | Sempre | Só na primeira vez |

### Caminho A: na nuvem

**1. Crie o projeto.** Entre em [supabase.com](https://supabase.com), clique em **New project** e escolha a região de São Paulo. Guarde a senha do banco: ela será pedida daqui a pouco.

**2. Conecte o seu computador à conta.** O navegador abre para você autorizar.

```bash
npx supabase login
```

```bash
npx supabase link
```

O segundo comando mostra seus projetos. Escolha o que acabou de criar.

**3. Crie as tabelas.** Veja antes o que vai acontecer:

```bash
npx supabase db push --remote --dry-run
```

Devem aparecer onze arquivos. Agora aplique, junto com os dados de exemplo:

```bash
npx supabase db push --remote --include-seed
```

```bash
npx supabase seed buckets --remote
```

O último envia as imagens de exemplo.

> `--remote` quer dizer "no projeto da nuvem". Sem ele, o Supabase CLI procura um banco no seu computador.

> Os dados de exemplo criam oito contas com a senha pública `orbita123`. Ótimo para testar, ruim para um site aberto. Antes de divulgar, veja [Fechar as contas de exemplo](#fechar-as-contas-de-exemplo). Para começar vazio, tire o `--include-seed`.

**4. Preencha o `.env`.** Copie o modelo:

```bash
cp .env.example .env
```

No painel do Supabase, o botão **Connect** mostra os dois valores:

```
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

A chave certa é a **publishable**. A `sb_secret_...` ignora todas as permissões do banco e nunca pode ir para um site; se você colar a errada, o projeto se recusa a rodar.

**5. Ajuste o login.** No painel, em **Authentication**:

- Em **URL Configuration**, coloque `http://localhost:4200` em *Site URL* e `http://localhost:4200/**` em *Redirect URLs*. Sem isso, os links dos e-mails não voltam para o seu site.
- Nas opções do provedor **Email**, desligue *Confirm email* enquanto desenvolve. O e-mail que vem com o Supabase só entrega para membros do seu time, no máximo 2 por hora ([documentação](https://supabase.com/docs/guides/auth/auth-smtp)).

Os nomes dos menus mudam de vez em quando. Se não achar, use a busca do painel.

### Caminho B: no seu computador

Abra o Docker Desktop e espere ele dizer que está rodando. No Windows, ele pode pedir para instalar o WSL na primeira vez: aceite e reinicie.

```bash
npm run db:start
```

Na primeira vez demora, porque baixa o Postgres, o servidor de login e o resto. Esse comando também cria as tabelas, os dados de exemplo e envia as imagens. No fim aparece uma lista de endereços e chaves.

```bash
cp .env.example .env
```

A URL já vem preenchida. Copie a **Publishable key** da lista para `SUPABASE_PUBLISHABLE_KEY`. Perdeu a lista? `npx supabase status` mostra de novo.

| Endereço | O que é |
| --- | --- |
| http://127.0.0.1:54323 | Painel do banco (Studio) |
| http://127.0.0.1:54324 | Caixa de entrada falsa: os e-mails do site caem aqui |

| Comando | O que faz |
| --- | --- |
| `npm run db:stop` | Desliga. Os dados ficam |
| `npx supabase migration up` | Aplica o que mudou no banco depois de um `git pull`, sem apagar nada |
| `npm run db:reset` | Apaga tudo e recria do zero, com os dados de exemplo |
| `npm run db:types` | Atualiza os tipos do TypeScript depois de mudar o banco |

## 4. Abrir o site

```bash
npm start
```

Abra http://localhost:4200. A página atualiza sozinha quando você salva um arquivo. Para parar, Ctrl+C.

Com os dados de exemplo, entre com `demo@orbia.dev` e a senha `orbita123`. Essa conta modera a comunidade "Padaria de bairro", que já tem uma denúncia esperando em `/c/padaria/moderacao`.

Para testar a sala de voz sem chamar ninguém, abra dois navegadores (ou uma janela anônima), entre com `helena@orbia.dev` em um e `tiago@orbia.dev` no outro, e vá em `/c/primeiro-emprego-dev/voz`. Use fone: com os dois no mesmo computador, um microfone escuta o outro.

Mudou o `.env`? Pare e rode `npm start` de novo: os valores entram no código na hora de ligar.

## 5. Rodar os testes

| Comando | Testa | Precisa de |
| --- | --- | --- |
| `npm run lint` | Erros comuns e acessibilidade nos templates | Nada |
| `npm test` | Lógica e componentes | Nada |
| `npm run test:db` | Permissões e regras do banco | Caminho B |
| `npm run e2e` | O site inteiro, num navegador de verdade | Caminho B |

Antes do primeiro `npm run e2e`, baixe o navegador dos testes:

```bash
npx playwright install chromium
```

Ele cria contas e comunidades de teste. Para limpar, `npm run db:reset`. **Não rode contra o banco do site publicado.**

## 6. Colocar na internet

O site é um conjunto de arquivos estáticos, então serve em qualquer hospedagem. O projeto já traz o `vercel.json` para a [Vercel](https://vercel.com), que tem plano gratuito:

1. Entre com o GitHub, clique em **Add New > Project** e escolha o repositório.
2. Em **Environment Variables**, cadastre `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` com os valores da nuvem.
3. Clique em **Deploy**.
4. Volte ao Supabase, em **Authentication > URL Configuration**: troque a *Site URL* pelo endereço novo e acrescente `https://seu-site.vercel.app/**` em *Redirect URLs*.

Em outra hospedagem: o comando de build é `npm run build`, a pasta é `dist/orbia/browser`, e todo endereço que não for um arquivo precisa responder com o `index.html`. Sem essa última parte, atualizar a página em `/c/padaria` dá erro 404.

### Antes de divulgar

- **E-mails.** Para confirmação de conta e recuperação de senha chegarem a qualquer pessoa, configure um servidor de e-mail próprio (SMTP) em **Authentication** e religue o *Confirm email*. Vários serviços têm plano gratuito.
- **Pausa.** No plano gratuito, o Supabase [pausa projetos](https://supabase.com/pricing) depois de uma semana sem uso. Abra o painel e reative antes de mandar o link para uma vaga.
- **Regras.** Leia a página `/regras` e veja se concorda com tudo: é você que vai cobrar. O texto está em `src/app/features/rules/rules.ts`. Mudou o sentido de alguma? Atualize a data em `RULES_VERSION`.
- **Privacidade.** Leia a página `/privacidade` e coloque nela um contato seu.
- **Seu repositório.** O link "Código no GitHub", no fim das páginas, está em `src/app/layouts/site-footer.ts`. Aponte para o seu.
- **Prévia do link.** A imagem que aparece ao mandar o site no WhatsApp ou no LinkedIn precisa do endereço completo. Na Vercel, isso é automático; em outra hospedagem, cadastre também `SITE_URL` com `https://` na frente.

### Fechar as contas de exemplo

As publicações de exemplo deixam o site com cara de habitado, mas a senha delas está neste repositório. No painel do Supabase, em **SQL Editor**:

```sql
update auth.users set encrypted_password = '', banned_until = '2100-01-01' where email like '%@orbia.dev';
```

As publicações continuam lá e ninguém mais entra nessas contas, nem pedindo para recuperar a senha.

Crie a sua conta pelo site. As comunidades de exemplo ficaram sem ninguém para cuidar delas, então passe a moderação para você, trocando `seu_usuario`:

```sql
insert into public.community_members (community_id, user_id, role)
select c.id, p.id, 'moderator'
from public.communities c, public.profiles p
where p.username = 'seu_usuario'
  and c.creator_id in (select id from auth.users where email like '%@orbia.dev')
on conflict (community_id, user_id) do update set role = 'moderator' where community_members.role = 'member';
```

## 7. Quando algo dá errado

| O que aparece | O que fazer |
| --- | --- |
| `npm.ps1 não pode ser carregado porque a execução de scripts foi desabilitada` | No PowerShell: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, confirme com S e tente de novo |
| `Unsupported engine` ou erro logo ao iniciar o Angular | O Node está antigo. Confira com `node --version` e instale a versão LTS |
| "Falta ligar o Supabase" no lugar do site | O `.env` não existe ou está incompleto. Confira se o nome é `.env` mesmo, e não `.env.txt`, e reinicie o `npm start` |
| `SUPABASE_PUBLISHABLE_KEY contém uma chave SECRETA` | Você colou a `sb_secret_...`. Troque pela publishable. Se a secreta foi para o Git, gere outra no painel |
| "Sem conexão com o servidor" | A URL está errada, o projeto da nuvem está pausado ou o Docker está fechado |
| "Você não tem permissão para fazer isso" logo ao abrir | As migrations não foram aplicadas. Repita o passo 3 |
| `Cannot connect to the Docker daemon` | Abra o Docker Desktop e espere ele terminar de ligar |
| `O Realtime está desligado` ao aplicar as migrations | Seu banco local foi ligado antes de existir a sala de voz. Rode `npm run db:stop`, `npm run db:start` e aplique de novo. Os dados ficam |
| O microfone não aparece ao entrar na sala de voz | O navegador só libera em `https` ou em `localhost`. Pelo IP do computador (`http://192.168...`) não funciona |
| "Seu perfil não carregou" em toda tentativa | A conta existe, mas está sem perfil no banco. Aplique as migrations (`npx supabase migration up`, ou `db push --remote` na nuvem): a última recria o que falta |
| Porta 4200 ocupada | `npm start -- --port 4201` (e libere esse endereço em *Redirect URLs*) |
| Porta 54321 ou 54322 ocupada | Outro projeto Supabase está ligado: `npx supabase stop --all` |
| O e-mail não chega (nuvem) | É o limite do e-mail padrão. Veja o item 5 do caminho A |
| O e-mail não chega (local) | Ele não sai do seu computador: abra http://127.0.0.1:54324 |
| "Você fez isso muitas vezes em pouco tempo" | É a proteção contra abuso: 10 publicações a cada 10 minutos, por exemplo. Espere um pouco |

Não achou? Abra uma [issue](https://github.com/rianzitos/Orbia/issues/new/choose) com o comando que você rodou e a mensagem inteira.
