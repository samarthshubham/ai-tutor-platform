import { DatePipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface StudentCardData {
  id: string;
  displayName: string;
  averageMastery: number | null;
  lastActiveAt: string | null;
}

@Component({
  selector: 'tp-student-card',
  imports: [DatePipe, PercentPipe, RouterLink],
  template: `
    <article class="panel">
      <h2>
        <a [routerLink]="['/students', student().id]">{{
          student().displayName
        }}</a>
      </h2>
      <p>
        Average mastery:
        {{
          student().averageMastery === null
            ? 'No grades yet'
            : (student().averageMastery | percent)
        }}
      </p>
      <p>
        Last active:
        {{
          student().lastActiveAt
            ? (student().lastActiveAt | date: 'mediumDate')
            : 'No practice activity yet'
        }}
      </p>
    </article>
  `,
  styleUrl: '../progress/progress.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCard {
  readonly student = input.required<StudentCardData>();
}
