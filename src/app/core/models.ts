import type { Database } from './database.types';

// Tudo aqui é derivado do banco. Se uma coluna mudar numa migration, `npm run db:types`
// atualiza database.types.ts e o TypeScript aponta cada lugar que precisa mudar junto.

type Tables = Database['public']['Tables'];
type Enums = Database['public']['Enums'];
type Functions = Database['public']['Functions'];

export type Profile = Tables['profiles']['Row'];
export type Community = Tables['communities']['Row'];
export type CommentRow = Tables['comments']['Row'];

export type PostType = Enums['post_type'];
export type CommunityRole = Enums['community_role'];
export type ReportReason = Enums['report_reason'];
export type ReportTarget = Enums['report_target'];
export type ModerationAction = Enums['moderation_action_type'];
export type TierColor = Enums['tier_color'];
export type CommunityColor = Enums['community_color'];

export type QueueItem = Functions['moderation_queue']['Returns'][number];

/** Quem aparece ao lado de um conteúdo: só o necessário do perfil. */
export type Person = Pick<Profile, 'username' | 'display_name' | 'avatar_path'>;

export interface TierItem {
  label: string;
  image_path: string | null;
  /** Só no editor: a imagem reduzida que ainda está no navegador, antes de terminar de subir. */
  preview?: string;
}

export interface Tier {
  label: string;
  color_key: TierColor;
  items: TierItem[];
}

/** De qual tier list uma versão nasceu. */
export interface Origin {
  id: string;
  author_name: string;
}

// O Postgres não informa quais colunas de uma VIEW podem ser nulas, então o gerador
// marca na dúvida como "| null". Este tipo percorre as chaves (K) e devolve a verdade:
// só as listadas em Nullable continuam aceitando nulo.
type KnownNulls<T, Nullable extends keyof T> = {
  [K in keyof T]: K extends Nullable ? T[K] : NonNullable<T[K]>;
};

type FeedRow = Database['public']['Views']['feed_posts']['Row'];

export type FeedPost = Omit<
  KnownNulls<
    FeedRow,
    | 'image_path'
    | 'image_width'
    | 'image_height'
    | 'updated_at'
    | 'removed_at'
    | 'deleted_at'
    // Nulos quando quem publicou excluiu a conta. author_name vem preenchido mesmo assim.
    | 'author_id'
    | 'author_username'
    | 'author_avatar_path'
    // Nulos quando ninguém escolheu: o site desenha a partir do endereço.
    | 'community_color'
    | 'community_icon_path'
  >,
  'search' | 'body' | 'tiers' | 'origin'
> & { tiers: Tier[] | null; origin: Origin | null };

/** A página da publicação pede também o texto completo e os itens sem categoria. */
export type PostDetail = FeedPost & { body: string; pool: TierItem[] };

export type FeedSort = 'hot' | 'recent';

export type Vote = -1 | 0 | 1;

export interface VoteTally {
  up: number;
  down: number;
  mine: Vote;
}
