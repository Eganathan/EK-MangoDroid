---
date: '2025-07-06T09:00:00+05:30'
lastmod: '2026-12-15T13:13:46+05:30'
draft: false
title: 'Lists and Paging: Read in Order, Never Scramble (#OF12)'
description: "A page is only part of the truth. This part shows how a paged list is kept correct: read in order, track where the list ends, and let a refresh replace what is stored."
tags: ["Android","Kotlin","KMP","Paging","Offline-First-App","Architecture"]
categories: ["Android","KMP"]
ShowToc: true
---

Parts 9 to 11 handled one item at a time. Most apps also show lists that are too long to fetch at once, and a list is where the layer gets complicated: a page is only part of the truth, and the order of the parts matters. This part is the first of the complicated cases that the layer was built for.

After reading, you can describe how a paged list is stored and kept correct, you have a function that decides where each page comes from, and you know the rules that stop a list from being scrambled.

**Use it** when a screen scrolls through server data a page at a time. **Skip it** for a list short enough to fetch whole: treat it as one item, like Part 9.

## Before You Begin

- Part 9: the tracker, the caller and the keys.
- You know cursor-based paging: each page comes with a marker for where the next one starts.

## The words

| Word | Meaning |
|---|---|
| **Cursor** | The marker for where a page starts. A list that pages by number uses the number |
| **Direction** | *Refresh* starts the list over. *Append* fetches the page after the last one |
| **Frontier** | The cursor at the end of what is stored: where the next page would start. No frontier cursor means the list has ended |
| **List tracker** | One record per list, with the page size, the frontier, the launch and a dirty flag |

The Kepty spec also has *prepend* (the page before the first) for lists that grow upward. This part leaves it out.

## The one rule: read in order

A list is read **in order**: the first page, then the page after the last cursor you were given. A request for any other cursor is refused or treated as a restart (P-51 in the Kepty spec). That one rule removes a whole class of corrupted state. If you fetch page 5 before page 4 is stored, the stored positions are scrambled, and nothing later can fix it.

{{< tool name="sequence" title="Scrolling a stored list to its next page" >}}
Screen -> Pager: reached the end of the stored list
Pager -> Layer: append, with the cursor the last page returned
Layer -> Tracker: is this cursor the frontier?
Tracker --> Layer: yes
Layer -> Remote: fetch the page after the cursor
Remote --> Layer: the page and its next cursor
Layer -> Storage: add the page
Layer -> Tracker: move the frontier forward
Layer --> Pager: the new cursor
Pager --> Screen: the stored list has more rows
{{< /tool >}}

The screen draws a list from storage. A page that arrives is added to storage, and the screen follows the stored list. The pager never draws what it fetched directly.

## The list tracker

A list's tracker is the item tracker of Part 9 plus two things only a list needs:

```kotlin {title="ListTracker.kt"}
data class ListTracker(
    val launch: String,          // the launch that fetched it
    val dirty: Boolean,          // something made the list stale
    val pageSize: Int,           // a different page size is a different list
    val nextCursor: String?,     // the frontier: where the next page starts. null: the list ends
)
```

The `pageSize` is there because **a different page size is a different list**. Page 2 of "30 per page" is not page 2 of "10 per page". A changed filter or sort is a different list too, and it belongs in the key (Part 9, Step 2), so a list fetched with other parameters can never be served as the current one.

## Where each page comes from

This is the whole decision, as one function:

```kotlin {title="PlanPage.kt"}
enum class Direction { Refresh, Append }

enum class PageSource { Remote, Storage }

/** Where a page comes from, and whether fetching it moves the frontier. */
data class PagePlan(val source: PageSource, val movesFrontier: Boolean)

fun planPage(
    direction: Direction,
    cursor: String?,             // the cursor asked for (Append)
    tracker: ListTracker?,
    launch: String,
    pageSize: Int,
    force: Boolean,
    hasStoredRows: Boolean,
): PagePlan = when (direction) {
    Direction.Refresh -> {
        val fetchedHere = tracker != null && tracker.launch == launch && tracker.pageSize == pageSize
        val needsRemote = force || !fetchedHere || tracker.dirty || !hasStoredRows
        PagePlan(if (needsRemote) PageSource.Remote else PageSource.Storage, movesFrontier = needsRemote)
    }
    Direction.Append -> when {
        tracker == null || tracker.launch != launch -> PagePlan(PageSource.Remote, movesFrontier = false)
        cursor != null && cursor == tracker.nextCursor -> PagePlan(PageSource.Remote, movesFrontier = true)
        force -> PagePlan(PageSource.Remote, movesFrontier = false)
        else -> PagePlan(PageSource.Storage, movesFrontier = false)
    }
}
```

It returns where the page comes from, and whether fetching it moves the frontier. As a table:

| Direction | Situation | Source | Moves the frontier |
|---|---|---|---|
| Refresh | No tracker, or a tracker from an earlier launch, or another page size | Remote | Yes (reset) |
| Refresh | The list is dirty, or the read is forced, or nothing is stored | Remote | Yes (reset) |
| Refresh | Fetched in this launch, same page size, clean, rows stored | Storage | No |
| Append | The cursor is the stored frontier | Remote | Yes |
| Append | Any other stored cursor | Storage | No |
| Append | Any other cursor, but the read is forced | Remote | No: rows are stored, the frontier stays |
| Append | No tracker, or one from an earlier launch | Remote | No |
| Append | The list has ended (no frontier cursor) | Storage | No |

Read the "Moves the frontier" column as a safety rule. A forced fetch of an old cursor is allowed to store its rows. It is never allowed to move the end of the list backwards.

## What the rules add

- **A refresh replaces the stored list, and a later page is added to it** (P-52). The storage step tells the two apart. A refresh must delete the old rows and insert the new page in one transaction, or the list shows a mix of old and new.
- **A dirty list blocks only a refresh** (P-58). If a write made the list stale, a refresh goes to the server. Older pages keep being served from storage: fetching them out of order would scramble the positions.
- **A refresh answered from storage still tells the pager where the list ends** (P-54). After a rotation or a restart, a pager built from scratch asks for a refresh. It gets stored rows. It must also get the frontier, or it will think the list has no end, or no more pages.
- **A page stored without a current tracker is not tracked** (P-53). It must not make older data look fresh.
- **A user-asked refresh must be forced** (P-28). Otherwise a fresh list answers from storage, and pull to refresh does nothing.
- **A failure on a page reaches the pager with its cause** (P-61), so a list can say "offline" and "not allowed" differently, and keep what it already shows.

## Lists the server owns

Some lists have no table behind them. Search results are the common case: the server computes them, and storing them would be wrong. The spec's rules for these (P-55 and P-60) are short:

- Read them straight through, one page at a time, and **do not claim they are cached**.
- Ask for the next page from the **server's own next start**, not from "my last start plus the size I asked for", because servers trim requests to their own maximum.
- A row the server moved between two reads is **shown once**, by its id.
- A refresh starts again from the first page.

## The pager

A paging library on the screen needs an adapter to all of this. The adapter's rules (P-59) are as strict as the layer's: it asks only for the first page and for the cursor the previous page returned. It never asks for an earlier page. A list with no next cursor is at its end. The Room release page lists a Paging 3 artifact, `room-paging`, and the Android pages show a DAO returning a `PagingSource`. Check that the Paging version you use supports every target your app builds for before you rely on it in shared code. I did not check that.

## Where it gets complicated

- **A filter changes while the user scrolls.** The key changes, so it is a different list with its own tracker. The old list stays stored and fresh.
- **A save happens in the middle of a list.** The write declares the list as stale (Part 9, Step 4). The list is dirty, and only a refresh is blocked.
- **The user pulls to refresh at the bottom.** A forced refresh goes to the first page and replaces the list. The screen must handle its scroll position resetting.
- **The server changes between two pages.** A row can move or disappear. For a stored list, a refresh replaces everything. For a server-only list, show a moved row once.

## What this part leaves out

- The Paging library wiring and `RemoteMediator`-style details.
- Prepend, and lists that load in both directions.
- Offset paging. The spec recommends cursor paging, and offset paging only for small, stable lists.

## What I checked, and what I did not

- **Checked against the Kepty spec:** section 3.5 (lists and pagination) and rules P-28, P-30, P-51 to P-61. Against the Room release page: that a `room-paging` artifact exists.
- **Compiled:** `ListTracker` and `planPage`, with Kotlin 2.4.10 on a desktop JVM. I did not run them. The table above is my reading of the function, so a test is how you would confirm it, and Part 15 shows how.
- **Not built:** the pager adapter and the storage steps, in any form.

## What's Next?

The next part is the other complicated case: more than one account. What happens to stored data, and to calls in flight, when the user signs out and someone else signs in.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**  

🔖 [Previous Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-11/)

🔖 [Next Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-13/)
