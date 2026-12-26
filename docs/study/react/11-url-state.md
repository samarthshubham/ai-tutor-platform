# React app: admin pages and URL state

[`tutor-react/src/features/admin-users/`](../../../tutor-react/src/features/admin-users/) and [`tutor-react/src/features/admin-ai-usage/`](../../../tutor-react/src/features/admin-ai-usage/) hold the two admin pages: users with their links, and model usage. Both are filtered, paged tables, and their filters live in the URL.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| Users table, search and role filter | [`AdminUsersPage.tsx`](../../../tutor-react/src/features/admin-users/AdminUsersPage.tsx) | `admin-users.ts` |
| Links dialog | [`UserLinksDialog.tsx`](../../../tutor-react/src/features/admin-users/UserLinksDialog.tsx) | `user-links-dialog.ts` |
| Link sections and summaries per role | [`link-sections.ts`](../../../tutor-react/src/features/admin-users/link-sections.ts) | `sectionsFor` and `linkSummary` in the Angular files |
| Avatar and role tones | [`UserAvatar.tsx`](../../../tutor-react/src/features/admin-users/UserAvatar.tsx), [`user-roles.ts`](../../../tutor-react/src/features/admin-users/user-roles.ts) | `user-avatar.ts` |
| Usage by feature and recent calls | [`AdminAiUsagePage.tsx`](../../../tutor-react/src/features/admin-ai-usage/AdminAiUsagePage.tsx) | `admin-ai-usage.ts` |

## Decisions and trade-offs

- **The URL is the filter state.** `role`, `q` and `page` on the users page, and `from`, `to`, `feature`, `outcome` and `page` on the usage page, are read from `useSearchParams` on every render. A reload, the back button or a shared link restores the same view, and the query key is built from the same values. Angular keeps these in form controls, so a reload starts over.
- **URL values are checked before use.** `roleParam`, `oneOf` and `dateParam` accept only known roles, features, outcomes and `YYYY-MM-DD` dates. A hand-edited URL falls back to "all" instead of sending a bad request.
- **The search box and the dates have drafts.** Inputs keep what is typed in local state. The search change handler writes a debounced copy (300 ms) to the URL from a timer, so no effect sets state. Writing every keystroke would add a history entry and a request per letter. When the URL changes from outside, for example with Back, the page notices during render that the URL no longer matches the value it last synced and resets the draft. That is React's "adjust state when a prop changes" pattern, with no effect.
- **The date range is applied, not live.** The dates are a small form with Apply, as in Angular, because a half-typed range would request the wrong data. A reversed range shows an alert and changes nothing.
- **Changing a filter resets the page.** `setFilter` deletes `page` along with the change, so a new filter never opens on an empty page 4.
- **Link summaries are one query per page of users,** keyed by the user ids under a `['relationships']` prefix. Adding or removing a link in the dialog invalidates that prefix, which refreshes both the dialog's lists and the summaries in the table behind it.
- **Sections are data.** Each role's link sections (title, add label, candidate role, list, create, remove) are plain objects from `linkSectionsFor`, so the dialog renders any role the same way.

## Concepts to explain

- **URL state vs component state.** Anything a user would want to share or come back to belongs in the URL. Drafts, open dialogs and errors stay in component state.
- **`setSearchParams` with a function.** It receives the current params, so changing one filter keeps the others. Building a new object from scratch would drop them.
- **Controlled inputs.** The selects take their `value` from the URL and write back on change, so the URL and the screen cannot disagree.
- **Tabular figures.** Numeric columns use `font-variant-numeric: tabular-nums` and right alignment, so digits line up from row to row.

## Questions

**Why not keep filters in state and sync them to the URL in an effect?**
That makes two sources of truth and an extra render after each change, and the back button would need its own handling. Reading straight from the URL removes the sync ([`AdminUsersPage.test.tsx`](../../../tutor-react/src/features/admin-users/AdminUsersPage.test.tsx) opens the page from a URL and checks the controls).

**What happens to the table while a new filter loads?**
The new query key has no data yet, so the page shows its loading state, as Angular does. `placeholderData: keepPreviousData` would keep the old rows visible. That fits large tables better but can show rows that do not match the filter.

**How is a link change shown in the table behind the dialog?**
Both read queries under `['relationships']`, and the dialog invalidates that prefix after each change ([`AdminUsersPage.test.tsx`](../../../tutor-react/src/features/admin-users/AdminUsersPage.test.tsx)).
