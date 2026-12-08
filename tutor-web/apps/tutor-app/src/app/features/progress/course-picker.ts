import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
} from '@angular/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { Course } from '@tutor-web/api';

@Component({
  selector: 'tp-progress-course-picker',
  imports: [MatFormField, MatLabel, MatOption, MatSelect],
  template: `
    <mat-form-field>
      <mat-label>Course</mat-label>
      <mat-select
        [value]="courseId()"
        (selectionChange)="courseId.set($event.value)"
      >
        @for (course of courses(); track course.id) {
          <mat-option [value]="course.id">{{ course.title }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: 'mat-form-field { min-inline-size: 14rem; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursePicker {
  readonly courses = input.required<Course[]>();
  readonly courseId = model.required<string>();
}
