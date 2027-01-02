import { TestBed } from '@angular/core/testing';
import { Session } from '../../core/session';
import { SUPABASE } from '../../core/supabase';
import { AccountRemoval } from './account-removal';

describe('AccountRemoval', () => {
  let stored: Record<string, string[]>;
  let succession: { community_name: string; community_slug: string; heir_name: string | null }[];
  let refused: { code: string } | null;
  let canDelete: boolean;
  let steps: string[];
  let removal: AccountRemoval;

  beforeEach(() => {
    // Mais de 1000, que é o máximo que o Storage lista por pedido.
    const images = Array.from({ length: 1500 }, (_, n) => `eu/${n}.webp`);
    stored = { avatars: ['eu/rosto.webp'], 'post-images': images, 'community-images': [] };
    succession = [];
    refused = null;
    canDelete = true;
    steps = [];

    const bucket = (name: string) => ({
      list: (folder: string, { limit }: { limit: number }) =>
        Promise.resolve({
          data: stored[name]
            .filter((path) => path.startsWith(`${folder}/`))
            .slice(0, limit)
            .map((path) => ({ name: path.slice(folder.length + 1) })),
          error: null,
        }),
      remove: (paths: string[]) => {
        const gone = canDelete ? new Set(paths) : new Set();
        stored[name] = stored[name].filter((path) => !gone.has(path));
        return Promise.resolve({ data: [...gone], error: null });
      },
    });
    // O id de cada comunidade, neste teste, é o próprio endereço.
    const update = () => ({
      in: (_column: string, slugs: string[]) => ({
        select: () => Promise.resolve({ data: slugs.map((id) => ({ id })), error: null }),
      }),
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
            from: () => ({ update }),
            rpc: (name: string) =>
              name === 'my_succession'
                ? Promise.resolve({ data: succession, error: null })
                : step(name),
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

  it('leva as imagens da comunidade que fica sem ninguém, e só as dela', async () => {
    succession = [
      { community_name: 'Só minha', community_slug: 'so-minha', heir_name: null },
      { community_name: 'Com a Ana', community_slug: 'com-a-ana', heir_name: 'Ana' },
    ];
    stored['community-images'] = ['so-minha/banner.webp', 'com-a-ana/icone.webp'];
    await removal.remove('senha', false);
    expect(stored['community-images']).toEqual(['com-a-ana/icone.webp']);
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
