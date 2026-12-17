---
date: '2025-07-20T09:00:00+05:30'
lastmod: '2026-12-15T13:14:42+05:30'
draft: false
title: 'Writes and Sync: Changes Made Offline, and Changes Made Elsewhere (#OF14)'
description: "What the layer does for writes today, and a design for the case Part 1 set aside: changes made without a connection, sent later, and changes other people make."
tags: ["Android","Kotlin","KMP","Sync","Offline-First-App","Architecture"]
categories: ["Android","KMP"]
ShowToc: true
---

[Part 1]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-1/" >}}) chose **partial offline** mode: the user reads offline, and changes data only online. Every part since has built on that choice, and it is the right default. This part covers the two cases that choice leaves open: a user who must change data without a connection, and changes that other people or devices make while the app is open.

After reading, you can say what the layer already does for writes, what an **outbox** adds for changes made offline, which decisions it forces on you, and how outside changes reach the layer.

> [!WARNING]
> The first half of this part describes what Part 9 does. The second half, the outbox, is a **design proposal**. Version 0.1 of the Kepty spec leaves queued writes out, and I have not built or tested this. Treat it as a plan to check in a real app, not as a pattern that has been proven.

**Use it** when users must be able to create or change data with no connection, or when data changes on the server while the app is open. **Skip it** if partial offline is enough. Most apps stay there.

## Before You Begin

- Part 9: how a write is done, and how a key is made stale.
- Part 1's three modes: fully offline, partial offline, hybrid.

## What the layer already does for a write

Part 9's write is **online-only**, and it is careful about it. From the spec's rules for writes:

| Rule | What it means |
|---|---|
| **Remote first** (P-34) | The server is asked first. Local storage changes only after the server accepts |
| **Declared staleness** (P-35) | A write names every key it makes stale, and marks them dirty in the step that stores its result |
| **Complete or partial** (P-36) | If the answer holds the whole item, the item is fresh. If not, the merged row is stored and marked dirty |
| **Finish locally** (P-37) | Once the server accepted, the local step finishes even if the caller is cancelled |
| **Never lie about success** (P-38) | A local failure after an accepted write is reported, and the keys marked dirty. The user is not told that an accepted change failed |
| **Safe retries** (P-39) | A create carries an idempotency key, and an update the revision it is based on |

The last row is the bridge to everything below. The [REST API Spec](https://qref.eknath.dev/specs/rest-api/) covers idempotency keys and revisions in its rules R-25 to R-28: an idempotency key lets a server recognise a repeated create and make one record, and a revision lets it refuse an update made on an outdated copy.

## When online-only is not enough

Some apps cannot say "try again when you are online". A field worker records a visit in a basement. A salesperson edits a note on a flight. Part 1 called this fully offline mode, and said the cost is sync complexity.

The Android [offline-first page](https://developer.android.com/topic/architecture/data-layer/offline-first) names three ways to handle writes: online-only writes, queued writes and lazy writes. Read it for its own definitions. This part describes **one** design for the queued kind, which I will call an **outbox**.

## The outbox idea

The user's change is stored locally at once, and a record of the change goes into an **outbox**: a table of changes waiting to be sent. A worker sends them to the server when it can, in order. The screen shows the change immediately, because the local row has it.

Each outbox item is a small record:

```kotlin {title="OutboxItem.kt"}
enum class OutboxState { Waiting, Sending, Done, Conflict, Failed }

data class OutboxItem(
    val id: Long,
    val key: String,                // the resource this change is about
    val kind: String,               // "create", "update" or "delete"
    val payload: String,            // what to send
    val idempotencyKey: String,     // makes a repeated create safe
    val baseRevision: String?,      // the server revision this change was made on
    val state: OutboxState,
    val attempts: Int,
)
```

- **`key`** says which resource the change is about, so the layer can order changes per resource.
- **`idempotencyKey`** is created when the user makes the change, and kept for every retry. A create that was sent, but whose answer was lost, can be sent again without making two records.
- **`baseRevision`** is the server revision the change was made on. It is how the server detects that someone else changed the same thing meanwhile.
- **`state`** moves from `Waiting` to `Sending` to `Done`, or to `Conflict` or `Failed`.

## The rules the outbox needs

These are my proposals, in the style of the spec. Each is a decision you can change.

| Decision | Proposal | Why |
|---|---|---|
| **Order** | Changes to one key are sent in the order they were made. Changes to different keys may go in parallel | Two edits to one note must not swap |
| **Where the change shows** | The local row is updated at once, and marked **pending** | The screen is right straight away, and can show that it has not synced |
| **Retries** | Retry on offline, timeout and server errors, with back-off. Never retry a refusal | A refusal will be refused again |
| **Duplicates** | Every create carries its idempotency key on every try | A lost answer must not make two records |
| **Giving up** | After a limit, mark `Failed` and tell the user, who can retry or discard | A change must never vanish silently |
| **Clearing** | A sent item is `Done` and removed. The row is marked fresh only if the answer is complete | Same rule as P-36 |

## Conflicts

A conflict happens when the server's copy changed after the user's change was based on it. Someone else edited it, or another of the user's devices did. The server tells you, by refusing an update made on a stale revision. What the app does next is a product decision, per resource:

| Policy | What happens | Fits |
|---|---|---|
| **Last write wins** | The change is sent again, ignoring the conflict | Data where overwriting is harmless, such as a personal setting. The Android page names it as one resolution approach |
| **Reject and show** | The change is marked `Conflict`. The user sees both versions and chooses | Data people care about, such as the text of a note |
| **Merge by field** | Only the fields the user changed are sent | Records with many independent fields |

A conflict is the case Part 7's `Refused` cause carries: the server said no, with detail. The difference is that here the outcome decides what the outbox does next, so keep a separate state for it.

## Changes made elsewhere

The second case is not about the user's own writes. A colleague edits a note. A server job changes a status. The app is open, and its copy is old. The Android page describes push-based synchronization as relying on server notifications that data is stale, after which the app updates only the data marked stale. The layer already has the piece for it:

- A push message, a socket event or a background check **marks the keys dirty** (P-9). It must take the key's lock while doing so, so it cannot race a read.
- The next read of a dirty key goes to the server. A screen that is following the data through an observed read sees the refresh happen.

A coarse alternative, for servers that cannot say which keys changed, is one cheap "has anything changed since my last visit" call, and marking broad keys dirty when it says yes.

## Where it gets complicated

- **The outbox and the stale-key rule.** A pending change and a dirty key can both apply to one row. Decide which wins when a refresh arrives while a change is waiting: I would keep the pending change and re-apply it on top of the fresh row, so the user does not see their own edit disappear.
- **Deleting something that is waiting to be created.** The two items should cancel out and send nothing.
- **A different account signs in** (Part 13). The outbox belongs to the session. Decide whether unsent changes are discarded on sign-out, or kept for that account, and tell the user.
- **Large payloads and files.** They need their own handling, and I have not designed one.

## What this part leaves out

- The worker that drains the outbox. It runs on a platform scheduler, which differs by platform, and which I did not check.
- Merge logic. It depends on your data.
- Real-time collaboration, which needs different tools.

## What I checked, and what I did not

- **Checked against sources:** the Kepty spec's write rules (P-34 to P-40) and P-9; the Android offline-first page for the names of the write and sync approaches, and for last write wins as a conflict resolution example.
- **Compiled:** the `OutboxItem` type, with Kotlin 2.4.10 on a desktop JVM.
- **Designed, not built and not tested:** the outbox, its rules and the conflict table. They are not in the Kepty spec, and the REST spec's revision rules were not re-read for this part.

## What's Next?

The last part brings the series back to where Kepty started: the decision tables are the tests. It shows how to test the layer from Parts 9 to 14.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**  

🔖 [Previous Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-13/)

🔖 [Next Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-15/)
