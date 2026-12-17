---
date: '2025-07-27T09:00:00+05:30'
lastmod: '2026-12-15T13:15:29+05:30'
draft: false
title: 'Testing the Layer as Tables (#OF15)'
description: "Every part of this series made its decisions as small tables of conditions and outcomes. This part turns each table into tests, with fakes and faults injected between storage steps."
tags: ["Android","Kotlin","KMP","Testing","Offline-First-App","Architecture"]
categories: ["Android","KMP"]
ShowToc: true
---

The parts before this one made their decisions as small tables: *when this, then that*. The read decision in Part 9, the mapping from data to screen state in Part 10, when an error shows in Part 11, where a page comes from in Part 12. That was on purpose. The Kepty spec's last principle says the contract is tested as tables, and that the bugs hide in the rows nobody tried.

After reading, you can turn any of those tables into a test with one row per case, you know what to fake and how, and you know how to find the bugs that only appear when a storage step fails halfway.

**Use it** when you build a data layer you want to trust, and especially before you change one. **Skip it** for a throwaway prototype.

> [!NOTE]
> This part is about how to test. I have not run the test sketches below, and I say so where it matters. The fake store compiles, and the tests that I mention from earlier were run, before a later change, on an earlier version of the code (Part 9 explains).

## Before You Begin

- Parts 9 to 14, or at least the tables in them.
- A test library for Kotlin. `kotlin.test` and the coroutines test library are the usual multiplatform pair. Check their current documentation for setup, which I did not do here.

## The method

1. Find a decision in the code: an `if` or a `when` that picks an outcome from conditions.
2. Write it as a table: one row per combination that matters.
3. Write one test per row.
4. When a bug is found, add the row that would have caught it.

This works because a decision table is the specification. A reader can check it without running anything, and a test can check it without being clever.

## What to fake

A test needs control of everything the layer depends on. The Kepty spec lists them (P-73, P-74): the clock, the scheduler, connectivity, storage and the remote. In this series the seams are already there:

| Dependency | How it is injected | The fake |
|---|---|---|
| **The clock** | `now: () -> Long` in the caller | A variable you set: `var clock = 0L` and `{ clock }` |
| **The launch mark** | A string in the caller | `"launch-1"`, and `"launch-2"` for "the app restarted" |
| **The remote** | A lambda returning `ApiResponse<T>` | A lambda that returns what the test says, counts its calls, and can wait for a signal |
| **Storage** | `Tracking` and the DAO | An in-memory `Tracking`, and a fake store |
| **The session** | A `Session` object | A real `Session` that the test ends |
| **Connectivity** | If you add a hint (Part 9 does not), pass it in | A variable |

The remote fake deserves care. To test that three readers cause one call, the fake must be able to **hold** its answer until all three have started. A fake that answers instantly cannot show you a shared call.

## The decision tables as tests

Take Part 12's `planPage`. It is a pure function, so the test is the table. Each row of the table in Part 12 becomes a row here. This is a sketch and I have not compiled or run it:

```kotlin {title="PlanPageTest.kt (sketch, not compiled)"}
class PlanPageTest {
    private val clean = ListTracker(launch = "L1", dirty = false, pageSize = 30, nextCursor = "c2")

    private class Row(
        val name: String,
        val direction: Direction,
        val cursor: String? = null,
        val tracker: ListTracker?,
        val force: Boolean = false,
        val hasRows: Boolean = true,
        val expected: PagePlan,
    )

    @Test
    fun everyRowOfTheTable() {
        val rows = listOf(
            Row("refresh, no tracker", Direction.Refresh, tracker = null,
                expected = PagePlan(PageSource.Remote, true)),
            Row("refresh, clean and fetched here", Direction.Refresh, tracker = clean,
                expected = PagePlan(PageSource.Storage, false)),
            Row("refresh, dirty", Direction.Refresh, tracker = clean.copy(dirty = true),
                expected = PagePlan(PageSource.Remote, true)),
            Row("append at the frontier", Direction.Append, cursor = "c2", tracker = clean,
                expected = PagePlan(PageSource.Remote, true)),
            Row("append, another stored cursor", Direction.Append, cursor = "c1", tracker = clean,
                expected = PagePlan(PageSource.Storage, false)),
            Row("append, another cursor, forced", Direction.Append, cursor = "c1", tracker = clean,
                force = true, expected = PagePlan(PageSource.Remote, false)),
        )
        for (row in rows) {
            val plan = planPage(row.direction, row.cursor, row.tracker, "L1", 30, row.force, row.hasRows)
            assertEquals(row.expected, plan, row.name)
        }
    }
}
```

The same shape serves every table in the series:

| Table | Where | One row per |
|---|---|---|
| Read decision, and the failure table | Part 9 | Tracker state; failure and stored copy |
| Data to screen state | Part 10 | Combination of data, check and problem |
| Refresh and retry | Part 10 | Event |
| When an error is shown | Part 11 | Field state |
| Where a page comes from | Part 12 | Direction and tracker state |
| Switching accounts | Part 13 | Step |

## Behaviours that are not tables

Some rules are about **time and concurrency**, and a table cannot say them. Each needs a small scenario:

| Behaviour | The scenario |
|---|---|
| Three readers share one call (P-41) | Start three reads of one key. Hold the remote. Release it. The remote was called once and all three got the answer |
| A failed shared call fails every waiter (P-41) | As above, with the remote failing. All three get the failure, and there is one call |
| One waiter leaving does not cancel the others | Cancel one of three. The other two still get the answer |
| Cancellation is not failure (P-65) | Cancel a read. It ends cancelled, and no failure was produced |
| A write finishes after cancel (P-37) | Cancel a write after the remote accepted. The local row and the marks are still written |
| A late write is refused (P-48) | End the session while a write is in flight. Nothing is stored |
| A response that began before a write (P-42) | Start a read, do a write, release the read. The key is not marked fresh by the old response. The sketch in Part 9 does not meet this rule, so this test would fail there. That is the point of writing it |

## Faults between storage steps

This is the test most people skip, and the one that finds the worst bugs. A write has several storage steps: store the row, mark the item, mark the declared keys dirty. The spec's rule (P-20) is that a failure **between any two** of them must not leave a stale key marked fresh.

The way to test it is to make each step fail, one at a time. This fake store counts its write steps, can fail on a chosen one, and rolls back like a transaction:

```kotlin {title="MemoryTracking.kt"}
/** An in-memory store that rolls back like a transaction, and can fail on a chosen step. */
class MemoryTracking : Tracking {
    val trackers = LinkedHashMap<String, Tracker>()
    var failOnStep = 0                  // 0: never. N: the Nth write step throws
    private var steps = 0

    private fun step() {
        steps++
        if (steps == failOnStep) error("injected fault at step $steps")
    }

    override suspend fun get(key: String) = trackers[key]

    override suspend fun put(tracker: Tracker) {
        step()
        trackers[tracker.key] = tracker
    }

    override suspend fun markDirty(keys: List<String>) {
        step()
        for (key in keys) trackers[key]?.let { trackers[key] = it.copy(dirty = true) }
    }

    override suspend fun <R> atomically(block: suspend () -> R): R {
        val before = LinkedHashMap(trackers)
        try {
            return block()
        } catch (e: Throwable) {
            trackers.clear()
            trackers.putAll(before)
            throw e
        }
    }
}
```

Then the test is a loop over the steps. This is a sketch, not compiled:

```kotlin {title="FaultTest.kt (sketch, not compiled)"}
@Test
fun aFaultAnywhereLeavesNothingStaleMarkedFresh() = runTest {
    for (step in 1..2) {                                  // the number of write steps in a write
        val tracking = MemoryTracking()
        tracking.put(Tracker("notes/list", "L1", dirty = false, fetchedAt = 0))   // a fresh list
        tracking.failOnStep = step + 1                    // +1: the line above was step 1

        val caller = Caller(tracking, "L1", { 0 })
        runCatching { caller.singleWrite(/* an edit that makes notes/list stale */) }

        val list = tracking.trackers["notes/list"]
        // The invariant: a list the write made stale must not look fresh.
        assertTrue(list == null || list.dirty, "step $step left the list marked fresh")
    }
}
```

If a step failing leaves the list fresh, the write changed data and forgot to say so, and the user sees a list that does not match their save. The rollback in `atomically` is what keeps the test green: the marks are written in one transaction, so a failure undoes all of them or none. A real store must offer the same, and a test against Room's in-memory database (the `Database` reference names `Room.inMemoryDatabaseBuilder`) is how you check that yours does.

## What fakes cannot tell you

- **That your real store's transactions work.** The fake rolls back because I wrote it to. Test the real `Tracking` against a real database on the desktop (Room supports a desktop JVM target) or on a device.
- **That your real client classifies errors correctly.** `classify` for Ktor or Retrofit needs a test with real exceptions, including airplane mode (Part 7's warning).
- **That a screen looks right.** State handlers are tested with tables. The drawing of each state is checked by looking.
- **Timing under load.** A fake clock does not make the system slow.

## A short checklist

- [ ] Every decision table in the code has a test with one row per row.
- [ ] The remote fake can hold an answer, count calls, and fail.
- [ ] The clock and the launch mark are injected.
- [ ] There is a test for cancellation that is not a failure.
- [ ] There is a loop that fails each storage step in turn.
- [ ] A bug fix adds the row that would have caught it.

## What I checked, and what I did not

- **Checked against the Kepty spec:** rules P-20, P-37, P-41, P-42, P-48, P-65, P-73 and P-74, and its testing principle.
- **Compiled:** the `MemoryTracking` fake, with Kotlin 2.4.10 on a desktop JVM. I did not run it.
- **Not compiled or run:** the two test sketches and the scenarios. Earlier, for Parts 9 to 11, I ran 45 checks of this kind and they passed. I changed the code afterwards and did not rerun them, as Part 9 says.
- **Not checked:** the setup of the test libraries.

## Where to go from here

That is the series: from the choices in Part 1, through Room and the network, to a layer that stays correct and tests itself. The [Kepty spec](https://qref.eknath.dev/specs/kepty/) holds every rule, and the checklist to test a data layer against.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**  

🔖 [Previous Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-14/)
