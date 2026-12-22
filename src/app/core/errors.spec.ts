import { AppError, toAppError, unwrap } from './errors';

describe('toAppError', () => {
  it('usa a mensagem escrita pelas funções do banco', () => {
    const error = toAppError({ code: 'PT403', message: 'Entre na comunidade para publicar nela.' });
    expect(error.kind).toBe('forbidden');
    expect(error.message).toBe('Entre na comunidade para publicar nela.');
  });

  it('traduz códigos do login', () => {
    expect(toAppError({ code: 'invalid_credentials', message: 'Invalid login' }).message).toBe(
      'E-mail ou senha não conferem.',
    );
  });

  it('reconhece falta de internet', () => {
    expect(toAppError(new TypeError('Failed to fetch')).kind).toBe('offline');
  });

  it('nunca mostra o texto técnico de um erro desconhecido', () => {
    const error = toAppError({ code: 'XX000', message: 'relation "posts" does not exist' });
    expect(error.message).not.toContain('relation');
    expect(error.cause).toMatchObject({ code: 'XX000' });
  });

  it.each([undefined, null, 'texto', 42])('aguenta %s', (thrown) => {
    expect(toAppError(thrown)).toBeInstanceOf(AppError);
  });

  it('não embrulha duas vezes', () => {
    const original = new AppError('Só isto.');
    expect(toAppError(original)).toBe(original);
  });
});

describe('unwrap', () => {
  it('devolve o dado', () => {
    expect(unwrap({ data: [1], error: null })).toEqual([1]);
  });

  it('lança quando há erro', () => {
    expect(() => unwrap({ data: null, error: { code: '42501' } })).toThrow('permissão');
  });
});
