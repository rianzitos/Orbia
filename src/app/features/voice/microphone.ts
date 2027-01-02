import { InjectionToken } from '@angular/core';
import { AppError } from '../../core/errors';

/** Pede o microfone. Um InjectionToken para os testes não dependerem de um de verdade. */
export const OPEN_MICROPHONE = new InjectionToken<() => Promise<MediaStream>>('microphone', {
  providedIn: 'root',
  factory: () => openMicrophone,
});

async function openMicrophone(): Promise<MediaStream> {
  // O navegador só oferece o microfone em endereço seguro: https, ou localhost.
  if (!('mediaDevices' in navigator) || !('RTCPeerConnection' in window)) {
    throw new AppError('Este navegador não consegue usar o microfone aqui.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    throw new AppError(microphoneProblem(error), 'invalid', { cause: error });
  }
}

export function microphoneProblem(error: unknown): string {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError':
      return 'O navegador não liberou o microfone. Permita no ícone ao lado do endereço do site e tente de novo.';
    case 'NotFoundError':
      return 'Nenhum microfone encontrado. Conecte um e tente de novo.';
    case 'NotReadableError':
      return 'Outro programa está usando o microfone. Feche-o e tente de novo.';
    default:
      return 'Não deu para usar o microfone. Tente de novo.';
  }
}
