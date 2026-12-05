import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ProgressApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { ErrorBanner, Loading } from '@tutor-web/ui';
import { resourceError } from '../shared/resource-error';
import { ClassTables } from './class-tables';

@Component({
  selector: 'tp-class-progress',
  imports: [ClassTables, ErrorBanner, Loading],
  template: `
    @if (progress.isLoading()) {
      <tp-loading variant="skeleton" label="Loading class progress…" />
    } @else if (error(progress); as failure) {
      <tp-error-banner [error]="failure" (retry)="progress.reload()" />
    } @else if (progress.hasValue()) {
      <tp-class-tables
        [progress]="progress.value()"
        [linkStudents]="role() === 'TEACHER'"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClassProgress {
  private readonly api = inject(ProgressApi);
  readonly courseId = input.required<string>();
  protected readonly role = inject(AuthService).role;
  protected readonly error = resourceError;
  protected readonly progress = rxResource({
    params: this.courseId,
    stream: ({ params }) => this.api.course(params),
  });
}
