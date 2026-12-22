import { TestBed } from '@angular/core/testing';
import { fakePost } from '../../../testing/fakes';
import { type FeedPage, Posts } from '../posts/posts';
import { FeedStore } from './feed-store';

describe('FeedStore', () => {
  const feed = vi.fn<(...args: unknown[]) => Promise<FeedPage>>();
  let store: FeedStore;

  beforeEach(() => {
    feed.mockReset();
    TestBed.configureTestingModule({
      providers: [FeedStore, { provide: Posts, useValue: { feed } }],
    });
    store = TestBed.inject(FeedStore);
  });

  const page = (ids: string[], hasNext = false): FeedPage => ({
    posts: ids.map((id) => fakePost({ id })),
    next: hasNext ? { value: 1, id: ids.at(-1)! } : null,
  });
  const ids = () => store.posts().map((post) => post.id);

  it('soma as páginas na ordem', async () => {
    feed.mockResolvedValueOnce(page(['a', 'b'], true)).mockResolvedValueOnce(page(['c']));
    await store.open({ sort: 'hot' });
    expect(store.hasMore()).toBe(true);
    await store.more();
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(store.hasMore()).toBe(false);
  });

  it('ignora a resposta atrasada de um filtro que já mudou', async () => {
    let answerLate!: (value: FeedPage) => void;
    feed.mockReturnValueOnce(new Promise((resolve) => (answerLate = resolve)));
    feed.mockResolvedValueOnce(page(['certa']));

    const slow = store.open({ sort: 'hot' });
    await store.open({ sort: 'recent' });
    answerLate(page(['atrasada']));
    await slow;

    expect(ids()).toEqual(['certa']);
  });

  it('mantém o que já estava na tela quando a próxima página falha', async () => {
    feed
      .mockResolvedValueOnce(page(['a'], true))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await store.open({ sort: 'hot' });
    await store.more();
    expect(ids()).toEqual(['a']);
    expect(store.error()?.kind).toBe('offline');

    feed.mockResolvedValueOnce(page(['b']));
    await store.retry();
    expect(ids()).toEqual(['a', 'b']);
    expect(store.error()).toBeNull();
  });

  it('sabe a diferença entre vazio e carregando', async () => {
    feed.mockResolvedValueOnce(page([]));
    expect(store.isEmpty()).toBe(false);
    await store.open({ sort: 'hot' });
    expect(store.isEmpty()).toBe(true);
  });
});
