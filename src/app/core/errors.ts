/** O que deu errado, do ponto de vista da interface. */
export type ErrorKind =
  'offline' | 'forbidden' | 'not-found' | 'duplicate' | 'rate-limit' | 'invalid' | 'unknown';

/** Erro com uma mensagem que pode ser mostrada na tela como está. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly kind: ErrorKind = 'unknown',
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AppError';
  }
}

// Códigos do Supabase Auth: https://supabase.com/docs/guides/auth/debugging/error-codes
const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha não conferem.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar. O link está na sua caixa de entrada.',
  user_already_exists: 'Já existe uma conta com este e-mail. Tente entrar.',
  email_exists: 'Já existe uma conta com este e-mail. Tente entrar.',
  email_address_invalid: 'Este e-mail não é aceito. Confira se está escrito certo.',
  // O servidor de e-mail que vem com o Supabase só entrega para quem cuida do projeto.
  email_address_not_authorized: 'Este site ainda não consegue enviar e-mails para esse endereço.',
  weak_password: 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.',
  same_password: 'A senha nova precisa ser diferente da atual.',
  over_email_send_rate_limit:
    'Muitos e-mails em pouco tempo. Espere alguns minutos e tente de novo.',
  over_request_rate_limit:
    'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.',
  session_not_found: 'Sua sessão terminou. Entre de novo.',
};

/**
 * Traduz qualquer falha para um AppError.
 *
 * Recebe `unknown` de propósito: num catch, nada garante o que foi lançado, e o
 * TypeScript nos obriga a verificar antes de usar.
 */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const code = textField(error, 'code');
  const message = textField(error, 'message');

  // As funções do banco usam PT + status HTTP e já escrevem a mensagem em português.
  if (code.startsWith('PT')) {
    const kinds: Record<string, ErrorKind> = {
      PT401: 'forbidden',
      PT403: 'forbidden',
      PT404: 'not-found',
      PT429: 'rate-limit',
    };
    return new AppError(message, kinds[code] ?? 'invalid', { cause: error });
  }

  if (code in AUTH_MESSAGES) {
    return new AppError(AUTH_MESSAGES[code], 'invalid', { cause: error });
  }

  switch (code) {
    case '23505':
      return new AppError('Isso já existe.', 'duplicate', { cause: error });
    case '23514':
    case '22001':
      return new AppError('Algum campo está fora do tamanho ou formato aceito.', 'invalid', {
        cause: error,
      });
    case '42501':
      return new AppError('Você não tem permissão para fazer isso.', 'forbidden', { cause: error });
    case 'PGRST116': // pediu uma linha e não veio nenhuma
    case '22P02': // id que nem tem formato de id
      return new AppError('Não encontramos o que você procura.', 'not-found', { cause: error });
  }

  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(message)) {
    return new AppError(
      'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
      'offline',
      {
        cause: error,
      },
    );
  }

  return new AppError('Algo falhou do nosso lado. Tente de novo em instantes.', 'unknown', {
    cause: error,
  });
}

function textField(value: unknown, key: string): string {
  if (typeof value === 'object' && value !== null && key in value) {
    const field = (value as Record<string, unknown>)[key];
    return typeof field === 'string' ? field : '';
  }
  return '';
}

/**
 * O Supabase não lança exceção: devolve { data, error }. Esta função transforma isso
 * no fluxo normal do TypeScript: ou volta o dado, ou lança um AppError.
 */
export function unwrap<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) {
    throw toAppError(result.error);
  }
  return result.data as NonNullable<T>;
}
