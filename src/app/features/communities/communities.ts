import { Service, computed, inject, resource } from '@angular/core';
import { AppError, toAppError, unwrap } from '../../core/errors';
import { type CommunityImage, Images } from '../../core/images';
import type { Community, CommunityColor, CommunityRole, Person } from '../../core/models';
import { Session } from '../../core/session';
import { SUPABASE } from '../../core/supabase';

/** O que basta para mostrar uma comunidade: o nome e a cara dela. */
export type CommunitySummary = Pick<
  Community,
  'id' | 'slug' | 'name' | 'member_count' | 'color' | 'banner_path' | 'icon_path'
>;

export interface Membership {
  role: CommunityRole;
  community: CommunitySummary;
}

export interface Member {
  role: CommunityRole;
  joined_at: string;
  person: Person & { id: string };
}

export type NewCommunity = Pick<Community, 'slug' | 'name' | 'description' | 'rules' | 'color'>;
export type CommunityEdit = Partial<
  Omit<NewCommunity, 'slug'> & Pick<Community, 'banner_path' | 'icon_path'>
>;

/** Uma imagem já salva (path) ou recém-escolhida, que ainda está só no navegador (blob). */
export type Picture = { url: string } & ({ path: string } | { blob: Blob });

/** A cara da comunidade no formulário. O que for nulo sai do endereço. */
export type Look = { color: CommunityColor | null } & Record<CommunityImage, Picture | null>;

const SUMMARY = 'id, slug, name, member_count, color, banner_path, icon_path';

/** Acesso às comunidades e às participações da pessoa logada. */
@Service()
export class Communities {
  private readonly db = inject(SUPABASE);
  private readonly session = inject(Session);
  private readonly images = inject(Images);

  // As comunidades de quem está logado. Um lugar só, para o disco, o formulário de
  // publicar e o botão de participar mostrarem sempre a mesma coisa.
  private readonly mineResource = resource({
    params: () => this.session.userId() ?? undefined,
    loader: async ({ params: userId }): Promise<Membership[]> =>
      unwrap(
        await this.db
          .from('community_members')
          .select(`role, community:communities!inner(${SUMMARY})`)
          .eq('user_id', userId)
          .order('joined_at'),
      ),
  });

  private readonly popularResource = resource({ loader: () => this.list({ limit: 9 }) });

  readonly mine = computed(() => (this.mineResource.hasValue() ? this.mineResource.value() : []));
  readonly isLoadingMine = this.mineResource.isLoading;
  readonly popular = computed<CommunitySummary[]>(() =>
    this.popularResource.hasValue() ? this.popularResource.value() : [],
  );

  private readonly roles = computed(
    () => new Map(this.mine().map(({ community, role }) => [community.id, role])),
  );

  /** Papel da pessoa logada, ou null se ela não participa. Lê um signal: use em computed. */
  roleIn(communityId: string): CommunityRole | null {
    return this.roles().get(communityId) ?? null;
  }

  /** O que já está na memória sobre uma comunidade, para mostrar sem esperar o servidor. */
  known(slug: string): CommunitySummary | undefined {
    const mine = this.mine().map(({ community }) => community);
    return [...mine, ...this.popular()].find((community) => community.slug === slug);
  }

  canModerate(communityId: string): boolean {
    const role = this.roleIn(communityId);
    return role === 'owner' || role === 'moderator';
  }

  async list({ limit = 30, offset = 0 } = {}): Promise<Community[]> {
    return unwrap(
      await this.db
        .from('communities')
        .select('*')
        .order('member_count', { ascending: false })
        .order('id')
        .range(offset, offset + limit - 1),
    );
  }

  async bySlug(slug: string): Promise<Community> {
    return unwrap(await this.db.from('communities').select('*').eq('slug', slug).single());
  }

  async search(query: string): Promise<Community[]> {
    return unwrap(await this.db.rpc('search_communities', { p_query: query }));
  }

  async members(communityId: string): Promise<Member[]> {
    return unwrap(
      await this.db
        .from('community_members')
        .select('role, joined_at, person:profiles!inner(id, username, display_name, avatar_path)')
        .eq('community_id', communityId)
        .order('role')
        .order('joined_at')
        .limit(100),
    );
  }

  /** Devolve o id. */
  async create(data: NewCommunity): Promise<string> {
    const { data: row, error } = await this.db
      .from('communities')
      .insert(data)
      .select('id')
      .single();
    if (error?.code === '23505') {
      throw new AppError('Já existe uma comunidade com este endereço.', 'duplicate', {
        cause: error,
      });
    }
    if (error) {
      throw toAppError(error);
    }
    this.refresh();
    return row.id;
  }

  async update(id: string, data: CommunityEdit): Promise<void> {
    // A RLS não dá erro quando barra um UPDATE: ela só não encontra a linha. Pedir a
    // linha de volta com .single() transforma "não mudou nada" em erro de verdade.
    unwrap(await this.db.from('communities').update(data).eq('id', id).select('id').single());
    this.refresh();
  }

  /** Envia as imagens novas e devolve os caminhos para gravar na comunidade. */
  async upload(
    id: string,
    { banner, icon }: Look,
  ): Promise<Pick<Community, 'banner_path' | 'icon_path'>> {
    const send = async (picture: Picture | null) => {
      if (picture === null) {
        return null;
      }
      return 'path' in picture ? picture.path : this.images.uploadCommunityImage(id, picture.blob);
    };
    return { banner_path: await send(banner), icon_path: await send(icon) };
  }

  async join(communityId: string): Promise<void> {
    const { error } = await this.db.from('community_members').insert({ community_id: communityId });
    // Já participava (outra aba, clique duplo): o resultado é o que a pessoa queria.
    if (error && error.code !== '23505') {
      throw toAppError(error);
    }
    this.refresh();
  }

  async leave(communityId: string): Promise<void> {
    const { error } = await this.db
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', this.session.userId() ?? '');
    if (error) {
      throw toAppError(error);
    }
    this.refresh();
  }

  async setRole(communityId: string, userId: string, role: CommunityRole): Promise<void> {
    const { error } = await this.db.rpc('set_member_role', {
      p_community_id: communityId,
      p_user_id: userId,
      p_role: role,
    });
    if (error) {
      throw toAppError(error);
    }
  }

  private refresh(): void {
    this.mineResource.reload();
    this.popularResource.reload();
  }
}
