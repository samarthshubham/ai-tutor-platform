# React app: tutor chat and streamed replies

[`tutor-react/src/features/chat/`](../../../tutor-react/src/features/chat/) holds the chat page and the thread that streams the tutor's reply token by token.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| Page, conversation list, new conversation, delete | [`ChatPage.tsx`](../../../tutor-react/src/features/chat/ChatPage.tsx) | `chat-page.ts` |
| Thread, composer, Stop, Retry | [`ChatThread.tsx`](../../../tutor-react/src/features/chat/ChatThread.tsx) | `chat-thread.ts` |
| Turn shape and error text | [`chat-turns.ts`](../../../tutor-react/src/features/chat/chat-turns.ts) | `Turn` and `replyError` in `chat-thread.ts` |
| Streaming client | [`chat-api.ts`](../../../tutor-react/src/api/chat-api.ts), [`sse.ts`](../../../tutor-react/src/api/sse.ts) | `ChatApi.send`, `SseClient` |

## Decisions and trade-offs

- **The stream starts in the event handler, not in an effect.** Sending is something the user does, so `send()` adds the turn and starts `stream()` straight away. An effect would have to work out from state that a new turn needs a request. The only effect is the cleanup that aborts a reply still streaming when the thread unmounts.
- **One `AbortController` per reply, kept in a ref.** Stop calls `abort()` and marks the turn "Stopped". The loop checks `signal.aborted` before it reports an error, so a stopped or closed reply never shows "The reply ended unexpectedly". Angular unsubscribes from an Observable to get the same result.
- **Tokens are added with a functional update.** Each token calls `setTurns(current => …)`, so it builds on the newest list even when several tokens arrive in one tick. React 18+ batches those updates into one render. The reply text is also kept in a local variable for the screen-reader announcement at the end.
- **History is server state, turns are local state.** Messages saved before the page opened come from TanStack Query with `staleTime: Infinity`. Turns typed in this visit live in `useState`. Refreshing the conversation list after a reply uses `exact: true`. A prefix refresh would also refetch the open thread's history, which then holds the new exchange, and the reply would show twice.
- **The thread is keyed by conversation id.** `<ChatThread key={id} />` gives each conversation a fresh thread, so turns, the draft and any open stream belong to one conversation only.
- **The conversation is a URL segment.** `/chat/:conversationId?` is one route with an optional parameter. A shared link or a reload opens the same conversation, and `NavLink` marks the open one with `aria-current="page"`.
- **Follow the newest message unless the reader scrolled up.** A layout effect scrolls the transcript to the end after each render, but only while the reader was already near the end. This replaces Angular's `afterRenderEffect`.

## Concepts to explain

- **Async iterators as streams.** `chatApi.send` is an async generator over server-sent events. `for await` reads one event at a time, and leaving the loop or aborting the signal closes the request.
- **Enter to send, Shift+Enter for a new line.** `onKeyDown` ignores Enter while an IME is composing (`isComposing`), so typing in languages that use one still works.
- **`aria-disabled` instead of `disabled`.** The Send button stays focusable while it cannot send, so keyboard users keep their place, and the same button becomes Stop while a reply streams.
- **Live regions.** The finished reply is copied into a visually hidden `aria-live="polite"` paragraph, so a screen reader reads it once instead of once per token.

## Questions

**Why not `useTransition` for tokens?**
Each token is a small update that must appear at once, and React already batches updates that arrive together. A transition would let React hold tokens back, which is the opposite of what a stream should do.

**How is a 429 shown?**
The fetch fails with an `ApiError` carrying `retryAfterSeconds` from the `Retry-After` header. `replyError` turns it into "You're sending messages too quickly. Try again in N seconds." and the turn offers Retry ([`ChatPage.test.tsx`](../../../tutor-react/src/features/chat/ChatPage.test.tsx)).

**How do you test streaming?**
MSW answers the POST with a `ReadableStream` of `event: token` and `event: done` chunks. Another test leaves the stream open, clicks Stop and expects "Stopped" ([`ChatPage.test.tsx`](../../../tutor-react/src/features/chat/ChatPage.test.tsx)).
