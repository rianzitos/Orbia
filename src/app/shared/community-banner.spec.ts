import { TestBed } from '@angular/core/testing';
import { CommunityBanner } from './community-banner';

describe('CommunityBanner', () => {
  function setup(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(CommunityBanner);
    const host = fixture.nativeElement as HTMLElement;
    const show = (values: Record<string, unknown>) => {
      for (const [name, value] of Object.entries(values)) {
        fixture.componentRef.setInput(name, value);
      }
      fixture.detectChanges();
    };
    show({ slug: 'padaria', ...inputs });
    return {
      show,
      people: () =>
        [...host.querySelectorAll('.people circle')].map(
          (dot) => `${dot.getAttribute('cx')} ${dot.getAttribute('cy')}`,
        ),
      me: () => host.querySelector('.me'),
      image: () => host.querySelector('img'),
      fixture,
    };
  }

  it('mostra cada participante como um ponto', () => {
    const { people, me } = setup({ members: 5 });
    expect(people()).toHaveLength(5);
    expect(me()).toBeNull();
  });

  it('quem entra ganha o próprio ponto, e os outros não saem do lugar', () => {
    const { show, people, me } = setup({ members: 5 });
    const before = people();
    show({ members: 6, mine: true });
    expect(me()).not.toBeNull();
    expect(people()).toEqual(before);
  });

  it('numa comunidade enorme, para de desenhar gente antes de virar uma mancha', () => {
    const { people } = setup({ members: 50_000 });
    expect(people().length).toBeLessThanOrEqual(24);
  });

  it('troca o desenho pela imagem enviada', () => {
    const { image, people } = setup({ members: 5, image: '/serra.webp' });
    expect(image()?.getAttribute('src')).toBe('/serra.webp');
    expect(people()).toEqual([]);
  });

  it('volta para o desenho se a imagem não existe mais', () => {
    const { image, people, fixture } = setup({ members: 5, image: '/sumiu.webp' });
    image()!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(image()).toBeNull();
    expect(people()).toHaveLength(5);
  });
});
