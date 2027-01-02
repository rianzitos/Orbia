<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/orbia-primary-dark-transparent.svg">
    <img src="public/brand/orbia-primary-light-transparent.svg" alt="ORBIA" width="260">
  </picture>
</p>

<p align="center">Comunidades, conversas e tier lists. Encontre a sua órbita.</p>

<p align="center"><strong><a href="https://orbia-six.vercel.app">Abrir o site</a></strong></p>

![Página da comunidade Padaria de bairro: um disco laranja à esquerda com as comunidades presas ao aro e, à direita, o banner da mesma cor, o nome da comunidade e uma tier list desenhada em órbitas](docs/imagens/comunidade.webp)

A ORBIA é uma plataforma open source de comunidades. Dá para criar e participar de comunidades, publicar texto, imagem ou tier list, votar, comentar, conversar por voz e moderar.

## O que tem de diferente

**A navegação é um disco.** As comunidades ficam presas ao aro e ele gira até a que você escolhe: com clique, arraste, roda do mouse ou setas do teclado. No celular, o disco desce do topo da tela.

**Cada comunidade tem a própria cara.** O símbolo, a cor e o banner são desenhados por código a partir do endereço dela, então nenhuma nasce sem graça. No banner, cada ponto é um participante, e o ciano é você. Quem modera pode escolher outra cor e colocar um banner e um ícone próprios.

![Quatro comunidades com banners diferentes: um rosa, uma paisagem de montanhas, um verde e um azul](docs/imagens/comunidades.webp)

**Tier list vira órbita.** Em vez da tabela de sempre, a melhor categoria fica perto do centro e a pior, longe. Quem prefere a tabela troca para "Faixas" com um clique. Os itens podem ser só imagens, e dá para baixar a lista pronta para mandar no grupo. Discordou de alguém? "Fazer a minha versão" leva os mesmos itens para você classificar do seu jeito.

![Tier list no tema escuro, com os itens distribuídos em quatro órbitas](docs/imagens/tier-list.webp)

**O voto mostra a divisão.** O anel em volta do número é a proporção de votos a favor. Um saldo de 5 com o anel cheio é consenso; com o anel pela metade, é briga.

**O sininho não entrega ninguém.** Comentário e resposta avisam quem escreveu e levam direto até lá. Voto chega somado e sem nome.

**Conversa por voz, sem servidor de voz.** Cada comunidade tem uma sala para até 8 pessoas, e o som vai direto de um navegador para o outro. Quem chega espera 3 dias para entrar, e as regras e o aviso sobre o IP vêm antes do botão.

![Sala de voz: sete pessoas em volta do símbolo da comunidade, com um anel aceso em quem está falando](docs/imagens/sala-de-voz.webp)

**As regras também giram.** Cada regra do site fica presa ao mesmo disco, com um desenho próprio, e ele acompanha a leitura.

![Página de regras: o disco violeta à esquerda com as regras presas ao aro e, à direita, a regra que está sendo lida, com exemplos do que pode e do que não pode](docs/imagens/regras.webp)

<p align="center">
  <img src="docs/imagens/celular-feed.webp" width="23%" alt="Feed no celular, com o disco no topo">
  <img src="docs/imagens/celular-comunidade.webp" width="23%" alt="Comunidade no celular, com o banner dentro do disco">
  <img src="docs/imagens/celular-tier.webp" width="23%" alt="Tier list no celular, em faixas, no tema escuro">
  <img src="docs/imagens/celular-explorar.webp" width="23%" alt="Lista de comunidades no celular, cada uma com o símbolo na própria cor">
</p>

## Tecnologias

| Parte | O que usa | Para quê |
| --- | --- | --- |
| Interface | Angular 22, TypeScript 6 | Componentes, signals, `resource()`, sem zone.js |
| Estilo | Tailwind CSS 4 | Cores e fontes da marca como tokens, tema claro e escuro |
| Interação | Angular CDK | Arrastar e soltar, menus e diálogos acessíveis |
| Texto | ngx-markdown e DOMPurify | Markdown escrito por usuários, sem risco de script |
| Dados | Supabase (PostgreSQL 17) | Contas, API, arquivos e permissões por linha (RLS) |
| Voz | WebRTC e Supabase Realtime | Conversa direta entre navegadores, sem servidor de áudio |
| Ícones | Lucide | |
| Testes | Vitest, Playwright, axe, pgTAP | Lógica, fluxo completo, acessibilidade e regras do banco |

## Rodar no seu computador

Você precisa de Node 24 ou mais novo, Git e uma conta gratuita no [Supabase](https://supabase.com) (ou Docker, para rodar tudo local).

```bash
git clone https://github.com/rianzitos/Orbia.git
```

```bash
cd Orbia
```

```bash
npm install
```

Falta criar o banco e preencher o `.env`. O passo a passo, do computador zerado até o site no ar, está em **[docs/INSTALACAO.md](docs/INSTALACAO.md)**.

## Como o código está organizado

```
src/app/
  core/          sessão, conexão com o Supabase, erros, imagens, tipos do banco
  shared/        peças sem regra de negócio: avatar, símbolo, banner, avisos, geometria das órbitas
  layouts/       o disco, o cabeçalho e os dois formatos de página
  features/      uma pasta por assunto: feed, posts, tier-lists, communities, moderation...
supabase/
  migrations/    tabelas, triggers, permissões, funções e arquivos, nesta ordem
  tests/         testes das regras do banco
  seed.sql       pessoas e publicações de exemplo
e2e/             a jornada completa, no computador e no celular
```

## Documentação

- [Instalação](docs/INSTALACAO.md): preparar o computador, criar o banco, publicar o site
- [Guia de aprendizado](docs/aprender/README.md): TypeScript, Angular, Tailwind, Supabase e testes explicados com o código daqui
- [Decisões](docs/DECISOES.md): por que cada escolha foi feita e o que ficou de fora
- [Como contribuir](CONTRIBUTING.md)

## Licença

[MIT](LICENSE)
