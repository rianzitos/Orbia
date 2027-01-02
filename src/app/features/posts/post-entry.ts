import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCornerDownRight } from '@lucide/angular';
import { Images } from '../../core/images';
import type { FeedPost } from '../../core/models';
import { AuthorName } from '../../shared/author-name';
import { CommunityGlyph } from '../../shared/community-glyph';
import { plainText, plural } from '../../shared/format';
import { TimeAgo } from '../../shared/time-ago';
import { OrbitFigure } from '../tier-lists/orbit-figure';
import { PostMenu } from './post-menu';
import { VoteRing } from './vote-ring';

/** Uma publicação na lista. */
@Component({
  selector: 'app-post-entry',
  imports: [
    RouterLink,
    AuthorName,
    VoteRing,
    CommunityGlyph,
    TimeAgo,
    OrbitFigure,
    PostMenu,
    LucideCornerDownRight,
  ],
  template: `
    <article [attr.aria-labelledby]="'t-' + post().id">
      <app-vote-ring class="vote" [post]="post()" />

      <div class="min-w-0">
        <p class="meta">
          @if (showCommunity()) {
            <a class="community" [routerLink]="['/c', post().community_slug]">
              <app-community-glyph
                [slug]="post().community_slug"
                [color]="post().community_color"
                [icon]="post().community_icon_path"
              />{{ post().community_name }}
            </a>
          }
          <span>
            <app-author-name [username]="post().author_username" [name]="post().author_name" />,
            <app-time-ago [date]="post().created_at" />
          </span>
          @if (post().origin; as origin) {
            <span>
              Versão da
              <a class="hover:underline" [routerLink]="['/p', origin.id]"
                >tier list de {{ origin.author_name }}</a
              >
            </span>
          }
        </p>

        <h2 [id]="'t-' + post().id">
          <a [routerLink]="['/p', post().id]">{{ post().title }}</a>
        </h2>

        @if (excerpt()) {
          <p class="excerpt" [class.short]="post().type !== 'text'">{{ excerpt() }}</p>
        }

        @if (post().type === 'tier_list' && post().tiers; as tiers) {
          <a class="media" [routerLink]="['/p', post().id]" tabindex="-1" aria-hidden="true">
            <app-orbit-figure [tiers]="tiers" />
          </a>
        }
        @if (post().image_path; as path) {
          <a class="media" [routerLink]="['/p', post().id]" tabindex="-1">
            <img
              [src]="images.smallUrl(path)"
              [attr.srcset]="
                images.smallUrl(path) + ' 720w, ' + images.url('post-images', path) + ' 1600w'
              "
              sizes="(min-width: 46rem) 40rem, 100vw"
              [attr.width]="post().image_width"
              [attr.height]="post().image_height"
              [alt]="post().image_alt || post().title"
              loading="lazy"
              decoding="async"
            />
          </a>
        }

        <div class="actions">
          <a class="btn btn-bare" [routerLink]="['/p', post().id]" fragment="comentarios">
            <svg lucideCornerDownRight aria-hidden="true"></svg>
            {{ replies() }}
          </a>
          <app-post-menu [post]="post()" (removed)="removed.emit()" />
        </div>
      </div>
    </article>
  `,
  styleUrl: './post-entry.css',
})
export class PostEntry {
  protected readonly images = inject(Images);

  readonly post = input.required<FeedPost>();
  readonly showCommunity = input(true);
  readonly removed = output<void>();

  protected readonly excerpt = computed(() => {
    const text = plainText(this.post().excerpt);
    return this.post().is_truncated ? text.replace(/[\s.,:;]*$/, '…') : text;
  });
  protected readonly replies = computed(() => {
    const count = this.post().comment_count;
    return count === 0 ? 'Comentar' : plural(count, 'comentário');
  });
}
