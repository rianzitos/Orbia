import { type Point, arcPath } from '../../shared/orbit-math';

/** Um desenho na gramática da marca: traços em volta de um centro e um ponto. */
export interface Mark {
  paths: string[];
  dot: Point;
}

export interface Rule {
  /** Vai na URL (/regras#respeito), então não muda depois de publicado. */
  id: string;
  /** Nome curto, preso ao aro do disco. */
  label: string;
  title: string;
  text: string;
  allowed: string;
  forbidden: string;
  mark: Mark;
}

/**
 * Mude esta data quando o sentido de uma regra mudar. Ela aparece no fim da página e fica
 * guardada na conta de quem aceitou, para saber qual texto a pessoa leu.
 */
export const RULES_VERSION = '2027-01-01';

export const RULES: readonly Rule[] = [
  {
    id: 'respeito',
    label: 'Respeito',
    title: 'Discorde da ideia, não da pessoa',
    text: 'Discussão boa tem briga de argumento. Ofensa, perseguição e ameaça não entram, nem em tom de brincadeira.',
    allowed: '“Colocar esse jogo no S é loucura. O final estraga tudo.”',
    forbidden: '“Só podia ser você. Todo post seu é um lixo.”',
    // Dois lados em volta do mesmo centro.
    mark: {
      paths: [arcPath(20, 20, 15, 115, 245), arcPath(20, 20, 15, -65, 65)],
      dot: { x: 20, y: 20 },
    },
  },
  {
    id: 'odio',
    label: 'Sem ódio',
    title: 'Ninguém vira alvo por ser quem é',
    text: 'Raça, cor, origem, religião, gênero, orientação sexual, deficiência: nada disso é motivo para atacar alguém. Vale para texto, imagem, nome de usuário e até nome de categoria em tier list.',
    allowed: 'Falar sobre preconceito, denunciar, contar o que você viveu.',
    forbidden: 'Diminuir um grupo de pessoas, ou montar um ranking dele.',
    // O anel fechado, com o ponto do lado de fora.
    mark: {
      paths: [arcPath(17, 23, 12, 0, 180), arcPath(17, 23, 12, 180, 360)],
      dot: { x: 34, y: 6 },
    },
  },
  {
    id: 'privacidade',
    label: 'Privacidade',
    title: 'Não mostre o que é da vida dos outros',
    text: 'Endereço, telefone, documento, foto íntima, conversa particular: só com a permissão de quem aparece.',
    allowed: 'Publicar um print com nomes e fotos cobertos.',
    forbidden: 'Postar o perfil de alguém e chamar gente para ir atrás.',
    // O ponto guardado no meio, com um anel em volta do outro.
    mark: {
      paths: [
        arcPath(20, 20, 16, -60, 120),
        arcPath(20, 20, 16, 120, 240),
        arcPath(20, 20, 9, 30, 330),
      ],
      dot: { x: 20, y: 20 },
    },
  },
  {
    id: 'aviso',
    label: 'Aviso antes',
    title: 'Avise antes do que pesa',
    text: 'Spoiler ou tema delicado: diga no título. O feed já mostra a imagem e o começo do texto, então deixe o que pesa mais para baixo. Pornografia e violência explícita ficam de fora. Conteúdo sexual com menor de idade é crime, e não existe aviso que resolva.',
    allowed: '“Com spoiler: por que o final me decepcionou”',
    forbidden: 'Contar o final no título.',
    // Um ponto de exclamação dentro da órbita.
    mark: {
      paths: [arcPath(20, 20, 16, -50, 230), 'M20 11V21'],
      dot: { x: 20, y: 28 },
    },
  },
  {
    id: 'spam',
    label: 'Sem spam',
    title: 'Venha conversar, não só divulgar',
    text: 'Mostrar o que você fez é bem-vindo onde o assunto combina. Espalhar o mesmo link por todo lado ou vender sem dizer que é venda, não.',
    allowed: '“Fiz este jogo. O que acham do controle?”',
    forbidden: 'A mesma propaganda em cinco comunidades no mesmo dia.',
    // Ondas saindo de um ponto só.
    mark: {
      paths: [
        arcPath(7, 20, 10, -48, 48),
        arcPath(7, 20, 18.5, -48, 48),
        arcPath(7, 20, 27, -48, 48),
      ],
      dot: { x: 8, y: 20 },
    },
  },
  {
    id: 'credito',
    label: 'Crédito',
    title: 'Diga de quem é',
    text: 'Texto, desenho, foto, tier list: se não foi você que fez, conte quem fez e, se der, coloque o link.',
    allowed: '“A arte é da Marina, o link está no fim.”',
    forbidden: 'Cortar a assinatura de um desenho e publicar como seu.',
    // Do ponto sai uma linha que volta até a origem.
    mark: {
      paths: [
        arcPath(14, 26, 8.5, 0, 180),
        arcPath(14, 26, 8.5, 180, 310),
        'M22.5 26C22.5 15 26 9 33 8',
      ],
      dot: { x: 33, y: 8 },
    },
  },
  {
    id: 'voto',
    label: 'Voto honesto',
    title: 'Uma pessoa, um voto',
    text: 'O anel em volta do número só diz a verdade se cada voto for de alguém. Não crie contas para votar em você, não combine votos e não se passe por outra pessoa ou pela moderação.',
    allowed: 'Usar um apelido, sem contar seu nome verdadeiro.',
    forbidden: 'Abrir uma segunda conta para aprovar a própria tier list.',
    // Uma pessoa: o ponto é a cabeça, o arco são os ombros.
    mark: {
      paths: [arcPath(20, 35, 13, 195, 345)],
      dot: { x: 20, y: 12.5 },
    },
  },
];

/** A última parada do disco não é uma regra: conta o que acontece depois. */
export const CONSEQUENCES: Pick<Rule, 'id' | 'label' | 'title' | 'mark'> = {
  id: 'descumpriu',
  label: 'Descumpriu?',
  title: 'E quando alguém descumpre?',
  // O ponto caindo pela abertura do anel.
  mark: {
    paths: [arcPath(20, 17, 14, 130, 410)],
    dot: { x: 20, y: 35 },
  },
};
