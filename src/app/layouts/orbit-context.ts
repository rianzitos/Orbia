import { Service, signal } from '@angular/core';
import type { CommunitySummary } from '../features/communities/communities';

/**
 * Em que comunidade a pessoa está. A página aberta informa, o disco lê.
 * Assim nenhum dos dois precisa conhecer o outro.
 *
 * Quem sai não apaga: entre uma comunidade e uma publicação dela, o disco voltaria para
 * "Todas" até a página seguinte carregar. Quem não é de nenhuma comunidade é que diz null.
 */
@Service()
export class OrbitContext {
  readonly current = signal<CommunitySummary | null>(null);
}
