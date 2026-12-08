import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { Course, PracticeApi } from '@tutor-web/api';
import { catchError, map, of } from 'rxjs';
import { allPages } from '../questions/all-pages';

@Component({
  selector: 'tp-continue-practice-card',
  imports: [MatButton, MatIcon, RouterLink],
  template: `
    @if (session(); as practice) {
      <section class="continue" aria-label="Continue practice">
        <span class="icon" aria-hidden="true">
          <mat-icon>play_arrow</mat-icon>
        </span>
        <div class="text">
          <span class="eyebrow">Continue</span>
          <strong>{{ practice.title }}</strong>
          <span class="detail">
            @if (courseTitle(); as title) {
              {{ title }} ·
            }
            {{ answered() }} of {{ practice.items.length }} answered
          </span>
        </div>
        <a matButton="outlined" [routerLink]="['/practice', practice.id]">
          Resume
        </a>
      </section>
    }
  `,
  styleUrl: './continue-practice-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContinuePracticeCard {
  private readonly api = inject(PracticeApi);
  readonly courses = input.required<Course[]>();
  private readonly latest = rxResource({
    stream: () =>
      allPages((page) => this.api.list({ page })).pipe(
        map((sessions) =>
          sessions
            .filter(({ status }) => status === 'IN_PROGRESS')
            .sort((left, right) =>
              right.createdAt.localeCompare(left.createdAt),
            )
            .at(0),
        ),
        catchError(() => of(undefined)),
      ),
  });
  protected readonly session = computed(() => this.latest.value());
  protected readonly answered = computed(
    () =>
      this.session()?.items.filter(({ attempt }) => attempt.status !== 'DRAFT')
        .length ?? 0,
  );
  protected readonly courseTitle = computed(
    () =>
      this.courses().find(({ id }) => id === this.session()?.courseId)?.title,
  );
}
