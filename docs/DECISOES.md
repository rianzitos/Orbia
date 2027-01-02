# Decisões

Por que as coisas são como são. Cada item diz o que foi escolhido, o motivo e o que se perde com isso.

## Produto

**Visitante lê tudo; participar exige conta.** Ninguém cria conta para descobrir se vale a pena. Para publicar é preciso entrar na comunidade; para votar e comentar, basta ter conta.

**Todas as comunidades são públicas.** Comunidade privada muda a regra de leitura de todas as tabelas. Fica para depois, com calma.

**Só quem publicou edita a tier list.** Tier list colaborativa é outro produto: pede histórico, conflito e permissão por pessoa.

**Respostas em até três níveis.** Mais fundo que isso, no celular, sobra uma coluna de texto com três palavras. No último nível, a resposta entra ao lado.

**Comentário apagado com respostas vira "comentário apagado".** Sumir com ele deixaria a conversa sem sentido.

**Notificação só do que é com você.** Comentário na sua publicação, resposta ao seu comentário e voto a favor. Duas pessoas conversando entre si no seu post não avisam você.

**Votos chegam somados e sem nome.** O voto é privado, e a notificação não pode ser a porta dos fundos. Voto contra não avisa: não há o que fazer com essa informação, só ficar chateado.

**A moderação não vê quem denunciou.** O banco não entrega essa coluna para ninguém, nem pela API. Protege quem denuncia e evita retaliação.

**Excluir a conta deixa a pessoa escolher o que fica.** O padrão é deixar as publicações no ar como "Usuário excluído", porque uma conversa sem metade das falas não serve para ninguém. Quem quiser apaga tudo. Nos dois casos, perfil, foto, e-mail e votos somem.

**Ninguém apaga o que os outros escreveram.** Mesmo em "Apagar tudo", onde outra pessoa respondeu fica um aviso no lugar do texto. Essas publicações vazias saem do feed e da busca, e só quem tem o link chega até elas.

**Comunidade não fica sem responsável.** Passa para quem modera ou, sem moderação, para quem participa há mais tempo, e a pessoa é avisada. Sem ninguém, a próxima a entrar assume. Vazia, some.

**As regras do site valem por cima das da comunidade.** Cada comunidade escreve só o que é próprio dela. O texto mora no código (`features/rules/rules.ts`), e não no banco: mudar uma regra passa por revisão e fica no histórico do Git.

**O aceite guarda a versão das regras.** A data do texto vai junto com a conta, para saber o que a pessoa leu. *Limite:* a exigência está no formulário, não no banco; quem cria a conta direto pela API passa sem aceitar.

## Arquitetura

**Sem back-end próprio.** O Supabase gera a API, e as regras vivem no Postgres. Menos código para manter e a regra vale para qualquer cliente. *O que se perde:* a lógica em SQL exige saber SQL, e tarefas longas pediriam Edge Functions.

**GRANT por coluna, além da RLS.** RLS decide a linha, não a coluna. Sem o GRANT, alguém poderia editar a própria publicação e colocar 9999 votos nela.

**Conteúdo sem autor é `null`, não um perfil "fantasma".** Um perfil anônimo por pessoa ainda ligaria uma publicação à outra. Com nulo, isso não acontece. *Limite:* o endereço das imagens que ficam no ar leva o código da conta antiga, então duas imagens da mesma pessoa ainda podem ser relacionadas. Quem não quer isso escolhe "Apagar tudo". *O cuidado que isso pede:* em SQL, `author_id <> eu` com nulo não dá verdadeiro nem falso, e uma checagem escrita assim deixaria qualquer um editar. Por isso `is distinct from`, com teste.

**Contadores guardados, mantidos por trigger.** Ver [capítulo 4](aprender/4-supabase.md#triggers-o-que-acontece-junto). *O que se perde:* uma publicação muito votada no mesmo segundo faz uma pequena fila naquela linha.

**Sem tabela `tier_lists`.** A especificação previa uma. Como ela só teria o id da publicação, categorias e itens apontam direto para `posts`. Uma tabela e um `join` a menos.

**Notificações são calculadas, não guardadas.** Elas saem dos comentários e votos que já existem, e o banco só guarda quando cada pessoa olhou pela última vez. Não ocupa espaço, e um comentário apagado ou removido deixa de avisar sem código para isso. *O que se perde:* não dá para marcar uma só como não lida. Medido com 500 publicações e 200 mil votos numa conta só: 4 ms para contar.

**O sininho pergunta de minuto em minuto.** Só com a aba aberta na tela, e também ao voltar para ela. Avisar na hora pediria uma conexão aberta por pessoa, e um minuto de atraso não incomoda ninguém.

**A voz vai direto de um navegador para o outro (WebRTC).** O banco só decide quem entra e entrega os endereços para os navegadores se acharem. Não há servidor de áudio para pagar nem lugar por onde a conversa passe. *O que se perde:* cada pessoa manda a própria voz para todas as outras, então cabem 8. Acima disso, seria preciso um servidor que recebe uma vez e distribui.

**Sem servidor TURN.** Ele repassa o áudio quando duas redes não conseguem se ligar direto, mas cobra pelo que passa, e o projeto é gratuito. *O que se perde:* parte das pessoas em internet de celular, escola ou empresa não vai conseguir falar com todo mundo. Depois de 20 segundos, a sala diz com quem não deu e por quê. Para ligar um TURN, o lugar é `ICE_SERVERS`, em `voice-link.ts`.

**O aviso da sala é na hora, mas vazio.** Aqui um minuto de atraso incomodaria, então ela usa o Realtime do Supabase. O aviso diz só "há novidade", e o navegador busca com `sync_voice()`. Nenhum endereço passa pelo Realtime, e a sala funciona mesmo se um aviso se perder, só que mais devagar. O plano gratuito aceita [200 conexões ao mesmo tempo](https://supabase.com/docs/guides/realtime/limits), e só abre uma quem está numa sala.

**Id criado no navegador.** Tentar de novo depois de uma falha não duplica a publicação.

**O `vercel.json` usa `routes`, e não `rewrites`.** A Vercel soma às regras do projeto uma dela para Angular, que responde a página inicial para qualquer endereço, até para um arquivo que não existe. O navegador guardaria essa resposta errada por um ano. Só com `routes` dá para responder 404 antes. *O que se perde:* é o formato antigo da Vercel, mais difícil de ler.

**`resource()` para carregar e `FeedStore` para o que cresce.** `resource` troca o valor inteiro, e o feed precisa somar páginas.

**Reactive Forms.** É o que a especificação pede e o que o mercado usa. *Próximo passo natural:* Signal Forms.

## Interface

**A marca é a estrutura, não um enfeite.** O logo é um anel aberto com um ponto. Dele saem o disco de navegação, o símbolo e o banner das comunidades, o anel do voto e a tier list. Trocar o logo de lugar não bastaria para isso parecer outro site.

**Sem cartões.** O conteúdo se separa por espaço e tipografia. Cartão em volta de tudo faz todo item parecer igual.

**Ciano quer dizer "você".** Aparece no item selecionado do disco, no seu voto, no seu ponto do banner e na melhor categoria. Fora do logo, não decora mais nada, para continuar significando algo. Por isso ele não está entre as cores que uma comunidade pode ter.

**Cada comunidade tem uma cor, e ela muda o lugar.** Lá dentro, o disco, o símbolo e o banner ficam dessa cor. O violeta continua sendo o do site: botões, links e o disco fora das comunidades. São oito cores fixas, e não uma escolha livre, porque o texto branco precisa ser legível em todas. Um teste faz essa conta.

**O banner já nasce pronto.** Se dependesse de alguém enviar uma imagem, quase toda comunidade nova teria um retângulo vazio. Sem imagem, ele é um desenho: o símbolo visto de perto e um ponto para cada participante. Quem modera pode trocar por um banner e um ícone próprios. *Limite:* depois de umas 20 pessoas, o desenho fica cheio e para de ganhar pontos.

**No celular, o banner fica dentro do disco.** Um em cima do outro, os dois tomariam metade da tela antes do título. Sobre uma foto, o símbolo e o número de participantes levam a cor da comunidade por trás, para ler bem em cima de qualquer imagem.

**Botões um tom abaixo do violeta da marca.** Branco sobre `#6366f1` dá contraste de 4,46, e o mínimo é 4,5. A cor exata ficou nas áreas grandes.

**Tier list tem duas formas de ler.** A órbita é a cara do projeto; as faixas são mais práticas. No celular, as faixas vêm primeiro, porque os nomes não cabem entre os anéis.

**Item com imagem mostra só a imagem.** A capa já diz o que é; o nome ao lado repetia e roubava espaço. Ele vira a descrição para quem não enxerga e aparece ao passar o mouse, tocar ou pelo botão "Nomes". As capas têm a mesma altura e cada uma mantém a própria proporção, para não cortar nenhuma.

**A imagem do item é guardada menor.** Até 960 px, contra 1600 px da publicação. Uma tier list pode ter 60, e o espaço gratuito do servidor é de 1 GB.

**A versão de uma tier list é independente da original.** Ela leva as categorias e os itens, mas começa sem nada classificado e em ordem alfabética, para a opinião de quem fez a primeira não pesar. As imagens são copiadas para a pasta de quem publica: custa mais espaço, mas excluir a original não deixa a versão cheia de buracos. A cópia é feita só na hora de publicar, dentro do servidor, para não gastar nada com quem desiste no meio.

**A origem é citada enquanto a original está no ar.** Excluída ou removida pela moderação, o link some. Ninguém fica ligado para sempre a algo que decidiu apagar.

**"Compartilhar" abre os aplicativos no celular e copia o link no computador.** É o que cada aparelho faz melhor.

**A imagem baixada é desenhada à mão num `<canvas>`.** As bibliotecas que "fotografam" a página erram fonte e recorte de um navegador para outro. Como só existe um desenho a fazer, sai mais simples calcular as posições em `tier-image.ts`. Ela sai sempre em faixas e no escuro, igual para quem baixa no celular ou no computador.

**Tudo que se arrasta também se faz por menu.** Funciona com teclado, leitor de tela e dedo.

## Segurança

**Imagens refeitas no navegador.** Ficam leves e perdem os metadados, como a localização. *Limite:* alguém pode enviar um arquivo direto pela API sem passar por isso. O banco ainda limita tipo, tamanho e pasta.

**A imagem da comunidade fica na pasta dela, não na de quem enviou.** O banco confere, a cada envio, se a pessoa modera aquela comunidade. Assim, quem assume a moderação pode trocar o banner antigo, e quem exclui a conta não leva a imagem junto.

**Markdown com lista do que pode.** Ver [capítulo 3](aprender/3-interface.md#segurança-no-texto-dos-outros).

**Excluir a conta pede a senha, e quem confere é o banco.** O token de acesso diz quando a senha foi digitada, e `delete_account()` só aceita até dez minutos. Um computador esquecido aberto não basta. *Limite:* as imagens são apagadas pelo navegador, um passo antes, porque o Storage não deixa apagar por SQL.

**Três dias de comunidade para entrar na sala de voz.** Uma conta criada só para atrapalhar não entra. Quem cuida da comunidade não espera, e quem a moderação tira fica 24 horas de fora, mesmo saindo e entrando de novo.

**Na sala, as pessoas podem descobrir o IP umas das outras.** É o preço de a voz ir direto. O site diz isso antes de entrar, com todas as letras, e não em letra miúda.

**Limite de frequência no banco.** Publicar, comentar, denunciar e criar comunidade têm teto por tempo. Não segura um ataque grande; segura o abuso comum.

## O que ficou de fora

Em ordem do que faria mais diferença:

1. **Aviso fora do site**, por e-mail ou no celular. Hoje só o sininho avisa.
2. **Página gerada no servidor (SSR).** Melhoraria buscadores, e cada publicação teria a própria prévia de link. Hoje ela é uma só para o site inteiro.
3. **Servidor TURN para a sala de voz**, quando houver quem pague. Ver [Arquitetura](#arquitetura).
4. **Voto em comentário** e publicações salvas.
5. **Testes de carga.** O desenho foi feito para crescer, mas isso não foi medido.
