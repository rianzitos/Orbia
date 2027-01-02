/** Abaixo disto é ruído de fundo. A escala vai de 0 (silêncio) a 1. */
const VOICE_LEVEL = 0.02;
/** Quem para para respirar continua "falando". Sem isto, o anel piscaria a cada sílaba. */
const HOLD = 450;

/**
 * De quanto em quanto tempo medir, em milissegundos. Cada medida olha as últimas 4096 amostras, que
 * são 85 ms no áudio comum de 48 kHz. Medindo a cada 80, nenhum pedaço do som fica sem ser ouvido.
 */
export const MEASURE_EVERY = 80;
const WINDOW = 4096;

/** Percebe se há voz num som, para acender o anel de quem fala. */
export class SoundMeter {
  private readonly source: MediaStreamAudioSourceNode;
  private readonly analyser: AnalyserNode;
  private readonly samples: Float32Array<ArrayBuffer>;
  private lastVoice = -Infinity;

  constructor(context: AudioContext, sound: MediaStream) {
    this.source = context.createMediaStreamSource(sound);
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = WINDOW;
    this.samples = new Float32Array(WINDOW);
    this.source.connect(this.analyser); // e não à saída: aqui só se mede, não se toca
  }

  hasVoice(now: number): boolean {
    this.analyser.getFloatTimeDomainData(this.samples);
    if (loudness(this.samples) > VOICE_LEVEL) {
      this.lastVoice = now;
    }
    return now - this.lastVoice < HOLD;
  }

  close(): void {
    this.source.disconnect();
  }
}

/** Volume médio de um trecho de som (raiz da média dos quadrados). */
export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples.length);
}
