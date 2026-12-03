import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { PageHeader } from '@tutor-web/ui';
import { NotificationInbox } from './notification-inbox';
import { NotificationPreferencesPage } from './notification-preferences';

@Component({
  selector: 'tp-notifications-page',
  imports: [
    MatTab,
    MatTabContent,
    MatTabGroup,
    NotificationInbox,
    NotificationPreferencesPage,
    PageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <tp-page-header title="Notifications" />
    <mat-tab-group>
      <mat-tab label="Inbox">
        <tp-notification-inbox />
      </mat-tab>
      <mat-tab label="Preferences">
        <ng-template matTabContent>
          <tp-notification-preferences />
        </ng-template>
      </mat-tab>
    </mat-tab-group>
  `,
})
export class NotificationsPage {}
