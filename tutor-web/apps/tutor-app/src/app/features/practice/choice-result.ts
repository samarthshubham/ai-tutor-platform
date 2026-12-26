import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PracticeItem } from '@tutor-web/api';

@Component({
  selector: 'tp-choice-result',
  host: { 'data-testid': 'choice-result' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (item().question.options; as options) {
      @let selected = item().attempt.selectedOption;
      @let correct = item().question.correctOption;
      <p>
        Selected option:
        {{ selected === null ? 'No option selected' : options[selected] }}
      </p>
      @if (correct !== undefined) {
        <p>Correct option: {{ options[correct] }}</p>
      }
      @if (item().attempt.grade?.source === 'AUTO') {
        <p>
          <strong>{{
            item().attempt.grade?.score === 100 ? 'Correct' : 'Incorrect'
          }}</strong>
        </p>
      }
    }
  `,
})
export class ChoiceResult {
  readonly item = input.required<PracticeItem>();
}
