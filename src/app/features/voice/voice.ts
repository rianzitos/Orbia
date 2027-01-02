import { Service, inject } from '@angular/core';
import { REALTIME_SUBSCRIBE_STATES } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';
import { toAppError, unwrap } from '../../core/errors';
import type { CommunityRole, Person } from '../../core/models';
import { SUPABASE } from '../../core/supabase';

/** Alguém na sala. `seat` cresce a cada entrada: quem chegou depois tem um número maior. */
export interface VoicePerson extends Person {
  seat: number;
  person_id: string;
  role: CommunityRole;
}

export interface VoiceRoom {
  access: 'open' | 'outsider' | 'waiting' | 'removed';
  /** Quando passa a poder entrar. Só vem em "waiting" e "removed". */
  opens_at: string | null;
  people: VoicePerson[];
}

/**
 * O bilhete que dois navegadores trocam para se encontrar: um oferece a ligação, o outro
 * responde. `call` diz a qual tentativa a resposta pertence.
 */
export interface VoiceSignal {
  type: 'offer' | 'answer';
  sdp: string;
  call: number;
}

export interface VoiceNews {
  people: VoicePerson[];
  signals: { from: number; signal: VoiceSignal }[];
}

export const MAX_VOICES = 8;

/** A sala de voz vista pelo banco: quem entra, quem está e a entrega dos sinais. */
@Service()
export class Voice {
  private readonly db = inject(SUPABASE);

  // As funções devolvem jsonb, que o gerador de tipos só sabe chamar de Json.

  async room(communityId: string): Promise<VoiceRoom> {
    const data = unwrap(await this.db.rpc('voice_room', { p_community_id: communityId }));
    return data as unknown as VoiceRoom;
  }

  async enter(communityId: string): Promise<{ seat: number; people: VoicePerson[] }> {
    const data = unwrap(await this.db.rpc('enter_voice', { p_community_id: communityId }));
    return data as unknown as { seat: number; people: VoicePerson[] };
  }

  /** Diz que continua na sala e busca as novidades. Nulo: o lugar não é mais seu. */
  async sync(seat: number): Promise<VoiceNews | null> {
    const { data, error } = await this.db.rpc('sync_voice', { p_seat: seat });
    if (error) {
      throw toAppError(error);
    }
    return data as unknown as VoiceNews | null;
  }

  async send(seat: number, to: number, signal: VoiceSignal): Promise<void> {
    const { error } = await this.db.rpc('send_voice_signal', {
      p_seat: seat,
      p_to: to,
      p_signal: { ...signal },
    });
    if (error) {
      throw toAppError(error);
    }
  }

  /**
   * Avisa na hora quando há novidade para este lugar. O canal é privado e só o banco fala nele.
   * `onChange` recebe se o aviso está funcionando. Devolve como parar de escutar.
   */
  listen(seat: number, onNews: () => void, onChange: (isLive: boolean) => void): () => void {
    const channel = this.db
      .channel(`voice:${seat}`, { config: { private: true } })
      .on('broadcast', { event: 'sync' }, onNews)
      .subscribe((status) => onChange(status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED));
    return () => void this.db.removeChannel(channel);
  }

  /**
   * Libera o lugar. Com keepalive, o pedido termina mesmo se a aba estiver fechando, e o
   * supabase-js não tem essa opção.
   */
  leave(seat: number, token: string): void {
    fetch(`${environment.supabaseUrl}/rest/v1/rpc/leave_voice`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: environment.supabaseKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_seat: seat }),
    }).catch(() => undefined); // sem internet, o banco libera sozinho em 90 segundos
  }

  /** Tira alguém da sala por 24 horas, ou deixa voltar antes disso. */
  async moderate(communityId: string, personId: string, allow: boolean): Promise<void> {
    const { error } = await this.db.rpc('moderate_voice', {
      p_community_id: communityId,
      p_person_id: personId,
      p_allow: allow,
    });
    if (error) {
      throw toAppError(error);
    }
  }
}
