import { Service, inject } from '@angular/core';
import { AppError, toAppError, unwrap } from '../../core/errors';
import { type Bucket, storageError } from '../../core/images';
import { Session } from '../../core/session';
import { SUPABASE } from '../../core/supabase';

/** Uma comunidade sua e quem fica com ela. Sem ninguém para herdar, heir vem nulo. */
export interface Succession {
  name: string;
  slug: string;
  heir: string | null;
}

/** Excluir a própria conta. */
@Service()
export class AccountRemoval {
  private readonly db = inject(SUPABASE);
  private readonly session = inject(Session);

  async succession(): Promise<Succession[]> {
    const rows = unwrap(await this.db.rpc('my_succession'));
    return rows.map((row) => ({
      name: row.community_name,
      slug: row.community_slug,
      heir: row.heir_name,
    }));
  }

  async remove(password: string, eraseContent: boolean): Promise<void> {
    // Entrar de novo confere a senha e renova a sessão. O banco só exclui a conta de quem
    // digitou a senha há pouco.
    const { error: refused } = await this.db.auth.signInWithPassword({
      email: this.session.email(),
      password,
    });
    if (refused) {
      throw refused.code === 'invalid_credentials'
        ? new AppError('A senha não confere.', 'invalid', { cause: refused })
        : toAppError(refused);
    }

    // As imagens vão primeiro: só a própria pessoa tem permissão para apagá-las, e depois ela
    // já não existe. Se algo falhar no meio, a conta continua de pé e dá para tentar de novo.
    const me = this.session.userId() ?? '';
    await this.discardAll('avatars', me);
    if (eraseContent) {
      await this.discardAll('post-images', me);
    }
    await this.discardOrphanLooks();
    const { error } = await this.db.rpc('delete_account', { p_erase_content: eraseContent });
    if (error) {
      throw toAppError(error);
    }
    await this.session.signOut();
  }

  /**
   * O banner e o ícone das comunidades que ficam sem ninguém. Ela volta ao desenho, que não
   * depende de arquivo nenhum.
   */
  private async discardOrphanLooks(): Promise<void> {
    const orphans = (await this.succession()).filter(({ heir }) => heir === null);
    if (orphans.length === 0) {
      return;
    }
    const slugs = orphans.map(({ slug }) => slug);
    const communities = unwrap(
      await this.db
        .from('communities')
        .update({ banner_path: null, icon_path: null })
        .in('slug', slugs)
        .select('id'),
    );
    for (const { id } of communities) {
      await this.discardAll('community-images', id);
    }
  }

  /**
   * Apaga a pasta inteira. Ao contrário de Images.discard, avisa se não conseguir: é a última
   * chance, porque sem a conta ninguém mais tem permissão para apagar.
   */
  private async discardAll(bucket: Bucket, folder: string): Promise<void> {
    const files = this.db.storage.from(bucket);
    const problem = 'Não deu para apagar suas imagens. Tente de novo.';
    for (;;) {
      const { data: found, error } = await files.list(folder, { limit: 1000 });
      if (error) {
        throw storageError(error, problem);
      }
      if (found.length === 0) {
        return;
      }
      const { data: gone, error: failure } = await files.remove(
        found.map(({ name }) => `${folder}/${name}`),
      );
      if (failure) {
        throw storageError(failure, problem);
      }
      // Sem permissão, o Storage não reclama: só não apaga. Sem isto, o laço não teria fim.
      if (gone.length === 0) {
        throw new AppError(problem);
      }
    }
  }
}
