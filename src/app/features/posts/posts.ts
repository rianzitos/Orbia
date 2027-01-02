import { Service, inject } from '@angular/core';
import type { Database } from '../../core/database.types';
import { toAppError, unwrap } from '../../core/errors';
import type { StoredImage } from '../../core/images';
import type {
  FeedPost,
  FeedSort,
  PostDetail,
  Tier,
  TierItem,
  Vote,
  VoteTally,
} from '../../core/models';
import { SUPABASE } from '../../core/supabase';

export interface FeedQuery {
  sort: FeedSort;
  communityId?: string;
  authorId?: string;
  /** Só comunidades de que a pessoa participa. */
  onlyMine?: boolean;
}

/** Onde a última página terminou: o valor da ordenação e o id que desempata. */
export interface Cursor {
  value: string | number;
  id: string;
}

export interface FeedPage {
  posts: FeedPost[];
  next: Cursor | null;
}

export interface TextPost {
  id: string;
  communityId: string;
  title: string;
  body: string;
}

export interface ImagePost extends TextPost {
  image: StoredImage;
  alt: string;
}

export interface TierListPost extends TextPost {
  tiers: Tier[];
  pool: TierItem[];
  /** A publicação de que esta é uma versão. Só vale ao criar. */
  originId?: string;
}

type PostInsert = Database['public']['Tables']['posts']['Insert'];

const PAGE_SIZE = 12;

// Por qual coluna cada ordenação ordena. O satisfies obriga a ter uma linha para cada
// FeedSort: criou uma ordenação nova, o TypeScript aponta para cá.
const SORT_COLUMN = {
  hot: 'hot_rank',
  recent: 'created_at',
} as const satisfies Record<FeedSort, keyof FeedPost>;

// O feed pede coluna por coluna para não baixar o texto completo de cada publicação.
const FEED_COLUMNS =
  'id, type, title, excerpt, is_truncated, image_path, image_width, image_height, image_alt, ' +
  'up_count, down_count, score, comment_count, hot_rank, created_at, updated_at, removed_at, ' +
  'deleted_at, community_id, community_slug, community_name, community_color, community_icon_path, ' +
  'author_id, author_username, author_name, author_avatar_path, my_vote, in_my_orbit, tiers, origin';

@Service()
export class Posts {
  private readonly db = inject(SUPABASE);

  /**
   * Uma página do feed. A paginação é por cursor ("a partir desta publicação") e não
   * por número: se alguém publicar enquanto a pessoa rola, nada se repete nem some.
   */
  async feed(query: FeedQuery, after: Cursor | null, signal?: AbortSignal): Promise<FeedPage> {
    const column = SORT_COLUMN[query.sort];

    let request = this.db
      .from('feed_posts')
      .select(FEED_COLUMNS)
      .is('removed_at', null)
      .is('deleted_at', null) // sobrou só a conversa, que não é novidade para o feed
      .order(column, { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);

    if (query.communityId) request = request.eq('community_id', query.communityId);
    if (query.authorId) request = request.eq('author_id', query.authorId);
    if (query.onlyMine) request = request.eq('in_my_orbit', true);
    if (after) {
      request = request.or(
        `${column}.lt."${after.value}",and(${column}.eq."${after.value}",id.lt.${after.id})`,
      );
    }
    if (signal) request = request.abortSignal(signal);

    const posts = unwrap(await request.overrideTypes<FeedPost[], { merge: false }>());
    const last = posts.at(-1);
    return {
      posts,
      next: last && posts.length === PAGE_SIZE ? { value: last[column], id: last.id } : null,
    };
  }

  async byId(id: string): Promise<PostDetail> {
    const post = unwrap(
      await this.db
        .from('feed_posts')
        .select(`${FEED_COLUMNS}, body`)
        .eq('id', id)
        .single()
        .overrideTypes<Omit<PostDetail, 'pool'>, { merge: false }>(),
    );
    const pool =
      post.type === 'tier_list'
        ? unwrap(
            await this.db
              .from('tier_items')
              .select('label, image_path')
              .eq('post_id', id)
              .is('tier_id', null)
              .order('position'),
          )
        : [];
    return { ...post, pool };
  }

  async search(text: string): Promise<FeedPost[]> {
    return unwrap(
      await this.db
        .rpc('search_posts', { p_query: text })
        .select(FEED_COLUMNS)
        .overrideTypes<FeedPost[], { merge: false }>(),
    );
  }

  /** Registra o voto e devolve a contagem oficial, calculada pelo banco. */
  async vote(postId: string, value: Vote): Promise<VoteTally> {
    const [row] = unwrap(await this.db.rpc('cast_vote', { p_post_id: postId, p_value: value }));
    return { up: row.up_count, down: row.down_count, mine: row.my_vote as Vote };
  }

  createText(post: TextPost): Promise<void> {
    return this.insert({
      id: post.id,
      community_id: post.communityId,
      type: 'text',
      title: post.title,
      body: post.body,
    });
  }

  createImage(post: ImagePost): Promise<void> {
    return this.insert({
      id: post.id,
      community_id: post.communityId,
      type: 'image',
      title: post.title,
      body: post.body,
      image_path: post.image.path,
      image_width: post.image.width,
      image_height: post.image.height,
      image_alt: post.alt,
    });
  }

  /** Cria ou edita: o banco decide pelo id. */
  async saveTierList(post: TierListPost): Promise<void> {
    const { error } = await this.db.rpc('save_tier_list', {
      p_id: post.id,
      p_community_id: post.communityId,
      p_title: post.title,
      p_body: post.body,
      p_tiers: post.tiers.map((tier) => ({
        ...tier,
        items: tier.items.map((item) => ({ ...item })),
      })),
      p_pool: post.pool.map((item) => ({ ...item })),
      p_origin_id: post.originId,
    });
    if (error) {
      throw toAppError(error);
    }
  }

  async update(
    id: string,
    data: { title: string; body: string; image_alt?: string },
  ): Promise<void> {
    unwrap(await this.db.from('posts').update(data).eq('id', id).select('id').single());
  }

  /** Todas as imagens de uma publicação, inclusive as de itens sem categoria. */
  async imagePaths(post: Pick<FeedPost, 'id' | 'type' | 'image_path'>): Promise<string[]> {
    if (post.type !== 'tier_list') {
      return post.image_path ? [post.image_path] : [];
    }
    const items = unwrap(
      await this.db
        .from('tier_items')
        .select('image_path')
        .eq('post_id', post.id)
        .not('image_path', 'is', null),
    );
    return items.flatMap((item) => item.image_path ?? []);
  }

  async remove(id: string): Promise<void> {
    unwrap(await this.db.from('posts').delete().eq('id', id).select('id').single());
  }

  private async insert(row: PostInsert): Promise<void> {
    const { error } = await this.db.from('posts').insert(row);
    // O id nasce no navegador, um por rascunho. Se a resposta se perdeu no caminho e a
    // pessoa tentou de novo, a publicação já existe: é sucesso, não erro.
    if (error && error.code !== '23505') {
      throw toAppError(error);
    }
  }
}

/** Contagem depois de um voto, antes de o servidor responder. */
export function applyVote(tally: VoteTally, next: Vote): VoteTally {
  const count = (current: number, side: Vote) =>
    current - Number(tally.mine === side) + Number(next === side);
  return { up: count(tally.up, 1), down: count(tally.down, -1), mine: next };
}
