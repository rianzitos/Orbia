import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../core/errors';
import type { CommunityRole, ModerationAction, QueueItem } from '../../core/models';
import { Session } from '../../core/session';
import { DELETED_PERSON } from '../../shared/author-name';
import { Avatar } from '../../shared/avatar';
import { plural } from '../../shared/format';
import { Loader } from '../../shared/loader';
import { Notice } from '../../shared/notice';
import { TimeAgo } from '../../shared/time-ago';
import { Toasts } from '../../shared/toasts';
import { Communities, type Member } from '../communities/communities';
import { Voice } from '../voice/voice';
import { type LogEntry, Moderation, reasonLabel } from './moderation';

const ROLE_NAMES: Record<CommunityRole, string> = {
  owner: 'Responsável',
  moderator: 'Moderação',
  member: 'Participante',
};

type ContentAction = Exclude<ModerationAction, 'set_role' | 'voice_remove' | 'voice_allow'>;

const ACTION_NAMES: Record<ContentAction, string> = {
  remove: 'removeu',
  restore: 'restaurou',
  dismiss_reports: 'manteve no ar',
};

@Component({
  selector: 'app-moderation-page',
  imports: [RouterLink, Avatar, TimeAgo, Loader, Notice],
  template: `
    <div class="page-column">
      @if (community.error()) {
        <app-notice heading="Não deu para abrir esta comunidade" [text]="problem()">
          <a routerLink="/comunidades" class="btn btn-line">Explorar comunidades</a>
        </app-notice>
      } @else if (!community.hasValue() || communities.isLoadingMine()) {
        <app-loader />
      } @else if (!canModerate()) {
        <app-notice heading="Só a moderação vê esta página">
          <a [routerLink]="['/c', slug()]" class="btn btn-line">Voltar para a comunidade</a>
        </app-notice>
      } @else {
        <h1 class="text-2xl">Moderação de {{ community.value().name }}</h1>
        <p class="mt-2">
          <a class="link" [routerLink]="['/c', slug()]">Voltar para a comunidade</a>
        </p>

        <section class="mt-10" aria-labelledby="queue-heading">
          <h2 id="queue-heading" class="text-xl">Denúncias abertas</h2>
          @if (queue.error()) {
            <app-notice
              heading="As denúncias não carregaram"
              [retryable]="true"
              (retry)="queue.reload()"
            />
          } @else {
            <ul class="mt-2">
              @for (item of queue.value(); track item.target_id) {
                <li class="entry">
                  <p class="text-sm font-semibold">{{ reports(item) }}: {{ reasons(item) }}</p>
                  <blockquote class="excerpt">
                    @if (item.title) {
                      <strong>{{ item.title }}</strong>
                    }
                    {{ item.excerpt }}
                  </blockquote>
                  @for (note of item.details; track $index) {
                    <p class="mt-2 text-sm text-soft">Quem denunciou disse: “{{ note }}”</p>
                  }
                  <p class="mt-2 text-sm text-soft">
                    Escrito por
                    @if (item.author_username; as handle) {
                      <a class="link" [routerLink]="['/u', handle]">{{ '@' + handle }}</a>.
                    } @else {
                      {{ deletedPerson }}.
                    }
                    <a class="link" [routerLink]="['/p', item.post_id]">Ver na página</a>
                  </p>
                  <div class="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      class="btn btn-danger"
                      [disabled]="busy()"
                      (click)="decide(item, 'remove')"
                    >
                      Remover
                    </button>
                    <button
                      type="button"
                      class="btn btn-line"
                      [disabled]="busy()"
                      (click)="decide(item, 'dismiss_reports')"
                    >
                      Manter no ar
                    </button>
                  </div>
                </li>
              } @empty {
                @if (!queue.isLoading()) {
                  <li class="py-4 text-soft">Nenhuma denúncia para avaliar.</li>
                }
              }
            </ul>
          }
        </section>

        <section class="mt-12" aria-labelledby="log-heading">
          <h2 id="log-heading" class="text-xl">Registro</h2>
          <p class="mt-1 text-sm text-soft">Toda decisão fica aqui, visível para quem modera.</p>
          <ul class="mt-2">
            @for (entry of log.value(); track entry.id) {
              <li class="entry">
                <p>
                  <strong>{{ whoDid(entry) }}</strong>
                  {{ describe(entry) }}
                  <span class="text-soft"><app-time-ago [date]="entry.created_at" /></span>
                </p>
                @if (entry.reason && entry.action !== 'set_role') {
                  <p class="mt-1 text-sm text-soft">Motivo: {{ entry.reason }}</p>
                }
                @if (entry.content_snapshot) {
                  <blockquote class="excerpt">{{ entry.content_snapshot }}</blockquote>
                }
                @if (canAllowVoice(entry)) {
                  <button
                    type="button"
                    class="btn btn-line mt-3"
                    [disabled]="busy()"
                    (click)="allowVoice(entry)"
                  >
                    Deixar voltar
                  </button>
                }
                @if (canRestore(entry.target_id, entry.id)) {
                  <button
                    type="button"
                    class="btn btn-line mt-3"
                    [disabled]="busy()"
                    (click)="restore(entry)"
                  >
                    Restaurar
                  </button>
                }
              </li>
            } @empty {
              @if (!log.isLoading()) {
                <li class="py-4 text-soft">Nenhuma decisão registrada ainda.</li>
              }
            }
          </ul>
        </section>

        <section class="mt-12" aria-labelledby="members-heading">
          <h2 id="members-heading" class="text-xl">Participantes</h2>
          <ul class="mt-3">
            @for (member of members.value(); track member.person.id) {
              <li class="flex min-h-14 items-center gap-3">
                <app-avatar [person]="member.person" />
                <a
                  class="min-w-0 flex-1 truncate font-semibold hover:underline"
                  [routerLink]="['/u', member.person.username]"
                  >{{ member.person.display_name }}</a
                >
                @if (isOwner() && member.role !== 'owner') {
                  <select
                    #choice
                    class="input role"
                    [attr.aria-label]="'Papel de ' + member.person.display_name"
                    [value]="member.role"
                    [disabled]="busy()"
                    (change)="
                      setRole(member, choice.value === 'moderator' ? 'moderator' : 'member')
                    "
                  >
                    <option value="member" [selected]="member.role === 'member'">
                      Participante
                    </option>
                    <option value="moderator" [selected]="member.role === 'moderator'">
                      Moderação
                    </option>
                  </select>
                } @else {
                  <span class="text-sm text-soft">{{ roleNames[member.role] }}</span>
                }
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `
    .entry {
      padding: 1.25rem 0;
      border-bottom: 1px solid var(--line);
    }
    .excerpt {
      margin-top: 0.625rem;
      padding-left: 1rem;
      border-left: 3px solid var(--line);
      overflow-wrap: anywhere;
    }
    .excerpt strong {
      display: block;
    }
    .role {
      width: auto;
      min-height: 2.75rem;
      font-size: var(--text-sm);
    }
  `,
})
export class ModerationPage {
  private readonly moderation = inject(Moderation);
  private readonly voice = inject(Voice);
  private readonly session = inject(Session);
  private readonly toasts = inject(Toasts);
  protected readonly communities = inject(Communities);

  readonly slug = input.required<string>();

  protected readonly roleNames = ROLE_NAMES;
  protected readonly deletedPerson = DELETED_PERSON;
  protected readonly busy = signal(false);

  protected readonly community = resource({
    params: () => this.slug(),
    loader: ({ params: slug }) => this.communities.bySlug(slug),
  });
  protected readonly problem = computed(() => toAppError(this.community.error()).message);

  private readonly communityId = computed(() =>
    this.community.hasValue() ? this.community.value().id : '',
  );
  protected readonly canModerate = computed(() => this.communities.canModerate(this.communityId()));
  protected readonly isOwner = computed(
    () => this.communities.roleIn(this.communityId()) === 'owner',
  );

  // Devolver undefined em params deixa o resource parado: quem não modera nem chega a pedir.
  private readonly allowedId = () => (this.canModerate() ? this.communityId() : undefined);
  protected readonly queue = resource({
    params: this.allowedId,
    loader: ({ params: id }) => this.moderation.queue(id),
  });
  protected readonly log = resource({
    params: this.allowedId,
    loader: ({ params: id }) => this.moderation.log(id),
  });
  protected readonly members = resource({
    params: this.allowedId,
    loader: ({ params: id }) => this.communities.members(id),
  });

  protected reports(item: QueueItem): string {
    return plural(item.report_count, 'denúncia');
  }

  protected reasons(item: QueueItem): string {
    return item.reasons.map(reasonLabel).join(', ');
  }

  /** Ninguém passa uma comunidade adiante: quem herda é que aparece. */
  protected whoDid(entry: LogEntry): string {
    return entry.reason === 'owner' && entry.action === 'set_role'
      ? this.memberName(entry.target_id)
      : (entry.moderator?.display_name ?? DELETED_PERSON);
  }

  protected describe(entry: LogEntry): string {
    if (entry.action === 'set_role') {
      if (entry.reason === 'owner') {
        return 'passou a ser responsável pela comunidade';
      }
      const role = entry.reason === 'moderator' ? 'moderação' : 'participante';
      return `mudou ${this.memberName(entry.target_id)} para ${role}`;
    }
    if (entry.action === 'voice_remove' || entry.action === 'voice_allow') {
      const did = entry.action === 'voice_remove' ? 'tirou' : 'deixou';
      const what =
        entry.action === 'voice_remove'
          ? 'da sala de voz por 24 horas'
          : 'voltar para a sala de voz';
      return `${did} ${this.memberName(entry.target_id)} ${what}`;
    }
    const target = entry.target_type === 'comment' ? 'um comentário' : 'uma publicação';
    return `${ACTION_NAMES[entry.action]} ${target}`;
  }

  /** Só a decisão mais recente sobre um conteúdo pode ser desfeita, e só se foi remoção. */
  protected canRestore(targetId: string, entryId: string): boolean {
    const latest = this.log.value()?.find((entry) => entry.target_id === targetId);
    return latest?.id === entryId && latest.action === 'remove';
  }

  /** Passadas as 24 horas, a pessoa já pode voltar sozinha. */
  protected canAllowVoice(entry: LogEntry): boolean {
    const latest = this.log
      .value()
      ?.find(
        ({ target_id, action }) => target_id === entry.target_id && action.startsWith('voice_'),
      );
    const age = Date.now() - new Date(entry.created_at).getTime();
    return latest?.id === entry.id && entry.action === 'voice_remove' && age < 24 * 60 * 60 * 1000;
  }

  protected decide(item: QueueItem, action: ModerationAction): Promise<void> {
    return this.run(async () => {
      await this.moderation.act(
        { type: item.target_type, id: item.target_id },
        action,
        this.reasons(item),
      );
      this.toasts.ok(action === 'remove' ? 'Conteúdo removido.' : 'Conteúdo mantido no ar.');
    });
  }

  protected restore(entry: LogEntry): Promise<void> {
    return this.run(async () => {
      const type = entry.target_type === 'comment' ? 'comment' : 'post';
      await this.moderation.act({ type, id: entry.target_id }, 'restore');
      this.toasts.ok('Conteúdo restaurado.');
    });
  }

  protected allowVoice(entry: LogEntry): Promise<void> {
    return this.run(async () => {
      await this.voice.moderate(this.communityId(), entry.target_id, true);
      this.toasts.ok('A pessoa já pode voltar para a sala.');
    });
  }

  protected setRole(member: Member, role: CommunityRole): Promise<void> {
    return this.run(async () => {
      await this.communities.setRole(this.communityId(), member.person.id, role);
      this.toasts.ok(
        role === 'moderator'
          ? `${member.person.display_name} agora modera a comunidade.`
          : `${member.person.display_name} deixou a moderação.`,
      );
    });
  }

  private memberName(id: string): string {
    const member = this.members.value()?.find(({ person }) => person.id === id);
    return member?.person.display_name ?? 'alguém que já saiu';
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.busy.set(false);
      this.queue.reload();
      this.log.reload();
      this.members.reload();
    }
  }
}
