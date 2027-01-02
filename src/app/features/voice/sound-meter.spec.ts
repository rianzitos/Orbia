import { MEASURE_EVERY, SoundMeter, loudness } from './sound-meter';

describe('SoundMeter', () => {
  let sound: number[];
  let windowSize: number;

  const meter = () =>
    new SoundMeter(
      {
        createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
        createAnalyser: () => ({
          set fftSize(size: number) {
            windowSize = size;
          },
          getFloatTimeDomainData: (samples: Float32Array) => samples.fill(0).set(sound),
        }),
      } as unknown as AudioContext,
      {} as MediaStream,
    );

  it('não deixa nenhum pedaço do som sem ser ouvido', () => {
    meter();
    const heard = (windowSize / 48_000) * 1000;
    expect(heard).toBeGreaterThanOrEqual(MEASURE_EVERY);
  });

  it('percebe um som curto e ignora ruído de fundo', () => {
    sound = Array.from({ length: 960 }, () => 0.5); // 20 ms
    expect(meter().hasVoice(0)).toBe(true);
    sound = Array.from({ length: 4096 }, () => 0.005);
    expect(meter().hasVoice(0)).toBe(false);
  });

  it('continua "falando" numa pausa curta', () => {
    const one = meter();
    sound = [1, 1, 1, 1];
    one.hasVoice(0);
    sound = [];
    expect(one.hasVoice(400)).toBe(true);
    expect(one.hasVoice(500)).toBe(false);
  });
});

it('loudness: silêncio é 0 e o máximo é 1', () => {
  expect(loudness(new Float32Array(8))).toBe(0);
  expect(loudness(new Float32Array(8).fill(-1))).toBe(1);
});
