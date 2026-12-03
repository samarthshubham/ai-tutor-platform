import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import {
  rxResource,
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { ChatApi, CourseApi } from '@tutor-web/api';
import { EmptyState, ErrorBanner, Loading, PageHeader } from '@tutor-web/ui';
import { filter, map, startWith } from 'rxjs';
import { allPages } from '../questions/all-pages';
import { Mutation } from '../shared/mutation';
import { resourceError } from '../shared/resource-error';
import { ChatThread } from './chat-thread';

@Component({
  selector: 'tp-chat-page',
  imports: [
    ChatThread,
    EmptyState,
    ErrorBanner,
    Loading,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatLabel,
    MatOption,
    MatSelect,
    PageHeader,
    ReactiveFormsModule,
    RouterLink,
    RouterLinkActive,
  ],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPage {
  private readonly api = inject(ChatApi);
  private readonly courseApi = inject(CourseApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly untilDestroyed = takeUntilDestroyed<boolean | undefined>();
  private readonly deleteDialog =
    viewChild.required<TemplateRef<unknown>>('deleteDialog');

  protected readonly conversationId = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() =>
        this.route.firstChild?.snapshot?.paramMap.get('conversationId'),
      ),
    ),
    { requireSync: true },
  );
  protected readonly conversations = rxResource({
    stream: () => this.api.list(),
  });
  protected readonly courses = rxResource({
    stream: () => allPages((page) => this.courseApi.list(page)),
  });
  protected readonly courseId = new FormControl('', { nonNullable: true });
  protected readonly choosingCourse = signal(false);
  protected readonly thread = viewChild(ChatThread);
  protected readonly mutation = new Mutation();
  protected readonly error = resourceError;

  protected newConversation(): void {
    if (!this.courses.hasValue()) return;
    const courses = this.courses.value();
    if (courses.length === 1) {
      this.create(courses[0].id);
    } else if (courses.length > 1) {
      this.courseId.reset();
      this.choosingCourse.set(true);
    }
  }

  protected create(courseId: string): void {
    if (!courseId) return;
    this.mutation.run(
      () => this.api.create(courseId),
      ({ id }) => {
        this.choosingCourse.set(false);
        this.conversations.reload();
        void this.router.navigate(['/chat', id]);
      },
    );
  }

  protected confirmDelete(id: string): void {
    this.dialog
      .open<unknown, unknown, boolean>(this.deleteDialog(), {
        ariaLabel: 'Delete conversation?',
      })
      .afterClosed()
      .pipe(this.untilDestroyed)
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.mutation.run(
          () => this.api.delete(id),
          () => {
            this.conversations.update((items) =>
              items?.filter((item) => item.id !== id),
            );
            if (this.conversationId() === id)
              void this.router.navigate(['/chat']);
          },
        );
      });
  }
}
