import { TestBed } from '@angular/core/testing';
import { SUPABASE } from '../../core/supabase';
import { Notifications } from './notifications';

const row = (comment_id: string, is_new: boolean) => ({
  kind: 'reply',
  post_id: 'post-1',
  post_title: 'Um título',
  comment_id,
  excerpt: 'Oi',
  actor_username: 'nina',
  actor_name: 'Nina',
  actor_avatar_path: null,
  vote_count: null,
  happened_at: `2027-01-02T12:00:00Z ${comment_id}`,
  is_new,
});

describe('Notifications', () => {
  let answers: Record<string, unknown>;
  const rpc = vi.fn<(name: string, args?: unknown) => Promise<{ data: unknown; error: null }>>();
  let notifications: Notifications;

  beforeEach(() => {
    answers = {};
    rpc.mockReset();
    rpc.mockImplementation((name) => Promise.resolve({ data: answers[name] ?? null, error: null }));
    TestBed.configureTestingModule({ providers: [{ provide: SUPABASE, useValue: { rpc } }] });
    notifications = TestBed.inject(Notifications);
  });

  const news = async () => (await notifications.open()).filter((n) => n.isNew).map((n) => n.key[0]);

  it('marca como visto até a mais nova da lista, e não até agora', async () => {
    answers = { my_notifications: [row('b', true), row('a', false)] };
    await notifications.open();
    expect(rpc).toHaveBeenCalledWith('see_notifications', { p_until: '2027-01-02T12:00:00Z b' });
  });

  it('não escreve no banco quando não há nada novo', async () => {
    answers = { my_notifications: [row('a', false)] };
    await notifications.open();
    expect(rpc).not.toHaveBeenCalledWith('see_notifications', expect.anything());
  });

  it('ao voltar, só a que foi aberta deixa de ser nova', async () => {
    answers = { my_notifications: [row('b', true), row('a', true)] };
    const [first] = await notifications.open();
    notifications.follow(first);

    answers = { my_notifications: [row('b', false), row('a', false)] };
    expect(await news()).toEqual(['a']);
  });

  it('esquece tudo quando a pessoa sai da conta', async () => {
    answers = { my_notifications: [row('a', true)], unread_notifications: 4 };
    await notifications.open();
    await notifications.refresh();
    expect(notifications.unread()).toBe(4);

    notifications.forget();
    expect(notifications.unread()).toBe(0);
    answers = { my_notifications: [row('a', false)] };
    expect(await news()).toEqual([]);
  });

  it('ignora a contagem que chega atrasada', async () => {
    let answer!: (result: { data: unknown; error: null }) => void;
    rpc.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const late = notifications.refresh();
    answers = { unread_notifications: 1 };
    await notifications.refresh();

    answer({ data: 9, error: null });
    await late;
    expect(notifications.unread()).toBe(1);
  });
});
