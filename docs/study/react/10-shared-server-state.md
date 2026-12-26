# React app: notifications and shared server state

[`tutor-react/src/features/notifications/`](../../../tutor-react/src/features/notifications/) holds the bell in the top bar and the `/notifications` page, which shows the inbox and the preferences side by side. The bell and the page show the same data, so this feature is about keeping two components in step without passing data between them.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| Bell, unread count and five newest | [`NotificationBell.tsx`](../../../tutor-react/src/features/notifications/NotificationBell.tsx) | `notification-bell.ts` |
| Inbox with Mark all read and pages | [`NotificationInbox.tsx`](../../../tutor-react/src/features/notifications/NotificationInbox.tsx) | `notification-inbox.ts` |
| Preferences form | [`NotificationPreferences.tsx`](../../../tutor-react/src/features/notifications/NotificationPreferences.tsx) | `notification-preferences.ts` |
| Page layout | [`NotificationsPage.tsx`](../../../tutor-react/src/features/notifications/NotificationsPage.tsx) | `notifications-page.ts` |
| Open, mark read and mark all read | [`use-open-notification.ts`](../../../tutor-react/src/features/notifications/use-open-notification.ts) | `NotificationActions` service |
| Labels, icons and types per role | [`notification-types.ts`](../../../tutor-react/src/features/notifications/notification-types.ts) | `notification-types.ts`, `typesByRole` |

## Decisions and trade-offs

- **The query cache is the shared state.** The bell and the inbox both read `queryKeys.unreadCount` and keys that start with `['notifications']`. After a read action, one `invalidateQueries({ queryKey: ['notifications'] })` refetches every mounted query under that prefix. The bell's count and the inbox's dots update together. Angular needs a `NotificationActions` service with a `changed` Subject that both components subscribe to.
- **Refresh on a timer and on navigation.** The unread count uses `refetchInterval: 60_000`. TanStack Query pauses that interval while the tab is hidden, which replaces Angular's `visibilitychange` stream. An effect on the pathname refetches the count after each navigation, as Angular does on `NavigationEnd`.
- **The bell loads its list only while open.** The five-newest query has `enabled: anchor !== null`, so closed bells cost one small count request per minute and nothing else.
- **The preferences form starts from loaded data.** `PreferencesForm` only mounts once the preferences have loaded, and takes them as its initial state. There is no effect that copies server data into the form, and no reset to forget. Saving writes the response into the cache with `setQueryData`, so a later visit starts from the saved values.
- **Muted types the role cannot see are kept.** Each role sees only its own types (`TYPES_BY_ROLE`), but the saved list keeps every muted type, so a teacher saving does not unmute a type another role chose.
- **The layout breaks at 960 px, not at an MUI breakpoint.** The design asks for side-by-side panels from 960 px, which is not one of MUI's default breakpoints, so the page uses a media query in `sx`.

## Concepts to explain

- **Server state vs client state.** The notifications live on the server. Copying them into a context or a store would make a second source of truth to keep in sync. The cache, keyed by query, is the single copy, and components subscribe to the slice they need.
- **Invalidation by prefix.** Query keys are arrays, and invalidation matches by prefix. That is why every notification key starts with `'notifications'`, and why the unread count's key is `['notifications', 'unread-count']`.
- **`setQueryData` vs invalidate.** After saving preferences, the response is the new truth, so writing it into the cache saves a request. After marking read, the server changes counts and pages the client cannot work out, so those are refetched.
- **Menus and focus.** MUI's `Menu` moves focus into the list, supports the arrow keys and gives focus back to the bell on close. The menu's list is labelled "Notifications", the same as Angular's `mat-menu`.

## Questions

**How does reading a notification on the page update the bell?**
Both read the same cache. Opening a notification calls `markRead`, then invalidates `['notifications']`, which refetches the bell's count. A test renders both and checks the bell's label after Mark all read ([`NotificationsPage.test.tsx`](../../../tutor-react/src/features/notifications/NotificationsPage.test.tsx)).

**Why not put the unread count in context?**
Context would need its own fetching, refreshing and error handling, and every consumer would re-render on each change. The query already does this, and only components that read the count re-render.

**What happens when opening a notification fails?**
The bell shows the error in a snackbar with Dismiss, because its menu has already closed. The inbox shows it above the list ([`NotificationBell.test.tsx`](../../../tutor-react/src/features/notifications/NotificationBell.test.tsx)).
