import type { AbstractControl, AsyncValidatorFn, ValidationErrors } from '@angular/forms';
import { type Observable, catchError, from, map, of, switchMap, timer } from 'rxjs';
import type { Profiles } from './profiles';

/**
 * Validador assíncrono: pergunta ao banco se o nome está livre.
 *
 * O Angular cancela a verificação anterior a cada tecla. Com o timer na frente, só a
 * última, depois de uma pausa na digitação, chega a virar pedido.
 *
 * @param current nome atual da pessoa, que para ela sempre está "livre"
 */
export function usernameFree(profiles: Profiles, current = () => ''): AsyncValidatorFn {
  return (control: AbstractControl<string>): Observable<ValidationErrors | null> =>
    control.value === current()
      ? of(null)
      : timer(400).pipe(
          switchMap(() => from(profiles.isUsernameFree(control.value))),
          map((isFree) => (isFree ? null : { taken: true })),
          // Sem rede não dá para saber; o banco confere de novo na hora de salvar.
          catchError(() => of(null)),
        );
}
