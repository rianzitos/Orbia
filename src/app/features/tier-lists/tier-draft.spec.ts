import { MAX_ITEMS, MAX_TIERS, POOL, TierDraft } from './tier-draft';

describe('TierDraft', () => {
  let draft: TierDraft;
  const labels = (listId: string) =>
    (listId === POOL ? draft.pool() : draft.tiers().find((tier) => tier.id === listId)!.items).map(
      (item) => item.label,
    );
  const idOf = (label: string) =>
    [...draft.pool(), ...draft.tiers().flatMap((tier) => tier.items)].find(
      (item) => item.label === label,
    )!.id;

  beforeEach(() => {
    draft = new TierDraft();
    draft.addItems('Pudim\n\n  Broa  \nSonho');
  });

  it('aceita um item por linha e ignora linhas vazias', () => {
    expect(labels(POOL)).toEqual(['Pudim', 'Broa', 'Sonho']);
  });

  it('respeita o limite e conta quantos ficaram de fora', () => {
    const many = Array.from({ length: MAX_ITEMS }, (_, i) => `item ${i}`).join('\n');
    expect(draft.addItems(many)).toBe(3);
    expect(draft.total()).toBe(MAX_ITEMS);
  });

  it('move para uma categoria, na posição pedida', () => {
    const [s] = draft.tiers();
    draft.moveItem(idOf('Pudim'), s.id);
    draft.moveItem(idOf('Broa'), s.id, 0);
    expect(labels(s.id)).toEqual(['Broa', 'Pudim']);
    expect(labels(POOL)).toEqual(['Sonho']);
  });

  it('não perde o item quando o destino não existe', () => {
    draft.moveItem(idOf('Pudim'), 'categoria-que-sumiu');
    expect(draft.total()).toBe(3);
  });

  it('troca a ordem dentro da mesma lista e para nas pontas', () => {
    draft.nudgeItem(idOf('Pudim'), 1);
    expect(labels(POOL)).toEqual(['Broa', 'Pudim', 'Sonho']);
    draft.nudgeItem(idOf('Broa'), -1);
    expect(labels(POOL)).toEqual(['Broa', 'Pudim', 'Sonho']);
  });

  it('devolve os itens quando a categoria é excluída', () => {
    const [s] = draft.tiers();
    draft.moveItem(idOf('Pudim'), s.id);
    draft.removeTier(s.id);
    expect(labels(POOL)).toEqual(['Broa', 'Sonho', 'Pudim']);
  });

  it('fica sempre entre 2 e 8 categorias', () => {
    for (let i = 0; i < 10; i++) draft.addTier();
    expect(draft.tiers()).toHaveLength(MAX_TIERS);
    for (let i = 0; i < 10; i++) draft.removeTier(draft.tiers()[0].id);
    expect(draft.tiers()).toHaveLength(2);
  });

  it('só libera a publicação com nomes e pelo menos um item classificado', () => {
    expect(draft.problem()).toContain('item');
    draft.moveItem(idOf('Pudim'), draft.tiers()[0].id);
    expect(draft.problem()).toBeNull();
    draft.editTier(draft.tiers()[1].id, { label: '  ' });
    expect(draft.problem()).toContain('nome');
  });

  it('carregar e salvar devolve a mesma coisa', () => {
    const saved = {
      tiers: [
        {
          label: 'Amo',
          color_key: 'signal' as const,
          items: [{ label: 'Pudim', image_path: 'x/1.webp' }],
        },
        { label: 'Passo', color_key: 'steel' as const, items: [] },
      ],
      pool: [{ label: 'Broa', image_path: null }],
    };
    draft.load(saved.tiers, saved.pool);
    expect(draft.isTouched()).toBe(false);
    expect(draft.snapshot()).toEqual(saved);
  });

  it('sabe quais imagens sobraram', () => {
    draft.setImage(idOf('Pudim'), 'x/velha.webp');
    draft.setImage(idOf('Pudim'), 'x/nova.webp');
    expect(draft.leftoverPaths(draft.snapshot())).toEqual(['x/velha.webp']);
  });
});
