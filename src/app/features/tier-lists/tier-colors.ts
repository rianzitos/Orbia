import type { TierColor } from '../../core/models';

/**
 * Cores das categorias, todas da família da marca. O banco guarda só a chave ("violet"),
 * então dá para ajustar um tom aqui sem mexer em nenhuma tier list já publicada.
 */
export const TIER_COLORS: Record<TierColor, { name: string; fill: string; ink: string }> = {
  signal: { name: 'Ciano', fill: '#22d3ee', ink: '#0b0f19' },
  violet: { name: 'Violeta', fill: '#8385f7', ink: '#0b0f19' },
  iris: { name: 'Lilás', fill: '#c3c5ff', ink: '#0b0f19' },
  mist: { name: 'Névoa', fill: '#dde2eb', ink: '#0b0f19' },
  steel: { name: 'Aço', fill: '#8f9ab3', ink: '#0b0f19' },
  ink: { name: 'Grafite', fill: '#4f5b75', ink: '#f9fafb' },
};

export const TIER_COLOR_KEYS = Object.keys(TIER_COLORS) as TierColor[];
