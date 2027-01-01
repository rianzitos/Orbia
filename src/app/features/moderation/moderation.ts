import { Service, inject } from '@angular/core';
import { AppError, toAppError, unwrap } from '../../core/errors';
import type { ModerationAction, QueueItem, ReportReason, ReportTarget } from '../../core/models';
import { SUPABASE } from '../../core/supabase';

export interface LogEntry {
  id: string;
  action: ModerationAction;
  target_type: string;
  reason: string;
  content_snapshot: string | null;
  created_at: string;
  target_id: string;
  moderator: { username: string; display_name: string } | null;
}

export const REASONS: readonly { value: ReportReason; label: string }[] = [
  { value: 'spam', label: 'Propaganda ou spam' },
  { value: 'harassment', label: 'Ataque ou assédio a alguém' },
  { value: 'hate', label: 'Discurso de ódio' },
  { value: 'sensitive', label: 'Conteúdo sensível sem aviso' },
  { value: 'off_rules', label: 'Fora das regras da comunidade ou da ORBIA' },
  { value: 'other', label: 'Outro motivo' },
];

export function reasonLabel(reason: ReportReason): string {
  return REASONS.find((entry) => entry.value === reason)?.label ?? reason;
}

@Service()
export class Moderation {
  private readonly db = inject(SUPABASE);

  async report(target: { type: ReportTarget; id: string }, reason: ReportReason, details: string) {
    // community_id não vai daqui: um trigger no banco descobre a partir do alvo. O tipo
    // gerado pede a coluna porque não sabe disso, por isso a conversão.
    const row = { target_type: target.type, target_id: target.id, reason, details };
    const { error } = await this.db
      .from('reports')
      .insert(row as typeof row & { community_id: string });
    if (error?.code === '23505') {
      throw new AppError('Você já denunciou este conteúdo. A moderação vai avaliar.', 'duplicate', {
        cause: error,
      });
    }
    if (error) {
      throw toAppError(error);
    }
  }

  async queue(communityId: string): Promise<QueueItem[]> {
    return unwrap(await this.db.rpc('moderation_queue', { p_community_id: communityId }));
  }

  async log(communityId: string): Promise<LogEntry[]> {
    return unwrap(
      await this.db
        .from('moderation_actions')
        .select(
          'id, action, target_type, target_id, reason, content_snapshot, created_at, moderator:profiles(username, display_name)',
        )
        .eq('community_id', communityId)
        .order('created_at', { ascending: false })
        .limit(50),
    );
  }

  async act(
    target: { type: ReportTarget; id: string },
    action: ModerationAction,
    reason = '',
  ): Promise<void> {
    const { error } = await this.db.rpc('moderate_content', {
      p_target_type: target.type,
      p_target_id: target.id,
      p_action: action,
      p_reason: reason,
    });
    if (error) {
      throw toAppError(error);
    }
  }
}
