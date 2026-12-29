# Notifications

The Messages page, its unread count, and the Background jobs page. The words of every message are in `src/platform/messages/kinds.ts`.
To send one, call `queueMessage(tx, ...)` from `src/platform/messages/queue.ts` in the transaction that makes the change.

`reminders.ts` queues renewal reminders on the approved days, and answers whether one is still needed just before it is sent. `notices.ts`
holds notices to many members and `resources.ts` what members can read. Somebody else approves both. See
[decision 36](../../../docs/decisions/0036-board-totals-notices-and-resources.md).

`contact.ts` and `enquiries.ts` hold what visitors write on the Contact page, and `support.ts` questions to support. See
[decision 55](../../../docs/decisions/0055-enquiries-in-the-dashboard.md).

**Playbook steps:** P09, P16, P33

Other code imports this module only through `index.ts`.
