import { Service, inject, signal } from '@angular/core';
import type { Database } from '../../core/database.types';
import { toAppError, unwrap } from '../../core/errors';
import type { Person } from '../../core/models';
import { SUPABASE } from '../../core/supabase';

interface Happening {
  /** Não muda entre um carregamento e outro. Um voto novo no mesmo grupo gera outra chave. */
  key: string;
  happenedAt: string;
  isNew: boolean;
}

export interface CommentNotification extends Happening {
  kind: 'comment' | 'reply';
  postId: string;
  postTitle: string;
  commentId: string;
  excerpt: string;
  actorName: string;
  /** Nulo quando quem escreveu excluiu a conta. */
  actor: Person | null;
}

/** Os votos a favor de uma publicação, somados. O voto é privado, então não há um nome aqui. */
export interface VotesNotification extends Happening {
  kind: 'votes';
  postId: string;
  postTitle: string;
  voteCount: number;
}

/** Quem cuidava da comunidade excluiu a conta, e ela passou para você. */
export interface OwnerNotification extends Happening {
  kind: 'owner';
  communitySlug: string;
  communityName: string;
}

export type Notification = CommentNotification | VotesNotification | OwnerNotification;

// O gerador não sabe quais colunas de uma função podem vir nulas. Sem dizer aqui, o
// TypeScript acharia que todo comentário tem autor.
type Row = Omit<
  Database['public']['Functions']['my_notifications']['Returns'][number],
  'actor_username'
> & {
  actor_username: string | null;
};

@Service()
export class Notifications {
  private readonly db = inject(SUPABASE);

  private readonly count = signal(0);
  private latestRequest = 0;

  // O banco marca tudo como visto assim que a lista abre. Sem esta memória, abrir uma
  // notificação e voltar jogaria as outras, ainda não lidas, no meio das antigas.
  private readonly unopened = new Set<string>();

  /** O número do sininho. */
  readonly unread = this.count.asReadonly();

  /** Atualiza o sininho. Em silêncio: sem internet, ele só fica com o número anterior. */
  async refresh(): Promise<void> {
    const request = ++this.latestRequest;
    const { data } = await this.db.rpc('unread_notifications');
    // Uma resposta atrasada não pode trazer de volta um número que já mudou.
    if (data !== null && request === this.latestRequest) {
      this.count.set(data);
    }
  }

  /** As mais novas primeiro. Carregar já marca como visto. */
  async open(): Promise<Notification[]> {
    const rows: Row[] = unwrap(await this.db.rpc('my_notifications'));
    const list = rows.map((row) => {
      const key = `${row.comment_id ?? row.post_id ?? row.community_slug} ${row.happened_at}`;
      if (row.is_new) {
        this.unopened.add(key);
      }
      return toNotification(row, key, this.unopened.has(key));
    });
    if (rows[0]?.is_new) {
      void this.markSeen(rows[0].happened_at);
    }
    return list;
  }

  /** A pessoa clicou nesta: da próxima vez, ela aparece entre as já vistas. */
  follow(notification: Notification): void {
    this.unopened.delete(notification.key);
  }

  /** Saiu da conta: a próxima pessoa neste navegador começa do zero. */
  forget(): void {
    this.latestRequest++;
    this.count.set(0);
    this.unopened.clear();
  }

  private async markSeen(until: string): Promise<void> {
    this.latestRequest++;
    this.count.set(0);
    const { error } = await this.db.rpc('see_notifications', { p_until: until });
    if (error) {
      console.error(toAppError(error)); // a lista abriu; o sininho acerta na próxima
    }
    await this.refresh();
  }
}

function toNotification(row: Row, key: string, isNew: boolean): Notification {
  const shared = { key, isNew, happenedAt: row.happened_at };
  const post = { postId: row.post_id, postTitle: row.post_title };
  switch (row.kind) {
    case 'owner':
      return {
        ...shared,
        kind: 'owner',
        communitySlug: row.community_slug,
        communityName: row.community_name,
      };
    case 'votes':
      return { ...shared, ...post, kind: 'votes', voteCount: row.vote_count };
    default:
      return {
        ...shared,
        ...post,
        kind: row.kind === 'reply' ? 'reply' : 'comment',
        commentId: row.comment_id,
        excerpt: row.excerpt,
        actorName: row.actor_name,
        actor:
          row.actor_username === null
            ? null
            : {
                username: row.actor_username,
                display_name: row.actor_name,
                avatar_path: row.actor_avatar_path,
              },
      };
  }
}
