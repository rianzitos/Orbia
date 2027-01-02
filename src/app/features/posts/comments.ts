import { Service, inject } from '@angular/core';
import { toAppError, unwrap } from '../../core/errors';
import type { CommentRow, Person } from '../../core/models';
import { SUPABASE } from '../../core/supabase';

export type PostComment = Omit<CommentRow, 'post_id' | 'reply_to_id'> & {
  /** Nulo quando quem escreveu excluiu a conta. */
  author: Person | null;
};

/** Um comentário com as respostas penduradas nele. */
export interface CommentNode extends PostComment {
  replies: CommentNode[];
}

const COLUMNS =
  'id, author_id, parent_comment_id, depth, body, created_at, updated_at, deleted_at, removed_at, ' +
  'author:profiles(username, display_name, avatar_path)';

@Service()
export class Comments {
  private readonly db = inject(SUPABASE);

  async forPost(postId: string): Promise<PostComment[]> {
    return unwrap(
      await this.db
        .from('comments')
        .select(COLUMNS)
        .eq('post_id', postId)
        .order('created_at')
        .limit(200)
        .overrideTypes<PostComment[], { merge: false }>(),
    );
  }

  async add(comment: {
    id: string;
    postId: string;
    parentId: string | null;
    body: string;
  }): Promise<void> {
    const { error } = await this.db.from('comments').insert({
      id: comment.id,
      post_id: comment.postId,
      parent_comment_id: comment.parentId,
      body: comment.body,
    });
    if (error && error.code !== '23505') {
      throw toAppError(error);
    }
  }

  async edit(id: string, body: string): Promise<void> {
    unwrap(await this.db.from('comments').update({ body }).eq('id', id).select('id').single());
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.db.rpc('delete_comment', { p_id: id });
    if (error) {
      throw toAppError(error);
    }
  }
}

/**
 * O banco devolve uma lista plana; a tela precisa de uma árvore. Uma passada para
 * indexar por id e outra para pendurar cada resposta no lugar certo.
 */
export function buildThread(comments: readonly PostComment[]): CommentNode[] {
  const nodes = new Map<string, CommentNode>();
  for (const comment of comments) {
    nodes.set(comment.id, { ...comment, replies: [] });
  }

  const roots: CommentNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parent_comment_id ? nodes.get(node.parent_comment_id) : undefined;
    // Sem o comentário original na lista (passou do limite, por exemplo), a resposta
    // sobe para a raiz em vez de desaparecer.
    (parent ? parent.replies : roots).push(node);
  }
  return roots;
}
