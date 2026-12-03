# Notifications

## What it does

- Creates an inbox alert when a lesson is published or practice work changes.
- Resolves recipients from course enrolment and student relationships.
- Keeps inbox items available when SMTP is down.
- Lets users mute event types or turn off email while keeping their inbox.
- Exposes a current unread count and per-item read state.

## How it works

1. [`SubmitService.complete`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SubmitService.java) emits a session-grade event when the session reaches its graded state. [`NotificationListener.sessionGraded`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationListener.java) listens after commit.
2. [`RecipientResolver.linkedAdults`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/RecipientResolver.java) looks up linked guardians and tutors. The event handler builds messages for those adults and the student, then enqueues delivery. Publication, assignment and question-generation completion use their own recipients.
3. [`NotificationDelivery.send`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationDelivery.java) checks muted event types and inserts deduplicated inbox rows per recipient and event. [`EmailNotifier.send`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailNotifier.java) checks the user and preferences and tries SMTP for eligible rows.
4. [`EmailRetryTask.retry`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailRetryTask.java) looks for recent rows whose email is still pending. [`NotificationController.list`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/web/NotificationController.java) and [`NotificationInbox.markRead`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationInbox.java) use the caller ID to expose and update inbox state.

## Key code to read first

- [`NotificationListener`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationListener.java)
- [`NotificationDelivery`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationDelivery.java)
- [`RecipientResolver`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/RecipientResolver.java)
- [`EmailNotifier`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailNotifier.java)
- [`EmailRetryTask`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailRetryTask.java)
- [`NotificationInbox`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationInbox.java)

## Why this design

Separate inbox and email delivery keep a mail failure off the grade transaction. A uniqueness constraint prevents repeated delivery of the same in-app event to one recipient. In-process application events are simple for one deployable application. A durable delivery service would recover more reliably during process restarts. See [ADR 0001](../adr/0001-modular-monolith.md) and [ADR 0004](../adr/0004-async-ai-work.md).

## What can go wrong and how the code handles it

SMTP failure leaves a pending email, while the existing inbox row can still be read. The scheduled retry checks pending rows within its time bound. Inbox insertion failure or a saturated executor is logged. Since the event queue is in-process, losing the event before insertion can lose the notification. See [`NotificationListener.enqueue`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationListener.java) and [`EmailRetryTask.retry`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailRetryTask.java).

## What I would change at larger scale

I would use an outbox and a durable queue, with a delivery status per channel. I would also add a lease per delivery attempt and provider idempotency keys where available, so another worker can recover work without duplicating email. The inbox can remain its own application read model.

## Interview questions

1. **Why use the committed grade event?** [`NotificationListener.sessionGraded`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationListener.java) runs after the result is durable. A rolled-back grade should produce no notification.
2. **How does the application know which adults to notify?** [`RecipientResolver.linkedAdults`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/RecipientResolver.java) reads existing guardian and tutor relationships.
3. **What prevents duplicate unread items?** [`NotificationDelivery.send`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationDelivery.java) supplies per-recipient and per-event dedupe fields to the database insert.
4. **Which output still works if email is turned off?** [`EmailNotifier.send`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailNotifier.java) uses the email setting for SMTP. [`NotificationDelivery.send`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationDelivery.java) writes in-app rows for unmuted types even when email is off.
5. **Failure. What if Mailpit is offline?** [`EmailNotifier.send`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailNotifier.java) leaves delivery pending. [`EmailRetryTask.retry`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/EmailRetryTask.java) retries eligible rows after SMTP returns.
6. **Failure. What if someone tries to mark another user's notification as read?** [`NotificationInbox.markRead`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationInbox.java) performs the update for the current user and returns `404` for a hidden or absent ID.
7. **Why resolve notification templates outside the grade flow?** [`NotificationListener.enqueue`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationListener.java) does delivery separately, so formatting or SMTP issues do not extend the grading transaction.
8. **What could happen after an application crash between grade commit and inbox insert?** The in-process event can be lost. See [`NotificationListener`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/notify/service/NotificationListener.java) and [ADR 0001](../adr/0001-modular-monolith.md).
