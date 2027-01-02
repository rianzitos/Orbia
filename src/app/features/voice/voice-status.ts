import { Service, signal } from '@angular/core';

export interface VoicePlace {
  id: string;
  slug: string;
  name: string;
}

/**
 * Em que sala a pessoa está, ou null. Separado da ligação em si (VoiceCall) para o site saber
 * disso sem baixar o código de voz de quem nunca entrou numa sala.
 */
@Service()
export class VoiceStatus {
  readonly place = signal<VoicePlace | null>(null);
}
