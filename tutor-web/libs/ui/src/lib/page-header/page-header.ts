import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'tp-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div class="heading">
        <ng-content select="[tpLeading]" />
        <div>
          <h1>{{ title() }}</h1>
          @if (subtitle(); as subtitle) {
            <p>{{ subtitle }}</p>
          }
        </div>
      </div>
      <div class="actions"><ng-content /></div>
    </header>
  `,
  styles: `
    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px 16px;
      flex-wrap: wrap;
      margin-bottom: 24px;
    }
    .heading {
      display: flex;
      align-items: center;
      gap: 16px;
      min-inline-size: 0;
    }
    h1 {
      margin: 0;
      font: var(--mat-sys-headline-small);
      color: var(--mat-sys-on-surface);
    }
    p {
      margin: 4px 0 0;
      font: var(--mat-sys-body-medium);
      color: var(--mat-sys-on-surface-variant);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      margin-inline-start: auto;
      gap: 8px;
    }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
