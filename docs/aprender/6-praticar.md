# 6. Praticar e explicar

Ler dá a sensação de ter aprendido. Fazer mostra se aprendeu.

## Exercícios, do mais fácil ao mais difícil

Faça cada um em um branch, com commit e pull request, mesmo trabalhando só. É treino do que você vai fazer no emprego.

### Aquecimento

1. **Mude um texto.** "Encontre sua órbita." está em `orbit-layout.ts`. Troque, veja, desfaça.
2. **Mude uma regra.** Tier list aceita 60 itens. Passe para 80. Cuidado: a regra mora em **dois** lugares. Quais, e por que nos dois?
3. **Mude um formato.** O perfil mostra desde quando a pessoa participa, com mês e ano. Mostre também o dia. A função está em `shared/format.ts`. Aproveite e escreva o teste, que ainda não existe.

### Funcionalidade pequena

4. **Contador de letras** no comentário. Só a tela muda.
5. **Ordenar por mais comentadas.** Tela, tipo e consulta.
6. **Tema "igual ao do sistema"** como terceira opção, em `core/theme.ts`.

### De ponta a ponta

7. **Publicações salvas.** Tabela, políticas, testes do banco, serviço, botão e uma página. Passa por tudo o que você leu. Se só fizer um exercício, faça este.
8. **Voto em comentário.** Parece com o 7, mas pense: uma tabela nova ou a mesma `votes`? Escreva sua escolha em `docs/DECISOES.md`.
9. **Marcar uma notificação como não lida.** Hoje o banco só guarda quando a pessoa olhou pela última vez. O que precisa mudar nas tabelas? Decidir isso é mais difícil que programar.

### Recomeçar do zero

10. Crie um projeto vazio e faça uma lista de tarefas com login: Angular, Supabase, uma tabela, RLS e um teste. Sem copiar daqui; só consultando. **É a prova de que você sabe.**

## Contar o projeto em uma entrevista

### Em 30 segundos

> A ORBIA é uma plataforma de comunidades em que as pessoas publicam textos, imagens e tier lists. O front é Angular com TypeScript e o banco é Postgres, pelo Supabase. O que eu acho mais interessante é que não tem um back-end próprio no meio: as permissões são regras no banco, com testes para cada uma.

Adapte para a sua fala. Depois, mostre: abra o site, gire o disco, arraste um item de uma tier list.

### Perguntas prováveis

Tente responder antes de abrir. Se travar, o capítulo está indicado.

<details>
<summary><strong>Por que Angular, e não React?</strong></summary>

Vem com rotas, formulários e injeção de dependência prontos, então as partes do projeto seguem um padrão só. É muito pedido em empresas grandes no Brasil. O React daria mais liberdade, e mais decisões para tomar. (Diga o seu motivo de verdade: "eu queria aprender" é uma resposta boa.)
</details>

<details>
<summary><strong>A chave do Supabase está no navegador. Isso não é inseguro?</strong></summary>

Não. Ela identifica o site, não dá poder. Quem decide é a RLS, linha por linha, mais os GRANTs por coluna. A chave perigosa é a secreta, e o build falha se alguém tentar usar. (Capítulo 4)
</details>

<details>
<summary><strong>O que é um signal? Qual a diferença para um computed?</strong></summary>

Signal é um valor que avisa quem o leu quando muda. Computed é calculado a partir de outros e se atualiza sozinho, mas não dá para escrever nele. (Capítulo 2)
</details>

<details>
<summary><strong>Como você impede votar duas vezes?</strong></summary>

Chave primária composta por publicação e pessoa. Não depende do site nem de um `if`. A soma é feita por um trigger, então o navegador nunca manda o total. (Capítulo 4)
</details>

<details>
<summary><strong>O que acontece se a internet cair no meio de um voto?</strong></summary>

A tela muda na hora e volta se o pedido falhar, com um aviso. E repetir o pedido não conta em dobro, porque ele diz "meu voto é 1", não "some 1". (Capítulos 2 e 4)
</details>

<details>
<summary><strong>Como funciona a paginação?</strong></summary>

Por cursor: "as 12 depois desta". Com número de página, uma publicação nova faria itens se repetirem, e páginas distantes seriam lentas. (Capítulo 4)
</details>

<details>
<summary><strong>Como funciona a sala de voz?</strong></summary>

A voz vai direto entre os navegadores, com WebRTC. O banco confere quem pode entrar e entrega os endereços, uma vez, para eles se acharem. Não custa nada, mas limita a 8 pessoas e falha em algumas redes, porque não há servidor TURN. Saber dizer o que se perdeu vale tanto quanto explicar o que funciona. (Capítulo 4)
</details>

<details>
<summary><strong>Qual foi o erro mais difícil?</strong></summary>

O da edição de tier list, em que um `effect` lia um signal sem querer e desfazia o que a pessoa mudava. Conte como apareceu, como foi achado e o que ficou de lição. (Capítulo 2)
</details>

<details>
<summary><strong>O que você faria diferente?</strong></summary>

Tenha uma resposta sua. Algumas honestas: as notificações só aparecem dentro do site; a busca traz só os 20 primeiros resultados; o site não é gerado no servidor, então buscadores veem menos; nada foi medido com muita gente ao mesmo tempo. Reconhecer limite conta a favor.
</details>

<details>
<summary><strong>Você usou inteligência artificial?</strong></summary>

Responda a verdade. Usar ferramenta é normal; o que a entrevista quer saber é se você **entende** o resultado. Mostre isso: explique um trecho, conte algo que você mudou e por quê. Os exercícios acima servem para você ter o que contar.
</details>

## Glossário

| Termo | Em uma linha |
| --- | --- |
| **API** | O jeito combinado de um programa pedir coisas a outro |
| **Build** | Transformar o código em arquivos prontos para o navegador |
| **CI** | Computador que roda os testes a cada mudança enviada |
| **Cursor** | Marca de onde a última página parou |
| **Desnormalizar** | Guardar algo que daria para calcular, para ler mais rápido |
| **Idempotente** | Que pode ser repetido sem mudar o resultado |
| **Injeção de dependência** | Pedir o que precisa em vez de criar, para poder trocar |
| **JWT** | O token assinado que diz quem você é |
| **Lazy loading** | Baixar uma parte só quando ela for usada |
| **Lint** | Programa que lê o código procurando problemas |
| **Migration** | Arquivo que leva o banco de uma versão à seguinte |
| **Otimista** | Mostrar o resultado antes de o servidor confirmar |
| **RLS** | Regra do banco que decide, linha por linha, quem vê e quem muda |
| **RPC** | Chamar uma função do banco como se fosse um endereço |
| **Seed** | Dados de exemplo |
| **Sinalização** | A troca de endereços que dois navegadores fazem antes de se ligar direto |
| **SPA** | Site de uma página só, que troca o conteúdo sem recarregar |
| **STUN** | Servidor que diz ao navegador qual é o endereço dele visto de fora |
| **Token** (de design) | Nome para uma cor, fonte ou espaço, usado no lugar do valor |
| **Trigger** | Função que o banco dispara sozinho quando algo é escrito |
| **TURN** | Servidor que repassa o áudio quando duas redes não conseguem se ligar direto |
| **WebRTC** | O jeito de dois navegadores trocarem voz e vídeo sem servidor no meio |
| **XSS** | Ataque em que alguém faz o código dele rodar no seu navegador |

Voltar ao [início do guia](README.md)
