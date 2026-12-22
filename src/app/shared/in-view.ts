import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/** Avisa quando o elemento está perto de aparecer. Usado para carregar mais no feed. */
@Directive({ selector: '[appInView]' })
export class InView {
  readonly appInView = output<void>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          this.appInView.emit();
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(element);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }
}
