import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Session } from '../../core/session';
import { Toasts } from '../../shared/toasts';
import { OPEN_MICROPHONE } from './microphone';
import { Voice, type VoiceNews, type VoicePerson, type VoiceRoom } from './voice';
import { VoiceCall } from './voice-call';
import { CREATE_LINK, type LinkState, type VoiceLink } from './voice-link';

const ME = 5;
const place = { id: 'community-1', slug: 'cafe-coado', name: 'Café coado' };

const person = (seat: number): VoicePerson => ({
  seat,
  person_id: `person-${seat}`,
  username: `pessoa${seat}`,
  display_name: `Pessoa ${seat}`,
  avatar_path: null,
  role: 'member',
});

/** Uma ligação de mentira: não usa a rede, e o teste decide quando ela conecta ou cai. */
function fakeLink() {
  return {
    state: signal<LinkState>('connecting'),
    isMuted: signal(false),
    sound: signal<MediaStream | null>(null),
    offer: vi.fn(() => Promise.resolve('oferta')),
    answer: vi.fn(() => Promise.resolve('resposta')),
    complete: vi.fn(() => Promise.resolve()),
    tellMuted: vi.fn(),
    close: vi.fn(),
  } satisfies VoiceLink;
}

describe('VoiceCall', () => {
  let links: ReturnType<typeof fakeLink>[];
  let news: VoiceNews | null;
  let hint: () => void;
  const track = { enabled: true, stop: vi.fn() };
  const token = signal<string | null>('token-1');
  const voice = {
    enter: vi.fn(),
    sync: vi.fn(() => Promise.resolve(news)),
    send: vi.fn(() => Promise.resolve()),
    leave: vi.fn(),
    room: vi.fn<() => Promise<Partial<VoiceRoom>>>(),
    listen: vi.fn((_seat: number, onNews: () => void) => {
      hint = onNews;
      return () => undefined;
    }),
  };
  const toasts = { error: vi.fn() };
  let call: VoiceCall;

  /** Entra na sala, com estas pessoas já lá dentro. */
  const enterWith = async (...seats: number[]) => {
    const people = [...seats, ME].map(person);
    news = { people, signals: [] };
    voice.enter.mockResolvedValue({ seat: ME, people });
    await call.enter(place);
    await settle();
  };
  /** O banco avisa que há novidade. */
  const receive = async (next: VoiceNews | null) => {
    news = next;
    hint();
    await settle();
  };
  const settle = () => vi.advanceTimersByTimeAsync(0);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    links = [];
    track.enabled = true;
    token.set('token-1');
    vi.stubGlobal(
      'AudioContext',
      class {
        createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() });
        createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: vi.fn() });
        close = () => Promise.resolve();
      },
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: Voice, useValue: voice },
        { provide: Session, useValue: { token } },
        { provide: Toasts, useValue: toasts },
        { provide: OPEN_MICROPHONE, useValue: () => Promise.resolve({ getTracks: () => [track] }) },
        {
          provide: CREATE_LINK,
          useValue: () => {
            const link = fakeLink();
            links.push(link);
            return link;
          },
        },
      ],
    });
    call = TestBed.inject(VoiceCall);
    TestBed.tick();
  });

  afterEach(() => {
    call.leave();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('quem chega liga para quem já estava', async () => {
    await enterWith(1, 2);
    expect(voice.send).toHaveBeenCalledTimes(2);
    expect(voice.send).toHaveBeenCalledWith(ME, 1, { type: 'offer', sdp: 'oferta', call: 1 });
    expect(voice.send).toHaveBeenCalledWith(ME, 2, { type: 'offer', sdp: 'oferta', call: 2 });
  });

  it('quem já estava espera a ligação de quem chega, e responde', async () => {
    await enterWith();
    const people = [person(ME), person(9)];
    await receive({ people, signals: [] });
    expect(voice.send).not.toHaveBeenCalled();

    await receive({
      people,
      signals: [{ from: 9, signal: { type: 'offer', sdp: 'oferta dela', call: 7 } }],
    });
    expect(links[0].answer).toHaveBeenCalledWith('oferta dela');
    expect(voice.send).toHaveBeenCalledWith(ME, 9, { type: 'answer', sdp: 'resposta', call: 7 });
  });

  it('ignora a resposta de uma tentativa que já ficou para trás', async () => {
    await enterWith(1);
    const answer = (number: number) => ({
      people: [person(1), person(ME)],
      signals: [{ from: 1, signal: { type: 'answer' as const, sdp: 'r', call: number } }],
    });
    await receive(answer(99));
    expect(links[0].complete).not.toHaveBeenCalled();
    await receive(answer(1));
    expect(links[0].complete).toHaveBeenCalledWith('r');
  });

  it('quando alguém sai, fecha a ligação e conta para o leitor de tela', async () => {
    await enterWith(1);
    await receive({ people: [person(ME)], signals: [] });
    expect(links[0].close).toHaveBeenCalled();
    expect(call.speakers().map((speaker) => speaker.isMe)).toEqual([true]);
    expect(call.news()).toBe('Pessoa 1 saiu da sala.');
  });

  it('liga de novo quando a ligação cai, e desiste depois de três tentativas', async () => {
    await enterWith(1);
    for (let attempt = 2; attempt <= 3; attempt++) {
      links.at(-1)?.state.set('failed');
      await vi.advanceTimersByTimeAsync(1_000);
      expect(links).toHaveLength(attempt);
    }
    links.at(-1)?.state.set('failed');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(links).toHaveLength(3);
  });

  it.each([
    ['quem liga', 1],
    ['quem espera a ligação', 9],
  ])('depois de 20 segundos sem conseguir, %s fica sabendo', async (_who, seat) => {
    await enterWith();
    const people = [person(ME), person(seat)];
    await receive({ people, signals: [] });
    const state = () => call.speakers()[1].state;
    await vi.advanceTimersByTimeAsync(19_000);
    expect(state()).toBe('connecting');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(state()).toBe('failed');
  });

  it('uma ligação que volta deixa de ser problema', async () => {
    await enterWith(1);
    await vi.advanceTimersByTimeAsync(22_000);
    links.at(-1)?.state.set('connected');
    await vi.advanceTimersByTimeAsync(1_000);
    links.at(-1)?.state.set('connecting');
    expect(call.speakers()[0].state).toBe('connecting');
  });

  it('desligar o microfone silencia o som e avisa as outras pessoas', async () => {
    await enterWith(1);
    call.toggleMute();
    expect(track.enabled).toBe(false);
    expect(links[0].tellMuted).toHaveBeenCalledWith(true);
    call.toggleMute();
    expect(track.enabled).toBe(true);
  });

  it('explica quando foi a moderação que tirou', async () => {
    await enterWith(1);
    voice.room.mockResolvedValue({ access: 'removed' });
    await receive(null);
    expect(call.place()).toBeNull();
    expect(track.stop).toHaveBeenCalled();
    expect(toasts.error).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'A moderação tirou você da sala de voz.' }),
    );
  });

  it('sair da conta encerra a ligação e libera o lugar', async () => {
    await enterWith(1);
    token.set(null);
    TestBed.tick();
    expect(voice.leave).toHaveBeenCalledWith(ME, 'token-1');
    expect(links[0].close).toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
    expect(call.place()).toBeNull();
  });

  it('se a sala recusar, o microfone é desligado', async () => {
    voice.enter.mockRejectedValue(new Error('A sala está cheia.'));
    await expect(call.enter(place)).rejects.toThrow('A sala está cheia.');
    expect(track.stop).toHaveBeenCalled();
    expect(call.place()).toBeNull();
  });
});
