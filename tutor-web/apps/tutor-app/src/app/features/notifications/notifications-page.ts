import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeader } from '@tutor-web/ui';
import { NotificationInbox } from './notification-inbox';
import { NotificationPreferencesPage } from './notification-preferences';

@Component({
  selector: 'tp-notifications-page',
  imports: [NotificationInbox, NotificationPreferencesPage, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <tp-page-header
      title="Notifications"
      subtitle="Grades, assignments and new lessons, newest first."
    />
    <div class="panels">
      <tp-notification-inbox />
      <tp-notification-preferences />
    </div>
  `,
  styles: `
    :host {
      display: block;
      max-width: 1180px;
      margin-inline: auto;
    }
    .panels {
      display: grid;
      grid-template-columns: minmax(0, 2.2fr) minmax(280px, 1fr);
      align-items: start;
      gap: var(--tp-space-24);
    }
    @media (width < 960px) {
      .panels {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class NotificationsPage {}
