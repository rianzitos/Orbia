import { InjectionToken, type Signal, signal } from '@angular/core';

// O servidor STUN só responde "seu endereço visto de fora é este". A voz não passa por ele.
// Sem um servidor TURN, que custa dinheiro, algumas redes não conseguem se ligar: ver
// docs/DECISOES.md.
const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];

/** Espera máxima para o navegador descobrir os próprios endereços. */
const GATHERING_LIMIT = 2_000;

export type LinkState = 'connecting' | 'connected' | 'failed';

/** A ligação com uma pessoa da sala. */
export interface VoiceLink {
  readonly state: Signal<LinkState>;
  /** A outra pessoa silenciou o próprio microfone. */
  readonly isMuted: Signal<boolean>;
  /** A voz da outra pessoa, quando chega. */
  readonly sound: Signal<MediaStream | null>;
  offer(): Promise<string>;
  answer(offer: string): Promise<string>;
  complete(answer: string): Promise<void>;
  tellMuted(isMuted: boolean): void;
  close(): void;
}

export type CreateLink = (microphone: MediaStream, isMuted: boolean) => VoiceLink;

/** Um InjectionToken para os testes trocarem por uma ligação de mentira. */
export const CREATE_LINK = new InjectionToken<CreateLink>('create-link', {
  providedIn: 'root',
  factory: () => (microphone, isMuted) => new PeerLink(microphone, isMuted),
});

/**
 * Uma ligação WebRTC. Quem liga chama offer(); quem recebe, answer(); e quem ligou fecha com
 * complete(). Os textos trocados levam os endereços de rede dos dois lados.
 */
class PeerLink implements VoiceLink {
  readonly state = signal<LinkState>('connecting');
  readonly isMuted = signal(false);
  readonly sound = signal<MediaStream | null>(null);

  private readonly connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  // "negotiated": os dois lados abrem o mesmo canal 0, sem combinar antes. Por ele passa só se
  // o microfone está ligado.
  private readonly channel = this.connection.createDataChannel('state', {
    negotiated: true,
    id: 0,
  });
  private readonly player = new Audio();

  constructor(
    microphone: MediaStream,
    private iAmMuted: boolean,
  ) {
    for (const track of microphone.getTracks()) {
      this.connection.addTrack(track, microphone);
    }
    this.connection.ontrack = ({ track }) => {
      const sound = new MediaStream([track]);
      this.player.srcObject = sound;
      this.player.play().catch(console.error);
      this.sound.set(sound);
    };
    this.connection.onconnectionstatechange = () => {
      const state = this.connection.connectionState;
      this.state.set(state === 'connected' || state === 'failed' ? state : 'connecting');
    };
    this.channel.onopen = () => this.tellMuted(this.iAmMuted);
    this.channel.onmessage = ({ data }) => this.isMuted.set(data === 'muted');
  }

  async offer(): Promise<string> {
    await this.connection.setLocalDescription(await this.connection.createOffer());
    return this.description();
  }

  async answer(offer: string): Promise<string> {
    await this.connection.setRemoteDescription({ type: 'offer', sdp: offer });
    await this.connection.setLocalDescription(await this.connection.createAnswer());
    return this.description();
  }

  async complete(answer: string): Promise<void> {
    await this.connection.setRemoteDescription({ type: 'answer', sdp: answer });
  }

  tellMuted(isMuted: boolean): void {
    this.iAmMuted = isMuted;
    if (this.channel.readyState === 'open') {
      this.channel.send(isMuted ? 'muted' : 'open');
    }
  }

  close(): void {
    this.connection.onconnectionstatechange = null;
    this.connection.close();
    this.player.srcObject = null;
  }

  /**
   * O texto já com todos os endereços. O costume é mandar um por um, conforme aparecem; juntar
   * tudo custa até dois segundos e troca uma dúzia de mensagens por uma.
   */
  private async description(): Promise<string> {
    const { connection } = this;
    if (connection.iceGatheringState !== 'complete') {
      await new Promise<void>((resolve) => {
        const limit = setTimeout(resolve, GATHERING_LIMIT);
        connection.onicegatheringstatechange = () => {
          if (connection.iceGatheringState === 'complete') {
            clearTimeout(limit);
            resolve();
          }
        };
      });
    }
    return connection.localDescription?.sdp ?? '';
  }
}
