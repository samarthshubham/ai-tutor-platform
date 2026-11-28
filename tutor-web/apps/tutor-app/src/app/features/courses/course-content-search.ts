import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatCard,
  MatCardContent,
  MatCardHeader,
  MatCardTitle,
} from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ContentApi, ContentSearchQuery } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading } from '@tutor-web/ui';
import { resourceError } from '../shared/resource-error';

@Component({
  selector: 'tp-course-content-search',
  imports: [
    DecimalPipe,
    EmptyState,
    ErrorBanner,
    Loading,
    MatButton,
    MatCard,
    MatCardContent,
    MatCardHeader,
    MatCardTitle,
    MatFormField,
    MatInput,
    MatLabel,
    ReactiveFormsModule,
  ],
  template: `
    <section aria-labelledby="course-content-search-title">
      <h2 id="course-content-search-title">Try a search</h2>
      <form [formGroup]="form" (ngSubmit)="search()">
        <mat-form-field>
          <mat-label>Search published lessons</mat-label>
          <input matInput formControlName="query" required />
        </mat-form-field>
        <button
          matButton="filled"
          type="submit"
          [disabled]="!form.controls.query.value.trim() || results.isLoading()"
        >
          Search
        </button>
      </form>
      @if (results.isLoading()) {
        <tp-loading label="Searching published lessons…" />
      } @else if (searchError(); as failure) {
        <tp-error-banner [error]="failure" (retry)="results.reload()" />
      } @else if (results.hasValue()) {
        @for (result of results.value(); track result.chunkId) {
          <mat-card>
            <mat-card-header>
              <mat-card-title>{{ result.lessonTitle }}</mat-card-title>
            </mat-card-header>
            <mat-card-content>
              <p>Score {{ result.score | number: '1.2-3' }}</p>
              <p class="passage">{{ result.text }}</p>
            </mat-card-content>
          </mat-card>
        } @empty {
          <tp-empty-state
            title="No matching passages"
            message="Try a different search."
          />
        }
      }
    </section>
  `,
  styles: `
    section {
      margin-block: 24px;
    }
    form {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: baseline;
    }
    mat-form-field {
      flex: 1 1 240px;
    }
    mat-card + mat-card {
      margin-block-start: 12px;
    }
    .passage {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseContentSearch {
  private readonly api = inject(ContentApi);
  private readonly request = signal<ContentSearchQuery | undefined>(undefined);
  readonly courseId = input.required<string>();
  readonly form = inject(FormBuilder).nonNullable.group({
    query: ['', Validators.required],
  });
  readonly results = rxResource({
    params: () => {
      const request = this.request();
      return request?.courseId === this.courseId() ? request : undefined;
    },
    stream: ({ params }) => this.api.search(params),
  });
  readonly searchError = () => resourceError(this.results);

  search(): void {
    const query = this.form.controls.query.value.trim();
    if (query && !this.results.isLoading()) {
      this.request.set({ courseId: this.courseId(), query });
    }
  }
}
