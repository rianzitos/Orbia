import { TestBed } from '@angular/core/testing';
import { Theme } from './theme';

describe('Theme', () => {
  let bar: HTMLMetaElement;

  beforeEach(() => {
    localStorage.clear();
    bar = document.createElement('meta');
    bar.name = 'theme-color';
    document.head.append(bar);
  });

  afterEach(() => {
    bar.remove();
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('sem escolha, não mexe em nada: quem manda é o sistema', () => {
    TestBed.inject(Theme);
    TestBed.tick();

    expect(document.documentElement.dataset['theme']).toBeUndefined();
    expect(bar.content).toBe('');
  });

  it('a escolha vale para a página, para a barra do navegador e para a próxima visita', () => {
    const theme = TestBed.inject(Theme);
    const before = theme.current();

    theme.toggle();
    TestBed.tick();
    const chosen = theme.current();
    const colorWhenChosen = bar.content;
    theme.toggle();
    TestBed.tick();

    expect(chosen).not.toBe(before);
    expect(document.documentElement.dataset['theme']).toBe(before);
    expect(localStorage.getItem('orbia-theme')).toBe(before);
    expect(colorWhenChosen).toMatch(/^#/);
    expect(bar.content).not.toBe(colorWhenChosen);
  });
});
