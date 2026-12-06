import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { PageHeader } from '@tutor-web/ui';

@Component({
  selector: 'tp-forbidden',
  imports: [MatButton, MatIcon, PageHeader, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card">
      <mat-icon aria-hidden="true">lock_outline</mat-icon>
      <tp-page-header title="You don't have access" />
      <p>
        This page is for another role. If you think you should see it, ask your
        school admin.
      </p>
      <a matButton="filled" routerLink="/">Go to your home page</a>
    </div>
  `,
  styles: `
    :host {
      display: block;
      max-width: 1180px;
      margin-inline: auto;
    }
    .card {
      box-sizing: border-box;
      display: grid;
      justify-items: center;
      align-content: center;
      min-height: min(590px, 75dvh);
      padding: var(--tp-space-24);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--tp-radius-card);
      background: var(--mat-sys-surface);
      text-align: center;
    }
    mat-icon {
      display: grid;
      place-items: center;
      width: 80px;
      height: 80px;
      margin-block-end: var(--tp-space-12);
      border-radius: var(--tp-radius-dialog);
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      font-size: 32px;
    }
    p {
      max-inline-size: 36ch;
      margin: 0 0 var(--tp-space-20);
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
  `,
})
export class Forbidden {}
