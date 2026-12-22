import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppError } from '../../core/errors';
import type { VoteTally } from '../../core/models';
import { Session } from '../../core/session';
import { Toasts } from '../../shared/toasts';
import { fakePost } from '../../../testing/fakes';
import { Posts } from './posts';
import { VoteRing } from './vote-ring';

// Aqui o componente é montado de verdade, mas os serviços são falsos: o teste controla
// quando o servidor responde e o que ele responde.
describe('VoteRing', () => {
  const vote = vi.fn<(id: string, value: number) => Promise<VoteTally>>();

  function setup() {
    vote.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Posts, useValue: { vote } },
        { provide: Session, useValue: { isSignedIn: () => true } },
      ],
    });
    const fixture = TestBed.createComponent(VoteRing);
    fixture.componentRef.setInput('post', fakePost({ up_count: 4, down_count: 1 }));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      score: () => host.querySelector('.score [aria-hidden]')?.textContent,
      up: () => host.querySelector<HTMLButtonElement>('[aria-label="Votar a favor"]')!,
    };
  }

  it('muda na hora, antes de o servidor responder', async () => {
    const { fixture, score, up } = setup();
    vote.mockReturnValue(new Promise(() => undefined)); // nunca responde
    up().click();
    await fixture.whenStable();
    expect(score()).toBe('4');
    expect(up().getAttribute('aria-pressed')).toBe('true');
  });

  it('fica com a contagem do servidor quando ela chega', async () => {
    const { fixture, score, up } = setup();
    vote.mockResolvedValue({ up: 9, down: 1, mine: 1 }); // outras pessoas votaram junto
    up().click();
    await fixture.whenStable();
    expect(score()).toBe('8');
  });

  it('volta atrás e avisa quando falha', async () => {
    const { fixture, score, up } = setup();
    vote.mockRejectedValue(new AppError('Sem conexão.', 'offline'));
    up().click();
    await fixture.whenStable();
    expect(score()).toBe('3');
    expect(up().getAttribute('aria-pressed')).toBe('false');
    expect(TestBed.inject(Toasts).items()[0].text).toBe('Sem conexão.');
  });

  it('clicar de novo no mesmo lado retira o voto', async () => {
    const { fixture, up } = setup();
    vote.mockResolvedValue({ up: 5, down: 1, mine: 1 });
    up().click();
    await fixture.whenStable();
    up().click();
    expect(vote).toHaveBeenLastCalledWith('post-1', 0);
  });
});
