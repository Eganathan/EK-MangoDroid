---
date: '2025-06-08T09:00:00+05:30'
lastmod: '2026-12-15T13:09:12+05:30'
draft: false
title: 'A Plain Repository: Network, Room and Flow (#OF08)'
description: "Put the network and the database together in the simplest repository that works, then see exactly where it breaks. That is the case for the layer in the next part."
tags: ["Android","Kotlin","KMP","Room","Offline-First-App","Architecture"]
categories: ["Android","KMP"]
ShowToc: true
---

You now have both halves of a data layer: [Room]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-3/" >}}) for the local copy, and `ApiResponse<T>` ([Part 7]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-7/" >}})) for the network. This part joins them in the simplest repository that works.

After reading, you can write that repository, and you can name the five situations in which it gives wrong answers. The second half is the reason for the next part, so I am not going to pretend the plain version is enough everywhere. For a small app it often is.

**Use it** as the starting point for any app's data layer. **Skip it** if you already have a repository you trust.

## Before You Begin

- The notes DAO from Part 5, and `ApiResponse<T>` from Part 7.
- A notes API with three calls: list, save and delete. The code below treats it as an interface, so any client fits behind it.

## The idea, in one line

**The screen reads the database. The network only updates the database.** This is the offline-first rule from Part 1, and the Android [offline-first page](https://developer.android.com/topic/architecture/data-layer/offline-first) says the same: the local data source is the canonical source of truth, and the repository combines data sources. Everything below follows from it.

## The API

The repository talks to the server through an interface, so the code does not depend on your HTTP client. Each call returns an `ApiResponse`.

```kotlin {title="NotesApi.kt"}
interface NotesApi {
    suspend fun list(): ApiResponse<List<NoteDto>>
    suspend fun save(note: NoteDto): ApiResponse<NoteDto>
    suspend fun delete(id: String): ApiResponse<Unit>
}
```

## The repository

```kotlin {title="PlainNotesRepository.kt"}
class PlainNotesRepository(
    private val api: NotesApi,
    private val dao: NotesDao,
) {
    /** The screen reads this. It is the local copy, and it changes when the copy changes. */
    fun observe(): Flow<List<Note>> =
        dao.observeAll().map { rows -> rows.map { it.toNote() } }

    /** Fetch from the server and replace the local copy. */
    suspend fun refresh(): ApiResponse<Unit> =
        when (val response = api.list()) {
            is ApiResponse.Success -> {
                dao.upsertAll(response.data.map { it.toRow() })
                ApiResponse.Success(Unit)
            }
            is ApiResponse.Failure -> response
        }

    suspend fun save(note: Note): ApiResponse<Note> =
        when (val response = api.save(note.toDto())) {
            is ApiResponse.Success -> {
                dao.upsert(response.data.toRow())
                ApiResponse.Success(response.data.toNote())
            }
            is ApiResponse.Failure -> response
        }

    suspend fun delete(id: String): ApiResponse<Unit> =
        when (val response = api.delete(id)) {
            is ApiResponse.Success -> {
                dao.deleteById(id)
                response
            }
            is ApiResponse.Failure -> response
        }
}
```

Four functions, one idea each:

- **`observe`** returns the local copy as a `Flow`. A screen collects it and redraws when the copy changes. It never calls the network.
- **`refresh`** asks the server for the list and writes the answer into Room with one `upsertAll`. A failure is returned, and the local copy is left alone.
- **`save`** sends the note, and stores the server's answer, not the note you sent. The server may have added an id or a timestamp, and the copy should hold what the server holds.
- **`delete`** removes the note on the server first, and only then locally. If the server says no, the local copy stays.

All writes go to the server first. That is the partial-offline mode from Part 1: reading works offline, and changing data needs a connection.

## Using it

A screen's code is short. It collects the flow, and triggers a refresh when it opens:

```kotlin {title="Screen code (not compiled)"}
// in the view model
val notes: Flow<List<Note>> = repository.observe()

fun onOpen() {
    viewModelScope.launch { repository.refresh() }
}
```

This is a good design, and for a small app it is enough. Now look at where it goes wrong.

## Where it breaks

Each row is a real situation, what the plain repository does, and the rule that would stop it. The rules are the principles from the [Kepty spec](https://qref.eknath.dev/specs/kepty/).

| Situation | What the plain repository does | What would stop it |
|---|---|---|
| **A screen opens, again and again** | Calls `refresh()` every time: a request each time, even seconds after the last | A record of when this data was last fetched, so a fresh copy is not fetched again |
| **Three screens open together** | Three `refresh()` calls, three identical requests | One shared call per piece of data |
| **A new install, before the first answer** | `observe()` emits an empty list at once. The screen cannot tell "no notes" from "not fetched yet" and shows "Nothing here" | Empty counts as an answer only after a fetch has finished |
| **A save changes something other than this list** | The notes table updates, so the notes list is right. A count, or a screen for the label list that depends on it, has no idea | Every write names the other data it makes stale |
| **Sign-out, then another account signs in** | The first account's rows are still in the table. The second account sees them until the next refresh replaces them | The account in every key, and one call path that clears and ends the session |

Two more situations hide behind the first rows:

- **The refresh fails, and the screen has no way to say so.** `refresh()` returns the failure, but nothing keeps it. `observe()` shows the old copy with no sign that it is old.
- **Where did this answer come from?** The screen cannot tell a fresh answer from a copy that has been on the device for a week.

None of these is exotic. They are what happens to an app that works in a demo. You can fix each one in the repository by hand, one `if` at a time. What the next part does is fix them once, in a shared layer, so that no repository has to.

## When the plain repository is enough

- The data is small and changes rarely, and an extra request costs nothing.
- One screen shows it, and one account uses the app.
- A stale list for a moment is acceptable.

If that describes your app, stop here. Everything in the next parts exists for the apps where it does not.

## What I checked, and what I did not

- **Checked against official pages:** the Android offline-first page for the local-source-of-truth principle.
- **Compiled:** `NotesApi` and `PlainNotesRepository`, against stand-in types for the Room DAO and the mappers, with Kotlin 2.4.10 and kotlinx.coroutines 1.10.2 on a desktop JVM. I did not run them.
- **Not compiled:** the screen code. **Not tested:** any of the five situations. They are written from how the pieces behave, and from the Kepty spec's own list of the bugs a data layer should prevent.

## What's Next?

The next part is the layer that fixes those five situations once: a small set of shared callers that know about freshness, shared requests, invalidation and where an answer came from. It is the idea behind **Kepty**.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**  

🔖 [Previous Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-7/" >}})

🔖 [Next Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-9/)
