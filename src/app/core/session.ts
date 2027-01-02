import { Service, computed, inject, resource, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { User } from '@supabase/supabase-js';
import { toAppError, unwrap } from './errors';
import type { Profile } from './models';
import { SUPABASE } from './supabase';

export interface SignUpData {
  email: string;
  password: string;
  username: string;
  displayName: string;
  /** A versão das regras que a pessoa aceitou. */
  rulesVersion: string;
}

/** Quem está usando o site agora. */
@Service()
export class Session {
  private readonly db = inject(SUPABASE);
  private readonly router = inject(Router);

  private readonly user = signal<User | null>(null);

  /** O token de acesso atual. Só para pedidos que não podem passar pelo supabase-js. */
  readonly token = signal<string | null>(null);

  /** Resolve quando já sabemos se há alguém logado. Os guards esperam por isto. */
  readonly ready: Promise<void>;

  readonly userId = computed(() => this.user()?.id ?? null);
  readonly email = computed(() => this.user()?.email ?? '');
  readonly isSignedIn = computed(() => this.userId() !== null);

  /** Visitante e quem excluiu a conta são ambos null, e um não é dono do que o outro deixou. */
  isMe(personId: string | null): boolean {
    return personId !== null && personId === this.userId();
  }

  // Recarrega sozinho sempre que userId muda: entrou, saiu ou trocou de conta.
  private readonly profileResource = resource({
    params: () => this.userId() ?? undefined,
    loader: async ({ params: id }) =>
      unwrap(await this.db.from('profiles').select('*').eq('id', id).single()),
  });

  readonly profile = computed<Profile | null>(() =>
    this.profileResource.hasValue() ? this.profileResource.value() : null,
  );
  /** Sem isto, profile() nulo por falha e por "ainda carregando" seriam iguais para a tela. */
  readonly profileFailed = computed(() => this.profileResource.status() === 'error');

  constructor() {
    this.ready = new Promise((resolve) => {
      this.db.auth.onAuthStateChange((event, session) => {
        this.user.set(session?.user ?? null);
        this.token.set(session?.access_token ?? null);
        if (event === 'INITIAL_SESSION') {
          resolve();
        }
        // A pessoa chegou pelo link de "esqueci minha senha".
        if (event === 'PASSWORD_RECOVERY') {
          void this.router.navigateByUrl('/nova-senha');
        }
      });
    });
  }

  /** Devolve true se a conta já entrou, false se falta confirmar o e-mail. */
  async signUp(data: SignUpData): Promise<boolean> {
    const { data: result, error } = await this.db.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          username: data.username,
          display_name: data.displayName,
          rules_version: data.rulesVersion,
        },
        emailRedirectTo: `${location.origin}/`,
      },
    });
    if (error) {
      throw toAppError(error);
    }
    return result.session !== null;
  }

  async signIn(email: string, password: string): Promise<void> {
    const { data, error } = await this.db.auth.signInWithPassword({ email, password });
    if (error) {
      throw toAppError(error);
    }
    // O evento de sessão chega logo depois; adiantar evita que o guard da próxima
    // página ainda enxergue um visitante.
    this.user.set(data.user);
  }

  async signOut(): Promise<void> {
    await this.db.auth.signOut({ scope: 'local' });
    this.user.set(null);
  }

  async sendPasswordReset(email: string): Promise<void> {
    const { error } = await this.db.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/nova-senha`,
    });
    if (error) {
      throw toAppError(error);
    }
  }

  async setPassword(password: string): Promise<void> {
    const { error } = await this.db.auth.updateUser({ password });
    if (error) {
      throw toAppError(error);
    }
  }

  /** Depois de editar o perfil, para o menu refletir a mudança, ou para tentar de novo. */
  refreshProfile(): void {
    this.profileResource.reload();
  }
}
