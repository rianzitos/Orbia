import type { Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { FormGroup } from '@angular/forms';
import { map, merge } from 'rxjs';

/** Quanto do formulário já está certo, de 0 a 1. Chame no construtor do componente. */
export function formProgress(form: FormGroup): Signal<number> {
  const measure = () => {
    const fields = Object.values(form.controls);
    return fields.filter((field) => field.valid).length / fields.length;
  };
  return toSignal(merge(form.valueChanges, form.statusChanges).pipe(map(measure)), {
    initialValue: measure(),
  });
}
