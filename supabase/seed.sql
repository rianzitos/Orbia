-- Dados de exemplo para desenvolvimento.
--
-- Contas prontas (senha de todas: orbita123):
--   demo@orbia.dev    participa de várias comunidades e modera "Padaria de bairro"
--   helena@orbia.dev  responsável por "Primeiro emprego dev"
--   tiago@orbia.dev   responsável por "Teclados mecânicos" e "Linux em PC velho"
--
-- Não rode isto num projeto de produção: a senha é pública.

-- Pessoas ----------------------------------------------------------------------------------

create temp table seed_people (n int primary key, handle text, shown text, bio text);
insert into seed_people values
  (1, 'demo',       'Conta demo',     'Conta de demonstração da ORBIA. Fique à vontade para mexer em tudo.'),
  (2, 'helena',     'Helena Matos',   'Dev front-end em Campinas. Escrevo sobre começar na área sem enlouquecer.'),
  (3, 'tiago',      'Tiago Luz',      'Conserto computador que todo mundo já desistiu.'),
  (4, 'bruna_kato', 'Bruna Kato',     'Perco no videogame com dignidade.'),
  (5, 'davi_ramos', 'Davi Ramos',     'Lateral-direito aposentado aos 26. Joelho.'),
  (6, 'yasmin',     'Yasmin Torres',  'Cinema de rua, sempre na terceira fileira.'),
  (7, 'otavio',     'Otávio Reis',    'Padeiro de madrugada, barista de teimoso.'),
  (8, 'lia_prado',  'Lia Prado',      'Trilha no sábado, samambaia no domingo.');

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select
  '00000000-0000-0000-0000-000000000000',
  ('10000000-0000-4000-8000-00000000000' || n)::uuid,
  'authenticated', 'authenticated',
  split_part(handle, '_', 1) || '@orbia.dev',
  extensions.crypt('orbita123', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  jsonb_build_object('username', handle, 'display_name', shown),
  now() - interval '60 days', now(),
  '', '', '', ''
from seed_people;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now()
from auth.users u join seed_people s on u.raw_user_meta_data ->> 'username' = s.handle;

update public.profiles p set bio = s.bio from seed_people s where s.handle = p.username;

create function pg_temp.who(handle text) returns uuid language sql stable
as $$ select id from public.profiles where username = handle $$;

-- Comunidades ----------------------------------------------------------------------------------

insert into public.communities (id, color, slug, name, description, rules, creator_id, created_at) values
  ('40000000-0000-4000-8000-000000000001', 'blue', 'primeiro-emprego-dev', 'Primeiro emprego dev',
   'Portfólio, entrevista, teste técnico e aquele silêncio depois do "entraremos em contato". Para quem está tentando a primeira vaga.',
   E'- Vaga só com faixa salarial na publicação.\n- Mostre o código, não só o print.\n- Crítica vai no projeto, nunca na pessoa.',
   pg_temp.who('helena'), now() - interval '58 days'),
  ('40000000-0000-4000-8000-000000000002', 'orange', 'padaria', 'Padaria de bairro',
   'Pão, fila, balcão e a eterna discussão sobre o ponto certo do pão na chapa.',
   E'- Diga a cidade: pão francês muda de nome a cada 300 km.\n- Sem propaganda da própria padaria mais de uma vez por mês.',
   pg_temp.who('otavio'), now() - interval '55 days'),
  ('40000000-0000-4000-8000-000000000003', 'pink', 'teclados', 'Teclados mecânicos',
   'Layouts, switches, keycaps e solda torta. Traga seu teclado, saia com três.',
   E'- Foto de teclado pede a lista de peças.\n- Compra e venda só no tópico fixo.',
   pg_temp.who('tiago'), now() - interval '50 days'),
  ('40000000-0000-4000-8000-000000000004', 'red', 'cinema-nacional', 'Cinema nacional',
   'Filme brasileiro de qualquer década: indicação, discussão e onde assistir sem dor de cabeça.',
   E'- Avise antes de contar o final.\n- Link pirata é removido.',
   pg_temp.who('yasmin'), now() - interval '47 days'),
  ('40000000-0000-4000-8000-000000000005', 'yellow', 'varzea', 'Futebol de várzea',
   'Terrão, juiz sem apito e o melhor lateral que você nunca viu na TV.',
   E'- Rivalidade sim, ofensa não.\n- Convite para jogo precisa de local e horário.',
   pg_temp.who('davi_ramos'), now() - interval '40 days'),
  ('40000000-0000-4000-8000-000000000006', 'violet', 'jogos-de-sofa', 'Jogos de sofá',
   'Multiplayer no mesmo sofá, do jeito que a amizade termina.',
   '', pg_temp.who('bruna_kato'), now() - interval '36 days'),
  ('40000000-0000-4000-8000-000000000007', 'teal', 'trilhas', 'Trilha e mochila',
   'Roteiros, equipamento e relato honesto: quanto doeu e se valeu.',
   E'- Relato de trilha pede distância, desnível e data.\n- Lixo volta com você.',
   pg_temp.who('lia_prado'), now() - interval '30 days'),
  ('40000000-0000-4000-8000-000000000008', 'blue', 'linux-velho', 'Linux em PC velho',
   'Notebook de 2009 ainda é computador. Distros leves, gambiarras e ressurreições.',
   '', pg_temp.who('tiago'), now() - interval '24 days'),
  ('40000000-0000-4000-8000-000000000009', 'orange', 'cafe-coado', 'Café coado',
   'Moagem, água, filtro e paciência. Expresso é bem-vindo, mas senta no fundo.',
   '', pg_temp.who('otavio'), now() - interval '18 days'),
  ('40000000-0000-4000-8000-000000000010', 'green', 'plantas', 'Planta de apartamento',
   'Para quem tem pouca luz, pouco espaço e muita planta.',
   '', pg_temp.who('lia_prado'), now() - interval '9 days');

-- Duas mostram imagens próprias; as outras ficam com o desenho que o site faz. Os arquivos estão
-- em supabase/seed-community-images e sobem com `supabase seed buckets`.
update public.communities set banner_path = id || '/serra.webp' where slug = 'trilhas';
update public.communities set icon_path = id || '/xicara.webp' where slug = 'cafe-coado';

-- Entraram logo que a comunidade nasceu: a sala de voz só abre depois de 3 dias participando.
insert into public.community_members (community_id, user_id, role, joined_at)
select c.id, pg_temp.who(m.handle), m.role::public.community_role, c.created_at + interval '1 day'
from (values
  ('demo', 'padaria', 'moderator'), ('demo', 'primeiro-emprego-dev', 'member'), ('demo', 'teclados', 'member'),
  ('demo', 'cinema-nacional', 'member'), ('demo', 'jogos-de-sofa', 'member'),
  ('helena', 'padaria', 'member'), ('helena', 'cafe-coado', 'member'), ('helena', 'cinema-nacional', 'member'),
  ('tiago', 'primeiro-emprego-dev', 'moderator'), ('tiago', 'jogos-de-sofa', 'member'), ('tiago', 'padaria', 'member'),
  ('bruna_kato', 'primeiro-emprego-dev', 'member'), ('bruna_kato', 'teclados', 'member'), ('bruna_kato', 'cinema-nacional', 'member'),
  ('davi_ramos', 'padaria', 'member'), ('davi_ramos', 'jogos-de-sofa', 'member'), ('davi_ramos', 'primeiro-emprego-dev', 'member'),
  ('yasmin', 'padaria', 'member'), ('yasmin', 'plantas', 'member'), ('yasmin', 'primeiro-emprego-dev', 'member'),
  ('otavio', 'varzea', 'member'), ('otavio', 'cinema-nacional', 'member'), ('otavio', 'teclados', 'member'),
  ('lia_prado', 'primeiro-emprego-dev', 'member'), ('lia_prado', 'cafe-coado', 'member'), ('lia_prado', 'padaria', 'member')
) as m (handle, slug, role)
join public.communities c on c.slug = m.slug;

-- Publicações ---------------------------------------------------------------------------------------

create function pg_temp.post(n int, slug text, handle text, kind text, title text, body text, age interval)
returns void language sql as $$
  insert into public.posts (id, community_id, author_id, type, title, body, created_at)
  select ('20000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, c.id, pg_temp.who(handle),
         kind::public.post_type, title, body, now() - age
  from public.communities c where c.slug = post.slug
$$;

select pg_temp.post(1, 'primeiro-emprego-dev', 'helena', 'text',
  'Li 40 portfólios de júnior este mês. O que me fez abrir o código',
E'Ajudei na triagem de uma vaga e anotei o que separava os que eu abri dos que eu fechei em dez segundos.\n\n**O que funcionou**\n\n1. README que começa dizendo *o problema*, não a lista de tecnologias.\n2. Um link que abre. Metade estava fora do ar.\n3. Commits que contam uma história. Um único commit chamado `projeto final` não conta nada.\n4. Uma decisão explicada: "usei X em vez de Y porque...". Vale mais que dez selos de framework.\n\n**O que não fez diferença nenhuma**\n\n- Porcentagem de habilidade em barra de progresso.\n- Animação na página inicial.\n\nSe você só tiver tempo para uma coisa hoje: abra seu projeto numa janela anônima, no celular, e tente usar.',
  '5 hours');

select pg_temp.post(2, 'primeiro-emprego-dev', 'davi_ramos', 'text',
  'Travei no teste técnico ao vivo. Como vocês treinam isso?',
E'Era uma função para agrupar pedidos por cliente. Eu *sei* fazer. Com duas pessoas olhando, esqueci até o nome do método.\n\nAlguém tem um jeito de treinar que não seja resolver exercício sozinho no quarto?',
  '1 day 3 hours');

select pg_temp.post(3, 'linux-velho', 'tiago', 'text',
  'Notebook de 2009 com 2 GB de RAM: o que ainda dá para fazer com ele',
E'Peguei de um cliente que ia jogar fora. Troquei o HD por um SSD barato e instalei uma distro com ambiente leve.\n\n| Tarefa | Resultado |\n| --- | --- |\n| Texto e planilha | Tranquilo |\n| Navegador com 3 abas | Dá, sem pressa |\n| Vídeo em 480p | Dá |\n| Videochamada | Esquece |\n\nO SSD fez mais diferença que qualquer ajuste de sistema. Se for gastar em uma peça só, é essa.',
  '9 hours');

select pg_temp.post(4, 'varzea', 'davi_ramos', 'text',
  'Domingo tem jogo e falta goleiro. De novo.',
E'Campo de terra atrás da escola, 8h da manhã. Levem água, da última vez a torneira estava seca.\n\nGoleiro não paga o churrasco.',
  '3 hours');

select pg_temp.post(5, 'cinema-nacional', 'yasmin', 'text',
  'Qual filme brasileiro você mostra para quem diz que não gosta de filme brasileiro?',
E'Eu começo por *O Auto da Compadecida*, porque ninguém resiste, e só depois puxo *Que Horas Ela Volta?*.\n\nMeu pai caiu nessa e agora é ele quem me indica.',
  '20 hours');

select pg_temp.post(6, 'cafe-coado', 'otavio', 'text',
  'Meu café melhorou quando parei de mexer na receita e troquei a água',
E'Passei dois meses culpando o moedor. Era a água da torneira, com gosto de cloro.\n\nTestei com filtro de barro da minha avó e pronto: mesma receita, outro café. Antes de comprar equipamento, faça esse teste. É de graça.',
  '2 days');

select pg_temp.post(7, 'plantas', 'lia_prado', 'text',
  'Jiboia com folha amarela: antes de regar mais, enfie o dedo na terra',
E'Nove em cada dez vezes que me mostram uma folha amarela, a terra está encharcada.\n\nDois centímetros de dedo. Se sair úmido, não regue. É isso.',
  '1 day 8 hours');

select pg_temp.post(8, 'jogos-de-sofa', 'tiago', 'text',
  'Regra da casa: quem perde escolhe o próximo jogo',
E'Resolveu a briga aqui. Quem está ganhando não consegue ficar a noite inteira no mesmo jogo, e quem está perdendo para de reclamar porque a culpa passa a ser dele.\n\nQue regras vocês inventaram?',
  '2 days 6 hours');

select pg_temp.post(9, 'padaria', 'davi_ramos', 'text',
  'PROMOÇÃO imperdível na padaria do meu cunhado, chama no privado',
  E'Pão de queijo com 50% de desconto, só hoje!!! Chama no privado que eu mando o endereço.',
  '7 hours');

-- Publicações com imagem. Os arquivos estão em supabase/seed-images e sobem com
-- `npx supabase seed buckets`.
insert into public.posts (id, community_id, author_id, type, title, body, image_path, image_width, image_height, image_alt, created_at)
select v.id::uuid, c.id, pg_temp.who(v.handle), 'image', v.title, v.body,
       pg_temp.who(v.handle)::text || '/' || v.file, v.w, v.h, v.alt, now() - v.age::interval
from (values
  ('20000000-0000-4000-8000-000000000020', 'teclados', 'tiago',
   'Desenhei meu layout antes de soldar qualquer coisa',
   E'65%, setas de verdade e Enter ABNT2, porque cedilha não se negocia.\n\nTecla laranja é Fn. Falta decidir os switches: aceito palpites.',
   'layout-65.webp', 1600, 900, 'Desenho de um teclado de 65% visto de cima, teclas creme e verde-oliva, com uma tecla laranja', '14 hours'),
  ('20000000-0000-4000-8000-000000000021', 'trilhas', 'lia_prado',
   'Fiz o mapa da travessia do fim de semana: 14 km e um arrependimento',
   E'O arrependimento foi a subida logo depois do almoço. No mapa ela parece simpática.\n\nÁgua só no quilômetro 3 e no 11. Entre um e outro, nada.',
   'travessia.webp', 1600, 1200, 'Mapa topográfico com curvas de nível e um trajeto tracejado vermelho que cruza um pico', '1 day 1 hour')
) as v (id, slug, handle, title, body, file, w, h, alt, age)
join public.communities c on c.slug = v.slug;

-- Tier lists --------------------------------------------------------------------------------------------

create function pg_temp.tiers(n int, rows jsonb) returns void language plpgsql as $$
declare
  pid uuid := ('20000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid;
  t record; tid uuid;
begin
  for t in select value, ordinality from jsonb_array_elements(rows) with ordinality loop
    insert into public.tiers (post_id, label, color_key, position)
    values (pid, t.value ->> 0, (t.value ->> 1)::public.tier_color, t.ordinality - 1) returning id into tid;
    insert into public.tier_items (post_id, tier_id, label, position)
    select pid, tid, i.value #>> '{}', i.ordinality - 1
    from jsonb_array_elements(t.value -> 2) with ordinality as i;
  end loop;
end $$;

select pg_temp.post(10, 'padaria', 'otavio', 'tier_list',
  'Tudo que sai do balcão da padaria, em ordem de importância',
  'Vinte anos de balcão. Aceito discutir tudo, menos a posição do pão na chapa.', '11 hours');
select pg_temp.tiers(10, '[
  ["S", "signal", ["Pão na chapa", "Pão francês", "Pão de queijo"]],
  ["A", "violet", ["Coxinha", "Sonho", "Misto-quente", "Média"]],
  ["B", "iris",   ["Broa de milho", "Rosca doce", "Bauru", "Empada", "Pudim"]],
  ["C", "steel",  ["Croissant", "Enroladinho", "Pão de forma", "Suco de caixinha"]]
]');

select pg_temp.post(11, 'cinema-nacional', 'yasmin', 'tier_list',
  'Filmes brasileiros pelo quanto eu revejo, não pelo quanto são importantes',
  'Critério único: se estiver passando agora, eu paro para ver?', '1 day 14 hours');
select pg_temp.tiers(11, '[
  ["Sempre",     "signal", ["O Auto da Compadecida", "Central do Brasil", "Estômago"]],
  ["Quase",      "violet", ["Bacurau", "Que Horas Ela Volta?", "Lisbela e o Prisioneiro", "Cidade de Deus"]],
  ["Às vezes",   "iris",   ["O Homem que Copiava", "Tropa de Elite", "Ainda Estou Aqui"]],
  ["Uma vez só", "steel",  ["Carandiru", "Pixote"]]
]');

select pg_temp.post(12, 'jogos-de-sofa', 'bruna_kato', 'tier_list',
  'Jogos de sofá pela chance de alguém ir embora brava',
  'Testado em família, em condições controladas (Natal).', '2 days 12 hours');
select pg_temp.tiers(12, '[
  ["Risco alto", "signal", ["Mario Party", "Overcooked", "Uno"]],
  ["Discussão",  "violet", ["Mario Kart", "Super Smash Bros.", "FIFA"]],
  ["Tranquilo",  "iris",   ["Gartic", "Just Dance", "Tetris"]],
  ["Dá sono",    "steel",  ["Paciência em dupla"]]
]');

select pg_temp.post(13, 'primeiro-emprego-dev', 'lia_prado', 'tier_list',
  'O que mais me ajudou a conseguir a primeira vaga',
  'Mudei de área aos 31. Isto é a minha experiência, não uma receita.', '3 days');
select pg_temp.tiers(13, '[
  ["Decisivo",  "signal", ["Projeto no ar", "Indicação"]],
  ["Ajudou",    "violet", ["Explicar decisões", "Grupo de estudo", "Inglês de leitura"]],
  ["Um pouco",  "iris",   ["LinkedIn arrumado", "Certificado", "Desafio de algoritmo"]],
  ["Não mudou", "steel",  ["Currículo em 2 colunas", "10 cursos ao mesmo tempo"]]
]');

-- Comentários ---------------------------------------------------------------------------------------------

create function pg_temp.reply(n int, parent int, post int, handle text, body text, age interval) returns void language sql as $$
  insert into public.comments (id, post_id, author_id, parent_comment_id, body, created_at)
  values (('30000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
          ('20000000-0000-4000-8000-0000000000' || lpad(post::text, 2, '0'))::uuid,
          pg_temp.who(handle),
          case when parent > 0 then ('30000000-0000-4000-8000-0000000000' || lpad(parent::text, 2, '0'))::uuid end,
          body, now() - age)
$$;

select pg_temp.reply(1, 0, 1, 'davi_ramos', 'O do link fora do ar doeu. Fui conferir o meu e estava mesmo.', '4 hours 30 minutes');
select pg_temp.reply(2, 1, 1, 'helena', 'Acontece com todo mundo. Coloca um aviso no calendário para abrir uma vez por mês.', '4 hours 10 minutes');
select pg_temp.reply(3, 2, 1, 'tiago', 'Ou um monitor gratuito que manda e-mail quando cai. Dez minutos de configuração.', '3 hours 50 minutes');
select pg_temp.reply(4, 0, 1, 'yasmin', 'Sobre commits: vale reescrever o histórico de um projeto antigo ou deixo como está?', '3 hours');
select pg_temp.reply(5, 4, 1, 'helena', 'Deixa. Melhore o README e siga com commits bons daqui para a frente. Histórico bagunçado que melhora também é uma história.', '2 hours 40 minutes');
select pg_temp.reply(6, 0, 1, 'lia_prado', 'Confirmo o item 4. Na minha entrevista a conversa inteira foi sobre uma decisão que eu tinha escrito no README.', '1 hour');

select pg_temp.reply(7, 0, 2, 'helena', 'Grava a tela explicando em voz alta enquanto resolve. As primeiras três vezes são horríveis. Na quarta você já não trava.', '1 day 1 hour');
select pg_temp.reply(8, 7, 2, 'davi_ramos', 'Horrível é apelido, mas vou tentar.', '1 day');
select pg_temp.reply(9, 0, 2, 'bruna_kato', 'E pode falar "esqueci o nome do método, vou procurar". Quem está avaliando também procura todo dia.', '22 hours');

select pg_temp.reply(10, 0, 10, 'helena', 'Croissant no C é um posicionamento político.', '10 hours');
select pg_temp.reply(11, 10, 10, 'otavio', 'É um posicionamento de quem já comeu croissant de balcão às 6h.', '9 hours 30 minutes');
select pg_temp.reply(12, 0, 10, 'yasmin', 'Pão de queijo dividindo o S com pão francês eu aceito. Média no A, não: sem ela não existe pão na chapa.', '8 hours');
select pg_temp.reply(13, 0, 10, 'davi_ramos', 'Faltou o pingado.', '5 hours');

select pg_temp.reply(14, 0, 20, 'bruna_kato', 'Switch linear para quem divide quarto. Aprendi do jeito difícil.', '12 hours');
select pg_temp.reply(15, 0, 20, 'otavio', 'Essa tecla laranja está pedindo para ser apertada.', '6 hours');
select pg_temp.reply(16, 0, 5, 'otavio', 'Estômago. Ninguém espera, todo mundo termina com fome.', '18 hours');
select pg_temp.reply(17, 16, 5, 'yasmin', 'Fome e um pouco de medo.', '17 hours');
select pg_temp.reply(18, 0, 5, 'helena', 'Lisbela. Assisto de novo só pela trilha.', '15 hours');
select pg_temp.reply(19, 0, 12, 'davi_ramos', 'Uno não é jogo, é teste de caráter.', '2 days');
select pg_temp.reply(20, 0, 3, 'demo', 'O SSD salvou o meu também. Hoje ele é o computador de receitas da cozinha.', '6 hours');
select pg_temp.reply(21, 0, 4, 'otavio', 'Vou, mas aviso que saio do forno às 7h e chego dormindo.', '2 hours');
select pg_temp.reply(22, 0, 21, 'yasmin', 'A subida depois do almoço é sempre a mesma pessoa que planeja, né?', '20 hours');
select pg_temp.reply(23, 22, 21, 'lia_prado', 'Sempre. E ela nunca aprende.', '19 hours');

-- Votos ---------------------------------------------------------------------------------------------------------
-- Uma letra por pessoa, na ordem de seed_people: + a favor, - contra, . não votou.

insert into public.votes (post_id, user_id, value)
select ('20000000-0000-4000-8000-0000000000' || lpad(v.post::text, 2, '0'))::uuid, pg_temp.who(s.handle),
       case substr(v.marks, s.n, 1) when '+' then 1 else -1 end
from (values
  (1,  '+.++++++'), (2,  '.+++.+.+'), (3,  '++.+..++'), (4,  '..+..++.'), (5,  '.++++.+-'),
  (6,  '.+.+.+.+'), (7,  '.+...+..'), (8,  '.+.++...'), (9,  '..-.+-.-'), (10, '++-+++.+'),
  (11, '.+++-.+.'), (12, '+.+.++.+'), (13, '++++.+..'), (20, '+++++.+.'), (21, '.++..+++')
) as v (post, marks)
join seed_people s on substr(v.marks, s.n, 1) in ('+', '-');

-- Uma denúncia aberta, para a fila de moderação ter o que mostrar ----------------------------------------------------

insert into public.reports (reporter_id, target_type, target_id, reason, details, created_at)
values
  (pg_temp.who('yasmin'), 'post', '20000000-0000-4000-8000-000000000009', 'spam', 'Terceira vez esta semana.', now() - interval '5 hours'),
  (pg_temp.who('tiago'),  'post', '20000000-0000-4000-8000-000000000009', 'off_rules', '', now() - interval '4 hours');
