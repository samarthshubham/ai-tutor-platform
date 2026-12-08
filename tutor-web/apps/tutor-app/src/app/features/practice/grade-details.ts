import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { PracticeGrade } from '@tutor-web/api';
import { Markdown } from '../lessons/markdown';

@Component({
  selector: 'tp-grade-details',
  imports: [Markdown],
  templateUrl: './grade-details.html',
  styleUrl: './grade-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradeDetails {
  readonly grade = input.required<PracticeGrade>();
  protected readonly label = computed(() => {
    const grade = this.grade();
    switch (grade.source) {
      case 'AUTO':
        return 'Automatically graded';
      case 'AI':
        return 'AI graded';
      case 'HUMAN':
        return grade.graderName
          ? `Graded by ${grade.graderName}`
          : 'Graded by staff';
    }
  });
}
