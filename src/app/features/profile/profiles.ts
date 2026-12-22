import { Service, inject } from '@angular/core';
import { AppError, toAppError, unwrap } from '../../core/errors';
import type { Profile } from '../../core/models';
import { SUPABASE } from '../../core/supabase';

export type ProfileChanges = Pick<Profile, 'username' | 'display_name' | 'bio' | 'avatar_path'>;

@Service()
export class Profiles {
  private readonly db = inject(SUPABASE);

  async byUsername(username: string): Promise<Profile> {
    return unwrap(
      await this.db.from('profiles').select('*').eq('username', username.toLowerCase()).single(),
    );
  }

  async isUsernameFree(username: string): Promise<boolean> {
    const { data, error } = await this.db
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();
    if (error) {
      throw toAppError(error);
    }
    return data === null;
  }

  async update(id: string, changes: ProfileChanges): Promise<void> {
    const { error } = await this.db
      .from('profiles')
      .update(changes)
      .eq('id', id)
      .select('id')
      .single();
    if (error?.code === '23505') {
      throw new AppError('Este nome de usuário já está em uso.', 'duplicate', { cause: error });
    }
    if (error) {
      throw toAppError(error);
    }
  }
}
