import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Community } from '../../core/models';
import { CommunityGlyph } from '../../shared/community-glyph';
import { plural } from '../../shared/format';
import { JoinButton } from './join-button';

/** Uma comunidade em lista: explorar e busca. */
@Component({
  selector: 'app-community-row',
  imports: [RouterLink, CommunityGlyph, JoinButton],
  template: `
    <app-community-glyph
      class="glyph"
      [slug]="community().slug"
      [color]="community().color"
      [icon]="community().icon_path"
      [weight]="2.6"
    />
    <div class="min-w-0">
      <h2 class="text-lg">
        <a class="hover:text-link" [routerLink]="['/c', community().slug]">{{
          community().name
        }}</a>
      </h2>
      <p class="mt-0.5 text-soft">{{ community().description }}</p>
      <p class="mt-1 text-sm text-soft">
        {{ count(community().member_count, 'participante') }},
        {{ count(community().post_count, 'publicação', 'publicações') }}
      </p>
    </div>
    <app-join-button [community]="community()" />
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: 3rem minmax(0, 1fr);
      gap: 0.75rem 1.25rem;
      padding: 1.375rem 0;
    }
    .glyph {
      width: 3rem;
    }
    app-join-button {
      grid-column: 2;
    }
    @media (min-width: 40rem) {
      :host {
        grid-template-columns: 3.5rem minmax(0, 1fr) auto;
      }
      .glyph {
        width: 3.5rem;
      }
      app-join-button {
        grid-column: 3;
        align-self: center;
      }
    }
  `,
})
export class CommunityRow {
  readonly community = input.required<Community>();
  protected readonly count = plural;
}
