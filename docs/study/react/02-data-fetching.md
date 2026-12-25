# React app: data fetching

Everything that talks to `tutor-api` lives in [`tutor-react/src/api/`](../../../tutor-react/src/api/). Components never call `fetch`; they call a domain client such as [`courseApi`](../../../tutor-react/src/api/course-api.ts) through TanStack Query.

## What is in place

| Part | File | Angular counterpart |
|---|---|---|
| Models | [`models/`](../../../tutor-react/src/api/models/) | `libs/api/src/lib/*.ts` (copied; only imports changed to `import type`) |
| Errors | [`errors.ts`](../../../tutor-react/src/api/errors.ts) | `api-error.ts` |
| HTTP | [`http.ts`](../../../tutor-react/src/api/http.ts) | `HttpClient` with `authInterceptor` and `apiErrorInterceptor` |
| Server-sent events | [`sse.ts`](../../../tutor-react/src/api/sse.ts) | `sse-client.ts` |
| Domain clients | `*-api.ts` | `*Api` injectable services |
| Cache defaults | [`query-client.ts`](../../../tutor-react/src/api/query-client.ts) | none (each component held its own state) |
| Cache keys | [`query-keys.ts`](../../../tutor-react/src/api/query-keys.ts) | none |

## Decisions and trade-offs

- **Plain functions instead of classes.** `courseApi.get(id)` returns a `Promise`. There is no injector, so a test swaps the network with MSW instead of providing a mock service. The cost is that configuration (the token provider) is module state set once by `configureHttp`.
- **`fetch` instead of axios.** The browser API covers JSON, abort and streaming. A thin wrapper adds what Angular's interceptors did: the Bearer token for `/api/*`, `ApiError` mapping and one sign-in on 401.
- **Promises and async generators instead of Observables.** Queries need one value, so a `Promise` is enough. Streams (grading updates, chat tokens) are `AsyncGenerator`s consumed with `for await`. Cancelling is an `AbortSignal`, which is what `unsubscribe()` did in Angular.
- **TanStack Query for server state.** It caches by key, removes duplicate requests, retries, refetches and exposes `isPending`, `error` and `data`. Client errors (4xx) are never retried, because retrying a `404` or `403` cannot succeed.
- **Hierarchical keys.** `['courses', 'c1', 'lessons', …]` starts with `['courses', 'c1']`, so invalidating a course after a change also refreshes its lessons and progress.
- **Absolute URLs.** `apiUrl` resolves paths against `window.location.origin`. Browsers accept relative URLs, but Node's `fetch` (used by Vitest) does not.

## Concepts to explain

- **Server state vs client state.** Server state is a cached copy of data someone else owns: it can be stale and needs refetching. Client state (an open dialog, a draft) belongs to the page. Mixing them in one store is the main reason React apps used to grow large Redux stores.
- **Stale-while-revalidate.** A query shows cached data at once and refetches in the background when it is stale. Angular's `httpResource` and signals give the newest value but no shared cache.
- **Async generators.** `async function*` yields values over time. `for await (const e of stream)` reads them, and leaving the loop or aborting the signal stops the stream. It is the language-level equivalent of a cold Observable with one subscriber.
- **AbortController.** One controller can cancel a fetch, a stream or a timeout (`AbortSignal.timeout`, combined with `AbortSignal.any`). The draft save uses a 10-second timeout like Angular's `timeout: 10_000`.

## Questions

**Why does a 401 start sign-in only once?**
Several queries can fail together when a token expires. [`notifyUnauthorized`](../../../tutor-react/src/api/http.ts) calls the handler the first time only, like `AuthService.login`'s `signInStarted` flag. [`http.test.ts`](../../../tutor-react/src/api/http.test.ts) checks two failing calls produce one sign-in.

**How do you stop a chat stream when the user leaves the page?**
The component creates an `AbortController`, passes its `signal` to [`chatApi.send`](../../../tutor-react/src/api/chat-api.ts) and aborts it in the effect cleanup. `streamSse` treats an aborted stream as finished, so no error is shown ([`sse.test.ts`](../../../tutor-react/src/api/sse.test.ts), "stops without an error when the caller aborts").

**Why not put fetched data in React context?**
Context re-renders every consumer on any change and has no caching, deduplication or refetching. Context is used for things that rarely change, such as the signed-in user and the theme.
