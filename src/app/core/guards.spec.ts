import { safeReturnPath } from './guards';

describe('safeReturnPath', () => {
  it.each([
    ['/publicar?em=padaria', '/publicar?em=padaria'],
    [undefined, '/'],
    ['https://golpe.com', '/'],
    ['//golpe.com', '/'],
    ['/\\golpe.com', '/'],
    ['javascript:alert(1)', '/'],
  ])('%s leva para %s', (path, expected) => {
    expect(safeReturnPath(path)).toBe(expected);
  });
});
