import { computed, signal } from '@angular/core';
import type { Tier, TierColor, TierItem } from '../../core/models';
import { TIER_COLOR_KEYS } from './tier-colors';

export const MAX_ITEMS = 60;
export const MAX_TIERS = 8;
export const MIN_TIERS = 2;
export const ITEM_LENGTH = 40;
export const TIER_LENGTH = 16;

/** O "lugar" dos itens que ainda não foram classificados. */
export const POOL = 'pool';

export interface DraftItem extends TierItem {
  id: string;
  isUploading?: boolean;
}

export interface DraftTier {
  id: string;
  label: string;
  color_key: TierColor;
  items: DraftItem[];
}

interface State {
  tiers: DraftTier[];
  pool: DraftItem[];
}

const DEFAULT_LABELS = ['S', 'A', 'B', 'C'];

/**
 * A tier list enquanto está sendo montada.
 *
 * Não conhece a tela nem o servidor: recebe um pedido ("mova este item para lá") e
 * devolve um estado novo. Por isso dá para testar cada regra sem abrir o navegador.
 */
export class TierDraft {
  private readonly state = signal<State>({
    tiers: DEFAULT_LABELS.map((label, index) => this.newTier(label, TIER_COLOR_KEYS[index])),
    pool: [],
  });

  readonly tiers = computed(() => this.state().tiers);
  readonly pool = computed(() => this.state().pool);
  readonly ranked = computed(() => this.tiers().reduce((sum, tier) => sum + tier.items.length, 0));
  readonly total = computed(() => this.ranked() + this.pool().length);
  readonly uploading = computed(
    () => this.allItems().filter((item) => item.isUploading === true).length,
  );
  readonly canAddTier = computed(() => this.tiers().length < MAX_TIERS);
  readonly canRemoveTier = computed(() => this.tiers().length > MIN_TIERS);

  /** O que falta para publicar, ou null se está pronta. */
  readonly problem = computed(() => {
    if (this.tiers().some((tier) => tier.label.trim() === '')) {
      return 'Dê um nome para cada categoria.';
    }
    if (this.ranked() === 0) {
      return 'Coloque pelo menos um item em alguma categoria.';
    }
    if (this.uploading() > 0) {
      return 'As imagens ainda estão subindo. Espere um instante e tente de novo.';
    }
    return null;
  });

  // Toda imagem da pessoa que já passou pelo rascunho. No fim, as que sobraram são apagadas.
  // As que vieram da lista de outra pessoa ficam de fora até terem uma cópia. Ver adopt().
  private readonly seenPaths = new Set<string>();
  // Cada prévia segura o arquivo na memória até alguém liberar. Ver close().
  private readonly previews = new Set<string>();
  private closed = false;

  // O estado de partida. Como toda mudança cria um objeto novo, comparar a referência
  // basta para saber se a pessoa mexeu em algo.
  private pristine = this.state();

  isTouched(): boolean {
    return this.state() !== this.pristine;
  }

  load(tiers: Tier[], pool: TierItem[]): void {
    const withId = (item: TierItem): DraftItem => {
      if (item.image_path) {
        this.seenPaths.add(item.image_path);
      }
      return { ...item, id: crypto.randomUUID() };
    };
    this.state.set({
      tiers: tiers.map((tier) => ({
        ...tier,
        id: crypto.randomUUID(),
        items: tier.items.map(withId),
      })),
      pool: pool.map(withId),
    });
    this.pristine = this.state();
  }

  /**
   * Começa uma versão da tier list de outra pessoa: as mesmas categorias, vazias, e todos os
   * itens por classificar. Em ordem alfabética, para a opinião de lá não influenciar a daqui.
   */
  startFrom(tiers: Tier[], pool: TierItem[]): void {
    const items = [...tiers.flatMap((tier) => tier.items), ...pool];
    this.state.set({
      tiers: tiers.map(({ label, color_key }) => this.newTier(label, color_key)),
      pool: items
        .map((item) => ({ ...item, id: crypto.randomUUID() }))
        .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { numeric: true })),
    });
    this.pristine = this.state();
  }

  /** Imagens que ainda são de outra pessoa. Precisam de uma cópia antes de publicar. */
  borrowedPaths(): string[] {
    const paths = this.allItems().flatMap((item) => item.image_path ?? []);
    return [...new Set(paths)].filter((path) => !this.seenPaths.has(path));
  }

  /** Troca a imagem emprestada pela cópia. Sem cópia (a original sumiu), fica só o nome. */
  adopt(borrowed: string, copy: string | null): void {
    if (copy) {
      this.seenPaths.add(copy);
    }
    this.mapLists((items) =>
      items.map((item) => (item.image_path === borrowed ? { ...item, image_path: copy } : item)),
    );
  }

  /** O rascunho no formato que o banco entende, sem os ids que só a tela usa. */
  snapshot(): { tiers: Tier[]; pool: TierItem[] } {
    const withoutId = ({ label, image_path }: DraftItem): TierItem => ({ label, image_path });
    return {
      tiers: this.tiers().map(({ label, color_key, items }) => ({
        label: label.trim(),
        color_key,
        items: items.map(withoutId),
      })),
      pool: this.pool().map(withoutId),
    };
  }

  /** Um item por linha. Devolve quantos ficaram de fora por causa do limite. */
  addItems(text: string): number {
    const labels = text
      .split('\n')
      .map((line) => line.trim().slice(0, ITEM_LENGTH).trim())
      .filter((line) => line !== '');
    const accepted = labels.slice(0, MAX_ITEMS - this.total());
    this.state.update((state) => ({
      ...state,
      pool: [
        ...state.pool,
        ...accepted.map((label) => ({ id: crypto.randomUUID(), label, image_path: null })),
      ],
    }));
    return labels.length - accepted.length;
  }

  /**
   * Um item por nome, à espera da imagem. Devolve os ids na ordem recebida; vêm menos ids
   * que nomes quando o limite não deixa entrar todos.
   */
  addImages(labels: string[], listId = POOL): string[] {
    const items = labels.slice(0, MAX_ITEMS - this.total()).map((label): DraftItem => ({
      id: crypto.randomUUID(),
      label: label.slice(0, ITEM_LENGTH).trim(),
      image_path: null,
      isUploading: true,
    }));
    const target = this.tiers().some((tier) => tier.id === listId) ? listId : POOL;
    this.mapLists((current, id) => (id === target ? [...current, ...items] : current));
    return items.map((item) => item.id);
  }

  /** `listId` é o id de uma categoria ou POOL. Sem `index`, vai para o fim. */
  moveItem(itemId: string, listId: string, index = Infinity): void {
    const item = this.findItem(itemId);
    if (!item || (listId !== POOL && !this.tiers().some((tier) => tier.id === listId))) {
      return;
    }
    this.mapLists((items, id) => {
      const others = items.filter((other) => other.id !== itemId);
      if (id !== listId) {
        return others;
      }
      const at = Math.min(Math.max(index, 0), others.length);
      return [...others.slice(0, at), item, ...others.slice(at)];
    });
  }

  /** Anda uma posição dentro da mesma lista: -1 para antes, 1 para depois. */
  nudgeItem(itemId: string, step: -1 | 1): void {
    const listId = this.listOf(itemId);
    if (listId) {
      const items = this.itemsIn(listId);
      this.moveItem(itemId, listId, items.findIndex((item) => item.id === itemId) + step);
    }
  }

  removeItem(itemId: string): void {
    this.mapLists((items) => items.filter((item) => item.id !== itemId));
  }

  /** Nome vazio não vale: o item fica com o que já tinha. */
  renameItem(itemId: string, label: string): void {
    const name = label.slice(0, ITEM_LENGTH).trim();
    if (name) {
      this.editItem(itemId, { label: name });
    }
  }

  startUpload(itemId: string): void {
    this.editItem(itemId, { isUploading: true });
  }

  /** Mostra a imagem nova antes de ela subir. A antiga só é trocada quando o envio dá certo. */
  showPreview(itemId: string, preview: string): void {
    this.previews.add(preview);
    this.editItem(itemId, { preview });
  }

  /** `path` nulo quer dizer que o envio falhou: volta a imagem de antes, ou só o nome. */
  finishUpload(itemId: string, path: string | null): void {
    if (path) {
      this.seenPaths.add(path);
      this.editItem(itemId, { image_path: path, isUploading: false });
    } else {
      this.editItem(itemId, { preview: undefined, isUploading: false });
    }
  }

  removeImage(itemId: string): void {
    this.editItem(itemId, { image_path: null, preview: undefined });
  }

  /** A pessoa saiu da página. Um envio que terminar depois disso não tem mais dono. */
  close(): void {
    this.closed = true;
    this.previews.forEach((url) => URL.revokeObjectURL(url));
  }

  isClosed(): boolean {
    return this.closed;
  }

  addTier(): void {
    if (this.canAddTier()) {
      const color = TIER_COLOR_KEYS[this.tiers().length % TIER_COLOR_KEYS.length];
      this.state.update((state) => ({
        ...state,
        tiers: [...state.tiers, this.newTier('', color)],
      }));
    }
  }

  /** Os itens da categoria não somem: voltam para os que faltam classificar. */
  removeTier(tierId: string): void {
    if (this.canRemoveTier()) {
      this.state.update(({ tiers, pool }) => ({
        tiers: tiers.filter((tier) => tier.id !== tierId),
        pool: [...pool, ...(tiers.find((tier) => tier.id === tierId)?.items ?? [])],
      }));
    }
  }

  editTier(tierId: string, changes: Partial<Pick<DraftTier, 'label' | 'color_key'>>): void {
    this.state.update((state) => ({
      ...state,
      tiers: state.tiers.map((tier) => (tier.id === tierId ? { ...tier, ...changes } : tier)),
    }));
  }

  moveTier(tierId: string, step: -1 | 1): void {
    this.state.update((state) => {
      const from = state.tiers.findIndex((tier) => tier.id === tierId);
      const to = from + step;
      if (from < 0 || to < 0 || to >= state.tiers.length) {
        return state;
      }
      const tiers = [...state.tiers];
      [tiers[from], tiers[to]] = [tiers[to], tiers[from]];
      return { ...state, tiers };
    });
  }

  labels(): string[] {
    return this.allItems().map((item) => item.label);
  }

  findItem(itemId: string): DraftItem | undefined {
    return this.allItems().find((item) => item.id === itemId);
  }

  listOf(itemId: string): string | undefined {
    if (this.pool().some((item) => item.id === itemId)) {
      return POOL;
    }
    return this.tiers().find((tier) => tier.items.some((item) => item.id === itemId))?.id;
  }

  /** Imagens enviadas que não estão em `kept` e podem ser apagadas. */
  leftoverPaths(kept: { tiers: Tier[]; pool: TierItem[] }): string[] {
    const used = new Set(
      [kept.pool, ...kept.tiers.map((tier) => tier.items)].flat().map((item) => item.image_path),
    );
    return [...this.seenPaths].filter((path) => !used.has(path));
  }

  private allItems(): DraftItem[] {
    return [this.pool(), ...this.tiers().map((tier) => tier.items)].flat();
  }

  private editItem(itemId: string, changes: Partial<DraftItem>): void {
    this.mapLists((items) =>
      items.map((item) => (item.id === itemId ? { ...item, ...changes } : item)),
    );
  }

  private itemsIn(listId: string): DraftItem[] {
    return listId === POOL
      ? this.pool()
      : (this.tiers().find((tier) => tier.id === listId)?.items ?? []);
  }

  private mapLists(change: (items: DraftItem[], listId: string) => DraftItem[]): void {
    this.state.update(({ tiers, pool }) => ({
      tiers: tiers.map((tier) => ({ ...tier, items: change(tier.items, tier.id) })),
      pool: change(pool, POOL),
    }));
  }

  private newTier(label: string, color_key: TierColor): DraftTier {
    return { id: crypto.randomUUID(), label, color_key, items: [] };
  }
}
