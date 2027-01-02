import type { FeedPost } from '../app/core/models';

/** Uma publicação qualquer, para o teste escrever só o que importa nele. */
export function fakePost(changes: Partial<FeedPost> = {}): FeedPost {
  return {
    id: 'post-1',
    type: 'text',
    title: 'Um título',
    excerpt: 'Um texto.',
    is_truncated: false,
    image_path: null,
    image_width: null,
    image_height: null,
    image_alt: '',
    up_count: 0,
    down_count: 0,
    score: 0,
    comment_count: 0,
    hot_rank: 0,
    created_at: '2026-12-22T12:00:00Z',
    updated_at: null,
    removed_at: null,
    deleted_at: null,
    community_id: 'community-1',
    community_slug: 'cafe-coado',
    community_name: 'Café coado',
    community_color: null,
    community_icon_path: null,
    author_id: 'author-1',
    author_username: 'nina',
    author_name: 'Nina',
    author_avatar_path: null,
    my_vote: 0,
    in_my_orbit: false,
    tiers: null,
    origin: null,
    ...changes,
  };
}
