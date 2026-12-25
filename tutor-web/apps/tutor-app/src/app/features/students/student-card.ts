import { DatePipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StatusChip } from '@tutor-web/ui';
import { DEVELOPING_MASTERY, studentInitials } from './student-data';

export interface StudentCardData {
  id: string;
  displayName: string;
  courses: string[];
  averageMastery: number | null;
  lastActiveAt: string | null;
  weakestTopic: string | null;
}

@Component({
  selector: 'tp-student-card',
  host: { 'data-testid': 'student-card' },
  imports: [DatePipe, PercentPipe, RouterLink, StatusChip],
  template: `
    @let data = student();
    <article class="student-card">
      <header>
        <span class="avatar" aria-hidden="true">{{
          initials(data.displayName)
        }}</span>
        <div>
          <h2>
            <a [routerLink]="['/students', data.id]">{{ data.displayName }}</a>
          </h2>
          <p>{{ data.courses.join(' · ') || 'No enrolled courses' }}</p>
        </div>
        @if (
          data.averageMastery !== null &&
          data.averageMastery < developingMastery
        ) {
          <tp-status-chip tone="warning">Needs help</tp-status-chip>
        }
      </header>
      <div class="mastery">
        <span>Average mastery</span>
        <strong>{{
          data.averageMastery === null
            ? 'No grades yet'
            : (data.averageMastery | percent)
        }}</strong>
        @if (data.averageMastery !== null) {
          <meter
            min="0"
            max="1"
            [value]="data.averageMastery"
            aria-label="Average mastery"
          ></meter>
        }
      </div>
      <dl>
        <div>
          <dt>Last practice</dt>
          <dd>
            {{
              data.lastActiveAt
                ? (data.lastActiveAt | date: 'mediumDate')
                : 'No practice activity yet'
            }}
          </dd>
        </div>
        <div>
          <dt>Weakest topic</dt>
          <dd>{{ data.weakestTopic ?? 'No graded topics yet' }}</dd>
        </div>
      </dl>
    </article>
  `,
  styleUrl: './student-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCard {
  readonly student = input.required<StudentCardData>();
  protected readonly initials = studentInitials;
  protected readonly developingMastery = DEVELOPING_MASTERY;
}
