import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { filter, firstValueFrom } from 'rxjs';

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Como Validators.minLength, mas espaços nas pontas não contam. Igual ao banco (btrim). */
export function trimmedMin(length: number): ValidatorFn {
  return (control: AbstractControl<string>): ValidationErrors | null =>
    control.value.trim().length >= length ? null : { trimmedMin: { required: length } };
}

export function usernamePattern(control: AbstractControl<string>): ValidationErrors | null {
  return USERNAME_PATTERN.test(control.value) ? null : { username: true };
}

export function strongPassword(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value;
  return value.length >= 8 && /[a-z]/i.test(value) && /\d/.test(value)
    ? null
    : { weakPassword: true };
}

/** Para caixas de "li e aceito": só marcada vale. */
export function mustAccept(control: AbstractControl<boolean>): ValidationErrors | null {
  return control.value ? null : { notAccepted: true };
}

/**
 * O formulário pode ser enviado? Espera os validadores que consultam o servidor.
 *
 * Enquanto um deles não responde, o Angular marca o formulário como "pendente" e não como
 * "inválido", mesmo que outro campo esteja errado. Perguntar só por `invalid` deixaria
 * passar esse erro de quem envia rápido.
 */
export async function canSubmit(form: AbstractControl): Promise<boolean> {
  if (form.pending) {
    await firstValueFrom(form.statusChanges.pipe(filter((status) => status !== 'PENDING')));
  }
  return form.valid;
}

/** Mensagem do primeiro erro do campo, ou null enquanto a pessoa ainda não passou por ele. */
export function fieldError(control: AbstractControl): string | null {
  if (!control.touched || !control.errors) {
    return null;
  }
  const errors = control.errors;
  if (errors['server']) return errors['server'] as string;
  if (errors['required']) return 'Preencha este campo.';
  if (errors['notAccepted']) return 'Para continuar, você precisa aceitar.';
  if (errors['email']) return 'Este e-mail parece incompleto.';
  if (errors['weakPassword']) return 'Use pelo menos 8 caracteres, com letras e números.';
  if (errors['trimmedMin']) {
    const { required } = errors['trimmedMin'] as { required: number };
    return required === 1 ? 'Preencha este campo.' : `Escreva pelo menos ${required} caracteres.`;
  }
  if (errors['maxlength']) {
    const { requiredLength } = errors['maxlength'] as { requiredLength: number };
    return `Use no máximo ${requiredLength} caracteres.`;
  }
  if (errors['username']) return 'Use de 3 a 24 letras minúsculas, números ou _.';
  if (errors['taken']) return 'Este nome de usuário já está em uso.';
  if (errors['pattern']) return 'Use só letras minúsculas, números e hífen.';
  return 'Confira este campo.';
}
