import { TestBed } from '@angular/core/testing';
import { Session } from '../../core/session';
import { SUPABASE } from '../../core/supabase';
import { AccountRemoval } from './account-removal';

describe('AccountRemoval', () => {
  let stored: Record<string, string[]>;
  let refused: { code: string } | null;
  let canDelete: boolean;
  let steps: string[];
  let removal: AccountRemoval;

  beforeEach(() => {
    // Mais de 1000, que é o máximo que o Storage lista por pedido.
    const images = Array.from({ length: 1500 }, (_, n) => `${n}.webp`);
    stored = { avatars: ['rosto.webp'], 'post-images': images };
    refused = null;
    canDelete = true;
    steps = [];

    const bucket = (name: string) => ({
      list: (_folder: string, { limit }: { limit: number }) =>
        Promise.resolve({
          data: stored[name].slice(0, limit).map((file) => ({ name: file })),
          error: null,
        }),
      remove: (paths: string[]) => {
        const gone = canDelete ? paths : [];
        stored[name] = stored[name].filter((file) => !gone.includes(`eu/${file}`));
        return Promise.resolve({ data: gone, error: null });
      },
    });
    const step = (name: string) => {
      steps.push(`${name} com ${Object.values(stored).flat().length} arquivos`);
      return Promise.resolve({ error: null });
    };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SUPABASE,
          useValue: {
            auth: { signInWithPassword: () => Promise.resolve({ error: refused }) },
            storage: { from: bucket },
            rpc: step,
          },
        },
        {
          provide: Session,
          useValue: {
            userId: () => 'eu',
            email: () => 'eu@teste.dev',
            signOut: () => step('sair'),
          },
        },
      ],
    });
    removal = TestBed.inject(AccountRemoval);
  });

  it('apaga a foto e mantém as imagens das publicações que ficam no ar', async () => {
    await removal.remove('senha', false);
    expect(steps).toEqual(['delete_account com 1500 arquivos', 'sair com 1500 arquivos']);
    expect(stored['avatars']).toEqual([]);
  });

  it('apagando tudo, todas as imagens vão antes da conta', async () => {
    await removal.remove('senha', true);
    expect(steps).toEqual(['delete_account com 0 arquivos', 'sair com 0 arquivos']);
  });

  it('com a senha errada, não toca em nada', async () => {
    refused = { code: 'invalid_credentials' };
    await expect(removal.remove('errada', true)).rejects.toThrow('A senha não confere.');
    expect(steps).toEqual([]);
    expect(stored['avatars']).toHaveLength(1);
  });

  it('se as imagens não saírem, avisa em vez de insistir, e a conta continua de pé', async () => {
    canDelete = false;
    await expect(removal.remove('senha', true)).rejects.toThrow('Não deu para apagar suas imagens');
    expect(steps).toEqual([]);
  });
});
