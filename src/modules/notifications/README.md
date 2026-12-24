# Notifications

The Messages page, its unread count, and the Background jobs page. The words of every message are in `src/platform/messages/kinds.ts`.
To send one, call `queueMessage(tx, ...)` from `src/platform/messages/queue.ts` in the transaction that makes the change.

Reminders and Board communications are not built yet.

**Playbook steps:** P09, P16, P33

Other code imports this module only through `index.ts`.
