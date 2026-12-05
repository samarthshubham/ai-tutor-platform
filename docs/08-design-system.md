# Design system and screens

One Angular 21 app, `tutor-app`, serves all five roles. The navigation and the home page depend on the signed-in user's role.

## 1. Rules

- Standalone components, signals for state, `inject()` for dependencies, the built-in control flow (`@if`, `@for`). No NgModules.
- Angular Material 3 with one theme. Generate the palettes from indigo `#4F46E5` and teal `#0F766E`. The global theme supplies the design board’s surface and accent colours for light and dark through `color-scheme`. Component styles use Material system tokens for colour.
- Inter 400, 500, 600 and 700 is loaded once in `index.html`. Use the Material type roles for display (28 px, 700), title (18 px, 600), body (14 px, 400) and label (12 px, 600).
- The global theme defines radius tokens for chips (8 px), controls (12 px), cards (16 px) and dialogs (20 px), plus a 4 px spacing grid (4, 8, 12, 16, 20, 24 and 32 px). Standard buttons and single-line fields are 44 px high. Cards use a 1 px outline.
- Every feature is a lazy-loaded route under `apps/tutor-app/src/app/features/<feature>/`.
- HTTP goes through typed clients in `libs/api` (`CourseApi`, `LessonApi`, ...). Components never call `HttpClient` directly. Models in `libs/api` mirror the API design exactly, including fields that can be `null`.
- Every page that loads data shows three states with the shared components in `libs/ui`: `<tp-loading>`, `<tp-empty-state>` and `<tp-error-banner>` (which shows the API error `message` and a retry button).
- Forms are typed reactive forms. Submit buttons are disabled while a request runs.
- Accessibility: every control has a label, focus is visible, and pages work with the keyboard alone.
- Selectors use the `tp-` prefix. Tests find elements by role or label, or by `data-testid` when neither exists.

## 2. Shell

The shell places the brand and Material Symbols in the side menu. The current item has a primary-container pill and `aria-current="page"`. The top bar shows the breadcrumb, notification bell with unread count, and the account button with the user's initials, display name and role. The account menu shows the name and role, Notification settings (`/notifications`) and Sign out. The bell menu shows the five newest notifications with unread indicators and a See all link. Escape and outside clicks dismiss either menu and return focus to its button.

Below 768 px the side menu opens over a scrim from the navigation button and closes on navigation, Escape or backdrop click. The navigation button receives focus when the menu closes.

When changing a navigation icon in `navigation.ts`, update the Material Symbols `icon_names` list in `tutor-web/apps/tutor-app/src/index.html` so the font includes it.

The signed-in landing redirect uses the first item for the role:

| Role | Items |
|---|---|
| ADMIN | Users, Lesson review, Courses, AI usage |
| TEACHER | Courses, Question bank, Class progress |
| TUTOR | My students, Question bank |
| STUDENT | My courses, Practice, Progress, Tutor chat |
| PARENT | My children |

## 3. Routes

| Route | Roles | Screen | Story |
|---|---|---|---|
| `/` | all | Redirects to the role's first navigation item | E1-S4 |
| `/home` | all | Fallback landing page with API status | E1-S4 |
| `/forbidden` | all | "You don't have access" page | E1-S4 |
| `/admin/users` | A | Users table with role filter; guardian and tutor link dialogs | E1-S4 |
| `/courses` | A, T, S | Course cards | E2-S3 |
| `/courses/:courseId` | A, T, S | Tabs: Lessons, Topics, Students (staff only) | E2-S3 |
| `/courses/:courseId/lessons/new`, `/lessons/:lessonId/edit` | T | Lesson editor: title, topic, markdown with preview, submit for review | E2-S3 |
| `/lessons/:lessonId` | all | Lesson reader (rendered markdown); staff see status, index status and actions | E2-S3, E3-S3 |
| `/admin/review` | A | Lessons in review; publish or request changes | E2-S3 |
| `/questions` | T, U | Question bank with filters; teacher review actions | E4-S4 |
| `/questions/generate` | T | Generation form, job progress, results to review | E4-S4 |
| `/practice` | S | Sessions list, "Start practice" dialog | E5-S4 |
| `/practice/:sessionId` | S | Writing board | E5-S4 |
| `/practice/:sessionId/results` | S, U, T, P | Scores, feedback per question, rubric table; override for staff | E5-S4 |
| `/progress` | S | Own mastery and progress | E6-S4 |
| `/students` | U, P | Assigned students or children as cards | E6-S4 |
| `/students/:studentId` | U, P, T | One student's progress and sessions; tutors can assign practice | E6-S4 |
| `/class-progress` | T, A | Course picker and class progress | E6-S4 |
| `/courses/:courseId/progress` | T, A | Class progress for a selected course | E6-S4 |
| `/chat`, `/chat/:conversationId` | S | Tutor chat | E7-S4 |
| `/notifications` | all | Inbox and preferences side by side at 960 px and wider, stacked below 960 px | E8-S3, E10-S8 |
| `/admin/ai-usage` | A | AI usage table | E9-S2 |

Unknown paths redirect to the signed-in landing route. The notification bell opens the inbox for every role.

## 4. Key screens

**Writing board (`/practice/:sessionId`)**
- Left: question list with a state chip per question (not started, draft, submitted, graded).
- Centre: the question stem; radio buttons for multiple choice, or a large text area with a word count for written answers.
- Drafts save automatically 1.5 seconds after typing stops and on leaving a question; a "Saved 12:41" or "Saving…" indicator sits under the text area. A failed save shows "Not saved. Retry".
- "Submit answer" per question and "Submit all" for the session. After submit the answer is read-only and shows "Grading…" until the SSE event arrives, then the score and feedback.

**Tutor chat**
- Conversation list on the left, messages on the right, input at the bottom.
- The assistant's reply appears token by token; the send button becomes "Stop" while streaming.
- Sources from the `done` event render as lesson links under the reply.

**Question review**
- Card per question: stem, options with the correct one marked, reference answer, rubric table, "AI generated" chip, source lesson link.
- Approve, Edit, Reject (asks for a reason). Keyboard shortcuts `A` and `R` on the focused card.

## 5. Streaming

`EventSource` cannot send an `Authorization` header, so `libs/api` has `SseClient`, built on `fetch` and a `ReadableStream` reader. It parses `event:` and `data:` lines, exposes an `Observable`, and aborts the request on unsubscribe.

## 6. Visual design

The roadmap epic E10 (Modern UI) sets one visual design for every role. Its stories' issues hold the design boards. These rules are binding for every page, dialog or menu added or changed from E10-S1 on; pages not yet restyled by E10 are not findings until their story is merged.

- **Theme only.** Colours, type and shape come from the theme (§1 and E10-S1): Material system tokens, Inter, radius 8 chips, 12 controls, 16 cards, 20 dialogs. No hex values, no new font, no one-off shadows in component styles. Light and dark both work.
- **Shell.** A new top-level page adds a `NavigationItem` with a label and an icon for its roles; it never builds its own top bar or side menu.
- **Page layout.** `tp-page-header` (title, one-line subtitle, the page's main action on the right), then content in a column of at most 1180 px with 24 px gaps. Content sits in outlined cards; lists of records are cards or a table inside a card, wide tables scroll inside it.
- **Reuse before building.** Status uses the shared status chip; loading, empty and error use the `libs/ui` states; every dialog uses the shared dialog style (title, body, actions on the right with a text Cancel and one filled main action); confirmations use the shared confirm dialog, never `window.confirm`. A missing shared piece is added to `libs/ui`, not copied into a feature.
- **Actions.** One filled primary button per page or dialog; destructive actions use the error colour; buttons and fields are 44 px high.
- **Narrow screens.** Pages work at 390 px wide: side-by-side panels stack, toolbars wrap, tables scroll.
- **New designs.** A screen with no board yet gets one before it is built, in the same style; the story's issue carries its image and the story's Context names the board.
