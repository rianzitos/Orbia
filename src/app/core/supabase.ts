import { InjectionToken } from '@angular/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import type { Database } from './database.types';

export type Db = SupabaseClient<Database>;

/**
 * A conexão com o Supabase, uma só para a aplicação inteira.
 *
 * É um InjectionToken (e não uma variável exportada) para que os testes possam
 * trocar por uma versão falsa: { provide: SUPABASE, useValue: ... }.
 */
export const SUPABASE = new InjectionToken<Db>('supabase', {
  providedIn: 'root',
  factory: () => createClient<Database>(environment.supabaseUrl, environment.supabaseKey),
});
