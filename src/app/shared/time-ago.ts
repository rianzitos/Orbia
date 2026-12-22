import { Component, computed, input } from '@angular/core';
import { longDate, timeAgo } from './format';

@Component({
  selector: 'app-time-ago',
  template: `<time [attr.datetime]="date()" [title]="full()">{{ text() }}</time>`,
})
export class TimeAgo {
  readonly date = input.required<string>();

  protected readonly text = computed(() => timeAgo(this.date()));
  protected readonly full = computed(() => longDate(this.date()));
}
