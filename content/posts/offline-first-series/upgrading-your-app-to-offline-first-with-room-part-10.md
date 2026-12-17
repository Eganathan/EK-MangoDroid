---
date: '2025-06-22T09:00:00+05:30'
lastmod: '2026-12-15T13:11:12+05:30'
draft: false
title: 'ContentState Handlers: Loading, Empty, Error and the Data in Between (#OF10)'
description: "A screen that loads content has four honest states, and two things that must not replace the data. This post builds a small handler that gets them right, including refresh and retry."
categories: ["Android","KMP"]
tags: ["Android", "Kotlin", "KMP", "Jetpack Compose", "State", "Architecture", "Offline-First-App"]
ShowToc: true
---

A screen that shows loaded content breaks in a handful of familiar ways. It flashes "nothing here" for a moment before the list arrives. Pull to refresh replaces the whole list with a spinner. One failed refresh replaces a working list with an error page. After a failed first load it says "empty", which is a lie. And nothing tells the user that what they see is a saved copy.

This post builds a small handler that prevents all five. After reading, you can turn what a data layer knows into one state a screen can draw, and you can say, row by row, what the screen shows in every case.

It is the reading side of a screen. The writing side is [Part 11, form state handlers](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-11/), and the data layer under both is [Part 9, the repository layer](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-9/). This post uses Part 9's `Observed` type: data, whether it has been checked, and the problem if the check failed.

> [!NOTE]
> This is a sketch. The Kotlin logic was compiled and tested outside Android. The Compose function was not compiled. The last section says exactly what I ran.

**Use it** for a screen that shows a list or a detail loaded from somewhere. **Skip it** for a screen whose data is always there, such as a settings page backed by local preferences.

## Before You Begin

- You know Kotlin, `StateFlow` and `Flow`.
- You have read Part 9, or you have something that gives you stored data plus a check, like its `Observed`.
- The Compose part assumes the basics of Compose. It is common Compose, so it works in shared code, and it is not compiled.

## The states

A screen has four honest states, and two of them can carry a note about the data they hold.

| State | What the screen shows | When |
|---|---|---|
| **Loading** | A progress indicator | There is nothing to show yet, and we have not finished asking |
| **Empty** | "Nothing here yet" and what to do | We asked, and there is nothing |
| **Error** | What went wrong, and a Retry button | There is nothing to show, and we could not get it |
| **Content** | The data | There is something to show |

`Content` carries two extra facts, because the data can be on screen *and* something is going on:

- **refreshing**: new data is being fetched, and the old data stays.
- **notice**: the data shown is a saved copy, because the last check failed. It carries the cause.

```kotlin {title="ContentState.kt"}
sealed interface ContentState<out T> {
    data object Loading : ContentState<Nothing>                       // nothing to show yet
    data object Empty : ContentState<Nothing>                         // asked, and nothing is there
    data class Error(val cause: Cause) : ContentState<Nothing>        // nothing to show, could not get it
    data class Content<out T>(
        val data: T,
        val refreshing: Boolean = false,                              // old data stays while fetching
        val notice: Cause? = null,                                    // shown, but the last check failed
    ) : ContentState<T>
}
```

`Empty` is the one to be careful with. **Empty is an answer only after a check has finished.** Before that, an empty list means "nothing yet", and showing "nothing here" is the flash from the first paragraph.

## Mapping what the data layer knows to a state

`Observed` has three facts: the data, `checked`, and `problem`. Six combinations cover everything, and this table is the whole rule:

| The data | The check | The state |
|---|---|---|
| nothing | not finished | Loading |
| nothing | failed | Error, with the cause |
| nothing | passed | Empty |
| something | not finished | Content, refreshing |
| something | passed | Content |
| something | failed, or fell back to a saved copy | Content, with a notice |

Notice what is *not* in the table: a state where something to show is replaced by Loading or Error. Data that can be shown stays shown. The code is the table:

```kotlin {title="ContentState.kt"}
fun <T> Observed<T>.toContent(isEmpty: (T) -> Boolean): ContentState<T> = when {
    isEmpty(data) && !checked -> ContentState.Loading
    isEmpty(data) && problem != null -> ContentState.Error(problem)
    isEmpty(data) -> ContentState.Empty
    else -> ContentState.Content(data, refreshing = !checked, notice = problem)
}
```

`toContent` takes an `Observed` and an `isEmpty`, because only you know what "nothing" means for your data: an empty list, a null, a blank object.

## Refresh and retry

The mapping covers the first load and the checks the data layer runs itself. A user can also ask: pull to refresh, or press Retry. That is a **forced read** of the same data, and it should behave like this:

| What happens | Before | After |
|---|---|---|
| The user pulls to refresh | Content | Content, refreshing (data stays) |
| The refresh fails | Content, refreshing | Content, with a notice |
| The next refresh succeeds | Content, with a notice | Content, notice gone |
| The user presses Retry | Error | Loading, then Content, Empty or Error |
| A second tap while one is running | anything | Ignored |

The handler does that. It combines the stream from the data layer with two small facts of its own: whether a reload is running, and what the last reload said.

```kotlin {title="ContentHandler.kt"}
class ContentHandler<T>(
    private val scope: CoroutineScope,
    source: Flow<Observed<T>>,
    private val isEmpty: (T) -> Boolean,
    private val reload: suspend () -> Answer<*>,      // a forced read of the same data
) {
    private val reloading = MutableStateFlow(false)
    private val lastReload = MutableStateFlow<Answer<*>?>(null)

    val state: StateFlow<ContentState<T>> =
        combine(source, reloading, lastReload) { seen, busy, answer ->
            val problem = if (answer == null) seen.problem else answer.problem()
            seen.copy(checked = seen.checked && !busy, problem = if (busy) null else problem)
                .toContent(isEmpty)
        }.stateIn(scope, SharingStarted.WhileSubscribed(5_000), ContentState.Loading)

    /** Call from the main thread: pull to refresh, or the Retry button. */
    fun refresh() {
        if (reloading.value) return
        reloading.value = true
        scope.launch {
            try { lastReload.value = reload() } finally { reloading.value = false }
        }
    }
}
```

Read `state` as the mapping table with two overrides. While a reload runs, the old problem is hidden and `checked` is false, so data shows as refreshing and an error shows as Loading. Once the user has reloaded at least once, the reload's answer replaces the data layer's own check, so a good refresh clears the notice.

`WhileSubscribed(5_000)` keeps collecting from the data layer for five seconds after the last collector leaves, so a rotation does not restart it. The initial value is `Loading`, which is true: nothing has been asked yet.

## In Compose

The screen's part is small, which is the point. One function takes the state and four ways to draw it. This is not compiled:

```kotlin {title="ContentHost.kt (not compiled)"}
@Composable
fun <T> ContentHost(
    state: ContentState<T>,
    onRetry: () -> Unit,
    empty: @Composable () -> Unit,
    content: @Composable (data: T, refreshing: Boolean, notice: Cause?) -> Unit,
) {
    when (state) {
        ContentState.Loading -> CircularProgressIndicator()
        ContentState.Empty -> empty()
        is ContentState.Error -> ErrorPanel(state.cause, onRetry)
        is ContentState.Content -> content(state.data, state.refreshing, state.notice)
    }
}
```

`ErrorPanel` is yours: a message chosen from the `Cause` (offline and "not allowed" call for different words), and a Retry button. The `content` slot gets `refreshing` for the pull-to-refresh indicator, and `notice` for a small "Showing a saved copy" line. A `when` over a sealed type has to cover every case, so the compiler tells you if you add a state and forget to draw it.

You collect it the usual way, with `collectAsStateWithLifecycle` from the `androidx.lifecycle.compose` package (the lifecycle release notes list it in `lifecycle-runtime-compose`).

## A notice is state, not an event

A notice such as "showing a saved copy" could be a snackbar. But a snackbar is an event: it happens once and can be missed if the screen is not there. The Android guidance on [UI events](https://developer.android.com/topic/architecture/ui-layer/events) says that events from a `ViewModel` should result in a UI state update, and warns that channels and similar streams do not guarantee delivery when the producer outlives the consumer. A `notice` in the state is there on every frame until the next successful check, so rotating, leaving and coming back all show the same thing. If you want it dismissible, add the field and a function to clear it, as the guidance does for its one-time message.

The same guidance, in its [state production page](https://developer.android.com/topic/architecture/ui-layer/state-production), holds UI state in one `StateFlow` that the screen collects, updated with `copy`. This handler does that, with `combine` instead of `copy` because its state is derived.

## What each state needs from the layer under it

The handler is only as honest as what it is given. Three things have to hold in the data layer, or the mapping above lies:

- **An empty copy that was never fetched is not an answer.** If the layer reports `checked = true` with no data before it ever fetched, the screen shows Empty when it should show Loading.
- **A failure with a saved copy answers with the copy, and says so.** If it returns a plain failure, the data layer is throwing away data the screen could have shown.
- **A removed-access failure is returned, not hidden by a saved copy.** Otherwise a user who lost access still sees the data.

## Lists, pages and what is out of scope

This handler treats the data as one value. A paged list needs more: loading the next page is a second, smaller version of the same problem (an "append" that is loading, or failed, at the end of a list that is otherwise fine). The data layer post leaves paging out, and so does this one.

Search results, filters and sorting also belong to the key the data layer reads, not to this handler: a different filter is a different piece of data, with its own state.

## Test it as a table

Each row of both tables is one test. I ran the handler against a fake data layer with a delay in the check, and these were the checks:

- empty data before the check finishes is Loading, and Empty after it passes;
- empty data after a failed check is Error, with the cause;
- data with an unfinished check is Content, refreshing;
- a check that fell back to a saved copy is Content, with a notice;
- refresh keeps the data and shows refreshing, and a second tap while it runs does nothing;
- a failed refresh keeps the data and shows a notice, and a good one clears it;
- Retry from Error shows Loading, not the old error, and ends in Empty when the data is still empty.

## What I ran, and what I did not

- **Ran, before a later change:** the `ContentState` and `ContentHandler` blocks passed 45 checks (shared with Parts 9 and 11) in an earlier run, with a fake data layer and a delay in the check: the Loading, Empty, Error and Content mapping, refresh keeping the data, a second tap ignored, a failed refresh giving a notice and a good one clearing it, and Retry from Error. Since then `Cause` moved to Part 7. I compiled the current blocks and did not rerun the checks.
- **Did not run:** `ContentHost`, or anything in Compose, on a device or in a preview.
- **Not verified:** behaviour with a real Room `Flow`, and how the five-second `WhileSubscribed` window behaves across real rotations.
- **Checked on Android's pages:** the UI events guidance, the state production guidance, and the artifact for `collectAsStateWithLifecycle`.

## Where to go next

- [Part 9: a repository layer that works for most apps](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-9/): `Observed`, `Answer` and `Cause`.
- [Part 11: form state handlers](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-11/): the writing side of a screen.
- [The Kepty spec](https://qref.eknath.dev/specs/kepty/): sections 3.4 (observing stored data) and the principle that empty is an answer only after a fetch.

🔖 [Previous Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-9/)

🔖 [Next Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-11/)
