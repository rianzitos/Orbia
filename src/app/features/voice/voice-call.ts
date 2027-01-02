import { DOCUMENT, Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { AppError } from '../../core/errors';
import { Session } from '../../core/session';
import { Toasts } from '../../shared/toasts';
import { OPEN_MICROPHONE } from './microphone';
import { MEASURE_EVERY, SoundMeter } from './sound-meter';
import { Voice, type VoicePerson, type VoiceSignal } from './voice';
import { CREATE_LINK, type LinkState, type VoiceLink } from './voice-link';
import { type VoicePlace, VoiceStatus } from './voice-status';

/** Com o aviso na hora funcionando, perguntar de vez em quando serve só de sinal de vida. */
const SYNC_SLOW = 20_000;
/** Sem ele, ou com alguém ainda conectando, perguntar sempre é o que mantém a sala viva. */
const SYNC_FAST = 3_000;
/** Quanto esperar por uma ligação antes de tentar de novo, e quantas vezes tentar. */
const ATTEMPT_LIMIT = 12_000;
const MAX_ATTEMPTS = 3;
/** Depois disto sem conseguir, a tela conta. As tentativas que faltam continuam por trás. */
const PATIENCE = 20_000;

/** Alguém na sala, do jeito que a tela mostra. */
export interface Speaker {
  person: VoicePerson;
  isMe: boolean;
  state: LinkState;
  isMuted: boolean;
  isSpeaking: boolean;
}

/** Outra pessoa da sala e a ligação com ela, que pode cair e ser refeita. */
class Peer {
  readonly link = signal<VoiceLink | null>(null);
  readonly isSpeaking = signal(false);
  readonly isLate = signal(false);
  readonly state = computed<LinkState>(() => {
    if (this.link()?.state() === 'connected') {
      return 'connected';
    }
    return this.isLate() ? 'failed' : 'connecting';
  });

  attempts = 0;
  calledAt = 0;
  waitingSince = Date.now();
  /** A tentativa em andamento. Uma resposta atrasada, de outra tentativa, é ignorada. */
  call = 0;
  private meter: { sound: MediaStream; reader: SoundMeter } | null = null;

  replaceLink(link: VoiceLink): VoiceLink {
    this.link()?.close();
    this.link.set(link);
    return link;
  }

  measure(context: AudioContext, now: number): void {
    const sound = this.link()?.sound() ?? null;
    if (sound !== (this.meter?.sound ?? null)) {
      this.meter?.reader.close();
      this.meter = sound && { sound, reader: new SoundMeter(context, sound) };
    }
    const isTalking = this.meter?.reader.hasVoice(now) ?? false;
    this.isSpeaking.set(isTalking && !this.link()?.isMuted());
  }

  close(): void {
    this.meter?.reader.close();
    this.link()?.close();
    this.link.set(null);
  }
}

/** Tudo que existe enquanto a pessoa está numa sala, e acaba quando ela sai. */
interface Visit {
  seat: number;
  microphone: MediaStream;
  context: AudioContext;
  meter: SoundMeter;
  isLive: boolean;
  isSyncing: boolean;
  /** Chegou novidade durante uma busca: ao terminar, busca de novo. */
  isStale: boolean;
  nextSync?: ReturnType<typeof setTimeout>;
  timers: ReturnType<typeof setInterval>[];
  stopListening: () => void;
}

/**
 * A ligação da sala de voz. Continua viva enquanto a pessoa navega pelo site.
 *
 * Cada navegador se liga a todos os outros, e a lista que vem do banco é a única verdade: quem
 * está nela e não está ligado, liga; quem saiu dela, desliga. Entrar, sair, cair e ser tirado da
 * sala passam todos por update().
 */
@Service()
export class VoiceCall {
  private readonly voice = inject(Voice);
  private readonly session = inject(Session);
  private readonly status = inject(VoiceStatus);
  private readonly toasts = inject(Toasts);
  private readonly createLink = inject(CREATE_LINK);
  private readonly openMicrophone = inject(OPEN_MICROPHONE);
  private readonly document = inject(DOCUMENT);

  private visit: Visit | null = null;
  private token = '';
  private calls = 0;
  private readonly people = signal<VoicePerson[]>([]);
  private readonly peers = signal<ReadonlyMap<number, Peer>>(new Map());
  private readonly iAmSpeaking = signal(false);

  readonly place = this.status.place.asReadonly();
  readonly isEntering = signal(false);
  readonly isMuted = signal(false);
  /** Quem acabou de entrar ou sair, para o leitor de tela contar. */
  readonly news = signal('');

  readonly speakers = computed<Speaker[]>(() =>
    this.people().map((person) => {
      const peer = this.peers().get(person.seat);
      return peer
        ? {
            person,
            isMe: false,
            state: peer.state(),
            isMuted: peer.link()?.isMuted() ?? false,
            isSpeaking: peer.isSpeaking(),
          }
        : {
            person,
            isMe: true,
            state: 'connected',
            isMuted: this.isMuted(),
            isSpeaking: this.iAmSpeaking(),
          };
    }),
  );

  constructor() {
    // Sair da conta encerra a ligação. O último token ainda serve para liberar o lugar.
    effect(() => {
      const token = this.session.token();
      if (token) {
        this.token = token;
      } else {
        untracked(() => this.leave());
      }
    });
    this.document.defaultView?.addEventListener('pagehide', () => this.leave());
  }

  async enter(place: VoicePlace): Promise<void> {
    if (this.isEntering()) {
      return;
    }
    this.leave();
    this.isEntering.set(true);
    // Criado antes de qualquer espera: o navegador só libera som logo depois de um clique.
    const context = new AudioContext();
    let microphone: MediaStream | null = null;
    try {
      // Primeiro o microfone: ninguém aparece na sala enquanto decide se libera ou não.
      microphone = await this.openMicrophone();
      const { seat, people } = await this.voice.enter(place.id);
      this.start({ seat, microphone, context }, place, people);
    } catch (error) {
      stopMicrophone(microphone);
      void context.close();
      throw error;
    } finally {
      this.isEntering.set(false);
    }
  }

  leave(): void {
    if (this.visit) {
      this.voice.leave(this.visit.seat, this.token);
      this.stop();
    }
  }

  toggleMute(): void {
    const isMuted = !this.isMuted();
    this.isMuted.set(isMuted);
    for (const track of this.visit?.microphone.getTracks() ?? []) {
      track.enabled = !isMuted; // desligada, a faixa manda silêncio
    }
    for (const peer of this.peers().values()) {
      peer.link()?.tellMuted(isMuted);
    }
  }

  private start(
    base: Pick<Visit, 'seat' | 'microphone' | 'context'>,
    place: VoicePlace,
    people: VoicePerson[],
  ): void {
    const visit: Visit = {
      ...base,
      meter: new SoundMeter(base.context, base.microphone),
      isLive: false,
      isSyncing: false,
      isStale: false,
      timers: [],
      stopListening: () => undefined,
    };
    this.visit = visit;
    this.status.place.set(place);
    this.update(visit, people);

    visit.timers.push(
      setInterval(() => this.measure(visit), MEASURE_EVERY),
      setInterval(() => this.retry(visit), 1_000),
    );
    visit.stopListening = this.voice.listen(
      visit.seat,
      () => void this.sync(visit),
      (isLive) => {
        visit.isLive = isLive;
        void this.sync(visit); // pode ter chegado algo antes de o aviso funcionar
      },
    );
    this.scheduleSync(visit);
  }

  private stop(): void {
    const visit = this.visit;
    if (!visit) {
      return;
    }
    this.visit = null;
    clearTimeout(visit.nextSync);
    visit.timers.forEach(clearInterval);
    visit.stopListening();
    for (const peer of this.peers().values()) {
      peer.close();
    }
    visit.meter.close();
    stopMicrophone(visit.microphone);
    void visit.context.close();

    this.peers.set(new Map());
    this.people.set([]);
    this.isMuted.set(false);
    this.iAmSpeaking.set(false);
    this.news.set('');
    this.status.place.set(null);
  }

  // Novidades -------------------------------------------------------------------------------

  private async sync(visit: Visit): Promise<void> {
    if (this.visit !== visit) {
      return; // parar de escutar também gera um último aviso
    }
    if (visit.isSyncing) {
      visit.isStale = true;
      return;
    }
    visit.isSyncing = true;
    try {
      do {
        visit.isStale = false;
        const news = await this.voice.sync(visit.seat);
        if (this.visit !== visit) {
          return; // a pessoa saiu enquanto a resposta vinha
        }
        if (news === null) {
          await this.loseSeat(visit);
          return;
        }
        this.update(visit, news.people);
        for (const { from, signal } of news.signals) {
          void this.receive(visit, from, signal).catch(console.error);
        }
      } while (visit.isStale);
    } catch (error) {
      console.error(error); // sem internet, talvez. A próxima volta tenta de novo.
    } finally {
      visit.isSyncing = false;
    }
    this.scheduleSync(visit);
  }

  private scheduleSync(visit: Visit): void {
    if (this.visit !== visit) {
      return;
    }
    clearTimeout(visit.nextSync);
    const isSettled = [...this.peers().values()].every((peer) => peer.state() !== 'connecting');
    visit.nextSync = setTimeout(
      () => void this.sync(visit),
      visit.isLive && isSettled ? SYNC_SLOW : SYNC_FAST,
    );
  }

  /** O banco não reconhece mais o lugar. Descobre o motivo antes de contar. */
  private async loseSeat(visit: Visit): Promise<void> {
    const place = this.place();
    const room = place && (await this.voice.room(place.id).catch(() => null));
    if (this.visit !== visit) {
      return;
    }
    this.stop();
    this.toasts.error(
      new AppError(
        room?.access === 'removed'
          ? 'A moderação tirou você da sala de voz.'
          : 'Você saiu da sala de voz: ela foi aberta em outra aba ou a sua internet caiu.',
      ),
    );
  }

  private update(visit: Visit, people: VoicePerson[]): void {
    const before = this.peers();
    const after = new Map<number, Peer>();
    const arrived: [number, Peer][] = [];
    for (const { seat } of people) {
      if (seat === visit.seat) {
        continue;
      }
      const peer = before.get(seat) ?? new Peer();
      after.set(seat, peer);
      if (!before.has(seat)) {
        arrived.push([seat, peer]);
      }
    }
    for (const [seat, peer] of before) {
      if (!after.has(seat)) {
        peer.close();
      }
    }
    this.tell(this.people(), people);
    this.people.set(people);
    this.peers.set(after);

    for (const [seat, peer] of arrived) {
      if (isCaller(visit.seat, seat)) {
        void this.call(visit, seat, peer);
      }
    }
  }

  private tell(before: VoicePerson[], after: VoicePerson[]): void {
    if (before.length === 0) {
      return; // acabou de entrar: a lista inteira é novidade
    }
    const gone = before.filter(({ seat }) => !after.some((person) => person.seat === seat));
    const came = after.filter(({ seat }) => !before.some((person) => person.seat === seat));
    if (gone.length + came.length > 0) {
      this.news.set(
        [
          ...came.map((person) => `${person.display_name} entrou na sala.`),
          ...gone.map((person) => `${person.display_name} saiu da sala.`),
        ].join(' '),
      );
    }
  }

  // Ligações --------------------------------------------------------------------------------

  private async call(visit: Visit, seat: number, peer: Peer): Promise<void> {
    peer.attempts++;
    peer.calledAt = Date.now();
    peer.call = ++this.calls;
    const { call } = peer;
    const link = peer.replaceLink(this.createLink(visit.microphone, this.isMuted()));
    try {
      const sdp = await link.offer();
      if (peer.link() === link) {
        await this.voice.send(visit.seat, seat, { type: 'offer', sdp, call });
      }
    } catch (error) {
      console.error(error); // retry() liga de novo
    }
  }

  private async receive(visit: Visit, from: number, signal: VoiceSignal): Promise<void> {
    const peer = this.peers().get(from);
    if (!peer) {
      return;
    }
    if (signal.type === 'answer') {
      if (signal.call === peer.call) {
        await peer.link()?.complete(signal.sdp);
      }
      return;
    }
    const link = peer.replaceLink(this.createLink(visit.microphone, this.isMuted()));
    const sdp = await link.answer(signal.sdp);
    if (peer.link() === link) {
      await this.voice.send(visit.seat, from, { type: 'answer', sdp, call: signal.call });
    }
  }

  /** Refaz as ligações que caíram ou não completaram. Depois de algumas tentativas, desiste. */
  private retry(visit: Visit): void {
    const now = Date.now();
    for (const [seat, peer] of this.peers()) {
      if (peer.state() === 'connected') {
        peer.attempts = 0;
        peer.waitingSince = now;
        peer.isLate.set(false);
        continue;
      }
      if (now - peer.waitingSince > PATIENCE) {
        peer.isLate.set(true);
      }
      const isDead = peer.link()?.state() === 'failed' || now - peer.calledAt > ATTEMPT_LIMIT;
      if (isDead && isCaller(visit.seat, seat) && peer.attempts < MAX_ATTEMPTS) {
        void this.call(visit, seat, peer);
      }
    }
  }

  private measure(visit: Visit): void {
    if (this.document.hidden) {
      return;
    }
    const now = performance.now();
    this.iAmSpeaking.set(visit.meter.hasVoice(now) && !this.isMuted());
    for (const peer of this.peers().values()) {
      peer.measure(visit.context, now);
    }
  }
}

/**
 * Quem chegou por último liga para quem já estava. Como os dois lados fazem a mesma conta, nunca
 * ligam um para o outro ao mesmo tempo.
 */
function isCaller(mySeat: number, theirSeat: number): boolean {
  return mySeat > theirSeat;
}

function stopMicrophone(microphone: MediaStream | null): void {
  microphone?.getTracks().forEach((track) => track.stop());
}
