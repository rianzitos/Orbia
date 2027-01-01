import { FormControl, FormGroup, Validators } from '@angular/forms';
import { delay, of } from 'rxjs';
import {
  canSubmit,
  fieldError,
  mustAccept,
  strongPassword,
  trimmedMin,
  usernamePattern,
} from './validators';

const field = (value: string) => new FormControl(value, { nonNullable: true });

describe('trimmedMin', () => {
  it('não conta espaços nas pontas', () => {
    expect(trimmedMin(3)(field('  a  '))).toEqual({ trimmedMin: { required: 3 } });
    expect(trimmedMin(3)(field(' abc '))).toBeNull();
  });
});

describe('strongPassword', () => {
  it.each(['curta1', 'somenteletras', '1234567890'])('recusa "%s"', (password) => {
    expect(strongPassword(field(password))).toEqual({ weakPassword: true });
  });

  it('aceita letras e números com 8 ou mais', () => {
    expect(strongPassword(field('orbita123'))).toBeNull();
  });
});

describe('usernamePattern', () => {
  it.each([
    ['nina_01', true],
    ['Nina', false],
    ['ab', false],
    ['nina-01', false],
  ])('"%s" é válido? %s', (name, isValid) => {
    expect(usernamePattern(field(name)) === null).toBe(isValid);
  });
});

describe('mustAccept', () => {
  it('só passa com a caixa marcada', () => {
    const control = new FormControl(false, { nonNullable: true, validators: mustAccept });
    control.markAsTouched();
    expect(fieldError(control)).toBe('Para continuar, você precisa aceitar.');
    control.setValue(true);
    expect(control.valid).toBe(true);
  });
});

describe('canSubmit', () => {
  const formWith = (accepted: boolean) =>
    new FormGroup({
      username: new FormControl('nina', { asyncValidators: () => of(null).pipe(delay(5)) }),
      rules: new FormControl(accepted, { nonNullable: true, validators: mustAccept }),
    });

  it('não deixa passar um erro enquanto o servidor ainda responde', async () => {
    const form = formWith(false);
    expect(form.invalid).toBe(false); // a armadilha: está "pendente"
    expect(await canSubmit(form)).toBe(false);
  });

  it('espera a resposta e libera', async () => {
    expect(await canSubmit(formWith(true))).toBe(true);
  });
});

describe('fieldError', () => {
  it('fica quieto até a pessoa passar pelo campo', () => {
    const control = new FormControl('', { nonNullable: true, validators: Validators.required });
    expect(fieldError(control)).toBeNull();
    control.markAsTouched();
    expect(fieldError(control)).toBe('Preencha este campo.');
  });
});
