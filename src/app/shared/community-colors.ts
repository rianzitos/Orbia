import type { CommunityColor } from '../core/models';
import { hash } from './orbit-math';

export interface CommunityPalette {
  /** Como a cor se chama para quem escolhe. */
  name: string;
  /** O disco e o fundo do banner. Texto branco pequeno passa de 4,5:1 em todas. */
  deep: string;
  /** As faixas do banner, perto do centro. Só texto branco grande fica por cima. */
  mid: string;
  /** Os anéis do símbolo no banner e o símbolo inteiro no tema escuro. */
  light: string;
  /** O que foge da cor: o ponto do símbolo e as pessoas em volta. */
  sun: string;
}

/**
 * As cores das comunidades. O banco guarda só a chave ("orange"), então dá para ajustar um tom
 * aqui sem mexer em nenhuma comunidade. Ciano não entra: na ORBIA, ele quer dizer "você".
 */
export const COMMUNITY_COLORS: Record<CommunityColor, CommunityPalette> = {
  red: { name: 'Vermelho', deep: '#c6202e', mid: '#ec4a47', light: '#ffb9aa', sun: '#ffe6bf' },
  orange: { name: 'Laranja', deep: '#bd4b08', mid: '#e66616', light: '#ffc685', sun: '#fff2d6' },
  yellow: { name: 'Amarelo', deep: '#946400', mid: '#b98000', light: '#ffd95f', sun: '#fff4c4' },
  green: { name: 'Verde', deep: '#14763a', mid: '#1f9c4d', light: '#a9ecae', sun: '#f8f7a4' },
  teal: { name: 'Turquesa', deep: '#0d7466', mid: '#1c9683', light: '#a3ecd4', sun: '#ffebb5' },
  blue: { name: 'Azul', deep: '#1663c4', mid: '#3886ec', light: '#b8daff', sun: '#ffe391' },
  violet: { name: 'Violeta', deep: '#5457e5', mid: '#7c7ff5', light: '#cfceff', sun: '#ffd6ec' },
  pink: { name: 'Rosa', deep: '#c01d74', mid: '#ea4896', light: '#ffc0dc', sun: '#ffe6ae' },
};

export const COMMUNITY_COLOR_KEYS = Object.keys(COMMUNITY_COLORS) as CommunityColor[];

/** A cor escolhida pela moderação ou, sem escolha, a que sai do endereço. */
export function communityColor(slug: string, chosen: CommunityColor | null): CommunityColor {
  return chosen ?? COMMUNITY_COLOR_KEYS[hash(slug) % COMMUNITY_COLOR_KEYS.length];
}
