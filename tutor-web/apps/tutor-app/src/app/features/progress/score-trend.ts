import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { DailyScore } from '@tutor-web/api';

const dayMs = 86_400_000;

@Component({
  selector: 'tp-score-trend',
  imports: [DatePipe, DecimalPipe],
  template: `
    <svg
      viewBox="0 0 360 145"
      role="img"
      aria-label="Average score by UTC date, from zero to one hundred percent"
    >
      <line x1="40" x2="340" y1="20" y2="20" class="gridline" />
      <line x1="40" x2="340" y1="70" y2="70" class="gridline" />
      <line x1="40" x2="340" y1="120" y2="120" class="gridline" />
      <text x="4" y="24">100%</text>
      <text x="4" y="74">50%</text>
      <text x="4" y="124">0%</text>
      <polyline [attr.points]="path()" class="series" />
      @for (point of points(); track point.date) {
        <circle [attr.cx]="point.x" [attr.cy]="point.y" r="3" class="point" />
      }
      <text x="40" y="140">
        {{ utcDay(days()[0]?.date) | date: 'MMM d' : 'UTC' }}
      </text>
      @if (days().length > 1) {
        <text x="340" y="140" text-anchor="end">
          {{ utcDay(days().at(-1)?.date) | date: 'MMM d' : 'UTC' }}
        </text>
      }
    </svg>
    <details>
      <summary>Show score trend data</summary>
      <table>
        <caption>
          Average score by UTC date
        </caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Average score</th>
            <th scope="col">Attempts</th>
          </tr>
        </thead>
        <tbody>
          @for (day of days(); track day.date) {
            <tr>
              <th scope="row">
                {{ utcDay(day.date) | date: 'mediumDate' : 'UTC' }}
              </th>
              <td>{{ day.averageScore | number: '1.0-2' }}%</td>
              <td>{{ day.attempts }}</td>
            </tr>
          }
        </tbody>
      </table>
    </details>
  `,
  styleUrl: './progress.scss',
  styles: `
    svg {
      display: block;
      width: min(100%, 540px);
    }
    text {
      fill: var(--mat-sys-on-surface);
      font-size: 11px;
    }
    .gridline {
      stroke: var(--mat-sys-outline-variant);
    }
    .series {
      stroke: var(--mat-sys-primary);
      stroke-width: 2;
      fill: none;
    }
    .point {
      fill: var(--mat-sys-primary);
    }
    summary {
      cursor: pointer;
      margin: 12px 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScoreTrend {
  readonly scores = input.required<DailyScore[]>();
  protected readonly days = computed(() =>
    [...this.scores()].sort((left, right) =>
      left.date.localeCompare(right.date),
    ),
  );
  protected readonly points = computed(() => {
    const days = this.days();
    const start = Date.parse(days[0]?.date ?? '');
    const end = Date.parse(days.at(-1)?.date ?? '');
    const span = Math.max(dayMs, end - start);
    return days.map((day) => ({
      date: day.date,
      x: 40 + (300 * (Date.parse(day.date) - start)) / span,
      y: 120 - day.averageScore,
    }));
  });
  protected readonly path = computed(() =>
    this.points()
      .map(({ x, y }) => `${x},${y}`)
      .join(' '),
  );

  protected utcDay(date: string | undefined): string | null {
    return date ? `${date}T00:00:00Z` : null;
  }
}
