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
        <li [attr.data-band]="topic.band">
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
      gap: 16px;
      margin: 0;
    }
    li {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 4px 8px;
    }
    li {
      --bar-fill: var(--mat-sys-primary);
    }
    li[data-band='SECURE'] {
      --bar-fill: var(--mat-sys-tertiary);
    }
    li[data-band='BEGINNING'] {
      --bar-fill: var(--mat-sys-error);
    }
    meter {
      grid-column: 1 / -1;
      width: 100%;
      height: 8px;
      appearance: none;
      background: var(--mat-sys-surface-container-high);
      border: 0;
      border-radius: var(--mat-sys-corner-full);
    }
    meter::-webkit-meter-bar {
      height: 8px;
      background: var(--mat-sys-surface-container-high);
      border: 0;
      border-radius: var(--mat-sys-corner-full);
    }
    meter::-webkit-meter-optimum-value,
    meter::-webkit-meter-suboptimum-value,
    meter::-webkit-meter-even-less-good-value {
      background: var(--bar-fill);
      border-radius: var(--mat-sys-corner-full);
    }
    meter::-moz-meter-bar {
      background: var(--bar-fill);
      border-radius: var(--mat-sys-corner-full);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MasteryBars {
  protected readonly bandTones: Record<TopicMastery['band'], StatusTone> = {
    BEGINNING: 'error',
    DEVELOPING: 'info',
    SECURE: 'success',
  };
  readonly topics = input.required<TopicMastery[]>();
}
