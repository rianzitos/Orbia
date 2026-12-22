import { DOCUMENT, Service, computed, effect, inject, signal } from '@angular/core';

type ThemeName = 'light' | 'dark';

const STORAGE_KEY = 'orbia-theme';

/** Tema claro ou escuro. Sem escolha salva, segue o sistema operacional. */
@Service()
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly systemQuery = this.document.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)',
  );

  private readonly system = signal<ThemeName>(this.systemQuery?.matches ? 'dark' : 'light');
  private readonly chosen = signal<ThemeName | null>(readSaved());

  readonly current = computed(() => this.chosen() ?? this.system());

  constructor() {
    this.systemQuery?.addEventListener('change', (event) =>
      this.system.set(event.matches ? 'dark' : 'light'),
    );

    effect(() => {
      const theme = this.chosen();
      if (theme) {
        this.document.documentElement.dataset['theme'] = theme;
        try {
          localStorage.setItem(STORAGE_KEY, theme);
        } catch {
          // Navegação privada pode bloquear o armazenamento. O tema só não fica salvo.
        }
      }
    });
  }

  toggle(): void {
    this.chosen.set(this.current() === 'dark' ? 'light' : 'dark');
  }
}

function readSaved(): ThemeName | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch {
    return null;
  }
}
