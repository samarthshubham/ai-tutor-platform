import { PercentPipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TopicMastery } from '@tutor-web/api';
import { StatusChip, StatusTone } from '@tutor-web/ui';

@Component({
  selector: 'tp-mastery-bars',
  imports: [PercentPipe, StatusChip, TitleCasePipe],
  template: `
    <ul aria-label="Mastery by topic">
      @for (topic of topics(); track topic.topicId) {
        <li>
          <span>{{ topic.topicName }}</span>
          <span>
            <tp-status-chip [tone]="bandTones[topic.band]">
              {{ topic.band | titlecase }} · {{ topic.mastery | percent }}
            </tp-status-chip>
          </span>
          <meter
            min="0"
            max="1"
            [value]="topic.mastery"
            [attr.aria-label]="topic.topicName + ' mastery'"
          ></meter>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    li {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 4px 8px;
    }
    meter {
      grid-column: 1 / -1;
      width: 100%;
      height: 16px;
      accent-color: var(--mat-sys-primary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MasteryBars {
  protected readonly bandTones: Record<TopicMastery['band'], StatusTone> = {
    BEGINNING: 'neutral',
    DEVELOPING: 'info',
    SECURE: 'success',
  };
  readonly topics = input.required<TopicMastery[]>();
}
