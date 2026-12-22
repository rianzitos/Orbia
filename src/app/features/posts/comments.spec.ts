import { type PostComment, buildThread } from './comments';

function comment(id: string, parent: string | null = null): PostComment {
  return {
    id,
    parent_comment_id: parent,
    author_id: 'nina',
    body: id,
    depth: 0,
    created_at: '2026-12-22T12:00:00Z',
    updated_at: null,
    deleted_at: null,
    removed_at: null,
    author: { username: 'nina', display_name: 'Nina', avatar_path: null },
  } as PostComment;
}

describe('buildThread', () => {
  it('pendura cada resposta em quem ela responde', () => {
    const [first, second] = buildThread([
      comment('a'),
      comment('b'),
      comment('a1', 'a'),
      comment('a1x', 'a1'),
    ]);
    expect(first.replies.map((reply) => reply.id)).toEqual(['a1']);
    expect(first.replies[0].replies.map((reply) => reply.id)).toEqual(['a1x']);
    expect(second.replies).toEqual([]);
  });

  it('funciona mesmo se a resposta vier antes do original', () => {
    const [root, ...others] = buildThread([comment('a1', 'a'), comment('a')]);
    expect(others).toEqual([]);
    expect(root.replies[0].id).toBe('a1');
  });

  it('não perde respostas sem original', () => {
    expect(buildThread([comment('órfã', 'sumiu')])).toHaveLength(1);
  });
});
