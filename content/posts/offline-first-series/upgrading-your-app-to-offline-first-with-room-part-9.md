---
date: '2025-06-15T09:00:00+05:30'
lastmod: '2026-12-15T13:11:12+05:30'
draft: false
title: 'A Repository Layer That Works for Most Apps (#OF09)'
description: "Five bugs show up in almost every app that shows server data. This post builds a small repository layer, with the rules written once, that prevents them."
categories: ["Android","KMP"]
tags: ["Android", "Kotlin", "KMP", "Repository", "Room", "Offline-First-App", "Architecture"]
ShowToc: true
---

[Part 8]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-8/" >}}) ended on five situations in which a plain repository gives wrong answers. They are the bugs that most apps that show server data grow, one screen at a time. The data on screen is old. A list says "nothing here" because it never fetched. Three screens send the same request. A list does not change after a save. One account sees another account's data after a switch.

This post builds a small layer that prevents all five, by writing the rules once instead of once per screen. The idea behind it is **Kepty**, a spec I wrote and published as a draft: [the Kepty spec](https://qref.eknath.dev/specs/kepty/). Kepty orchestrates the flow of data, and the sync, from every source (the server, the local database, a push message) into one clean flow. Two things come first. **Authenticity**: every answer says where it came from. A **verifier**: stored data is checked before it is trusted.

After reading, you can build a repository layer where freshness, shared requests, invalidation after writes and typed answers are written in one place, and a repository only describes its data.

> [!NOTE]
> The code here is a sketch that shows the idea. It is not the Kepty library: a Kotlin library built from the spec is planned, and does not exist yet. At the end I list which of the spec's checks this sketch does not meet.

**Use it** when your app shows data from a server and keeps a copy in a local database. **Skip it** when it has one screen that loads one list: Room and a refresh are enough there.

## Before You Begin

- Parts 7 and 8: `ApiResponse<T>` and the plain repository. This layer sits on `ApiResponse<T>`, so a remote call arrives as a value, never as an exception.
- You know Kotlin coroutines and `Flow`.
- You have a local database (the examples use Room) and a remote API.
- Everything except the Room adapter is plain Kotlin, so it runs in shared code on any platform.

## The five bugs, and the rule that stops each

These are the five situations from Part 8. Each rule in the rest of the post exists to stop one row.

| Bug | Why it happens | The rule that stops it |
|---|---|---|
| Old data on screen | Nothing records when the data was fetched | Keep a record of freshness for every piece of data |
| "Nothing here" before the first fetch | An empty table looks the same as "never fetched" | Empty is an answer only after a fetch |
| The same request three times | Each screen calls the API itself | One shared call per key |
| A list that does not change after a save | The write never said what else it affects | Every write names the data it makes stale |
| Another account's data after a switch | Nothing ties a call to an account | Put the account in every key, and bind calls to a session |

The last row needs more than a key, and this sketch only does the key part. I come back to that.

## The shape: repositories describe, callers decide

A **repository** is the one place that owns a kind of data and its local storage. A **caller** is a shared function that carries out one behaviour, such as "read this, from storage if it is fresh", for every repository. A repository says *what* a resource is: its key, its remote call, its local read and write. It never decides *where* an answer comes from. If a repository contains an "if offline", the pattern has leaked.

{{< tool name="diagram" title="The parts and who owns what" direction="lr" >}}
Screen -> Repository: asks
Repository -> Caller: describes a resource
Caller -> Local storage: reads and stores
Caller -> Remote service: fetches and sends
Caller -> Tracker: reads freshness
{{< /tool >}}

The screen asks the repository. The repository hands a description to the caller. Only the caller touches storage, the remote service and the tracker.

This matches the Android guidance. The [offline-first page](https://developer.android.com/topic/architecture/data-layer/offline-first) calls the local data source "the canonical source of truth" and says the repository combines data sources. The [data layer page](https://developer.android.com/topic/architecture/data-layer) says to make a repository class for each type of data, to expose `Flow` for data that changes and `suspend` functions for one-shot work. Neither page describes recording when each piece of data was last fetched. That record, the tracker below, is what the rest is built on.

## Step 1: Answers that say where they came from

A screen can only react to what it can tell apart. "Something went wrong" is not something a screen can handle, and an answer from an old copy should not look like an answer from the server. So every failure carries a **cause**, which Part 7 defined, and every answer carries its **source**, which is new here.

```kotlin {title="Answer.kt"}
sealed interface Source {
    data object Storage : Source
    data object Remote : Source
    data class Fallback(val cause: Cause) : Source
}

sealed interface Answer<out T> {
    data class Success<out T>(val data: T, val source: Source) : Answer<T>
    data class Failure(val cause: Cause) : Answer<Nothing>
}
```

`Fallback` is the interesting one. It means the server failed, and this is the copy we had, with the reason. A screen can show the data and a small "showing saved copy" note, instead of choosing between old data and an error.

Cancellation is deliberately not a `Cause`. A cancelled call is not a failure, and `apiCall` in Part 7 rethrows it.

## Step 2: Keep a tracker for every key

A **key** is a text that names one piece of data and everything that changes it. The same key always means the same stored data, so the account and every parameter that changes the content go into it, and one function builds it.

```kotlin {title="Key.kt"}
/** One function builds the keys of a kind of resource: the scope first, then every part
 *  that changes the content. */
fun key(kind: String, vararg parts: String): String =
    (listOf(kind) + parts).joinToString("/") { java.net.URLEncoder.encode(it, "UTF-8") }
```

Each part is encoded, so two different sets of parts cannot make the same key: `key("note", "a/b")` and `key("note", "a", "b")` differ.

A **tracker** is one saved record per key. It answers "when was this fetched, and has anything made it stale since?". Without it, "empty" and "never fetched" look the same.

```kotlin {title="Tracker.kt"}
data class Tracker(
    val key: String,
    val launch: String,      // made once each time the app starts
    val dirty: Boolean,      // something has made this key stale
    val fetchedAt: Long,
)

interface Tracking {
    suspend fun get(key: String): Tracker?
    suspend fun put(tracker: Tracker)
    suspend fun markDirty(keys: List<String>)
    suspend fun <R> atomically(block: suspend () -> R): R   // one transaction
}
```

- The **launch mark** is a value made once each time the process starts. A key fetched under the current mark is fresh. On Android the system can stop your app at any time, so a launch is short and keys are checked often.
- **Dirty** means a write, or a push message, has made this key stale. A dirty key is fetched again on its next read.
- `fetchedAt` is for a **time limit**, for data that should expire even without a write.

`Tracking` is the only thing the callers need from storage. With Room it is a small table and an adapter (this part is Android, and I did not compile it):

```kotlin {title="RoomTracking.kt (not compiled)"}
@Entity(tableName = "tracker")
data class TrackerRow(
    @PrimaryKey val trackerKey: String,
    val launch: String,
    val dirty: Boolean,
    val fetchedAt: Long,
)

@Dao
interface TrackerDao {
    @Query("SELECT * FROM tracker WHERE trackerKey = :key")
    suspend fun get(key: String): TrackerRow?

    @Upsert
    suspend fun put(row: TrackerRow)

    @Query("UPDATE tracker SET dirty = 1 WHERE trackerKey IN (:keys)")
    suspend fun markDirty(keys: List<String>)
}

class RoomTracking(private val db: AppDatabase) : Tracking {
    private val dao = db.trackerDao()

    override suspend fun get(key: String) =
        dao.get(key)?.let { Tracker(it.trackerKey, it.launch, it.dirty, it.fetchedAt) }

    override suspend fun put(tracker: Tracker) =
        dao.put(TrackerRow(tracker.key, tracker.launch, tracker.dirty, tracker.fetchedAt))

    override suspend fun markDirty(keys: List<String>) = dao.markDirty(keys)

    // Android only:
    override suspend fun <R> atomically(block: suspend () -> R): R =
        db.withTransaction { block() }
}
```

In shared code, `withTransaction` does not exist. The [Room KMP guide](https://developer.android.com/kotlin/multiplatform/room) calls `useWriterConnection { it.immediateTransaction { ... } }` its equivalent, and the reference lists both functions as common. The `atomically` function becomes:

```kotlin {title="RoomTracking.kt, shared code (not compiled)"}
override suspend fun <R> atomically(block: suspend () -> R): R =
    db.useWriterConnection { transactor ->
        transactor.immediateTransaction { block() }
    }
```

`@Upsert` needs Room 2.5.0 or later, according to its [reference page](https://developer.android.com/reference/kotlin/androidx/room/Upsert). `withTransaction` is listed in the Room reference as `androidx.room.withTransaction`, tagged Android only. The `atomically` function exists so that the callers do not depend on either: each platform, or each store, gets its own `Tracking`.

## Step 3: One caller reads for everyone

The read decides where to answer from. This is the whole policy, as a table:

| The tracker is | The caller answers from |
|---|---|
| missing | the remote service |
| dirty | the remote service |
| from an earlier launch | the remote service |
| older than its time limit | the remote service |
| fine, but the read is forced | the remote service |
| fresh | local storage |

Then it decides what to do when the remote service fails:

| The remote fails and | The caller returns |
|---|---|
| a copy was fetched before | the copy, with source `Fallback(cause)` |
| the cause is `NotAllowed` | the failure, because an old copy would be wrong |
| nothing was ever fetched | the failure |

Two details sit under those tables. A stored row only counts as an answer if a tracker says it was fetched, so an empty table never passes for "fetched and empty". And requests for one key are shared, so three screens opening together make one remote call.

`fetch` returns an `ApiResponse` (Part 7), so a failed call is a value and the caller needs no `try`. First the start of the caller: its constructor, and the function that shares one run of some work between everyone who asks for the same name.

```kotlin {title="Caller.kt"}
class Caller(
    private val tracking: Tracking,
    private val launch: String,
    private val now: () -> Long,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val gate = Mutex()
    private val flights = HashMap<String, Deferred<*>>()

    /** Callers asking for the same name share one run of [work]. */
    private suspend fun <T> shared(name: String, work: suspend () -> T): T {
        val flight = gate.withLock {
            @Suppress("UNCHECKED_CAST")
            flights.getOrPut(name) {
                scope.async { try { work() } finally { gate.withLock { flights.remove(name) } } }
            } as Deferred<T>
        }
        return flight.await()
    }
```

Callers waiting on a shared run can leave without stopping it: the work runs in its own scope, so one screen going away does not cancel the others. Then the read itself (it sits inside the same `Caller` class):

```kotlin {title="Caller.kt, inside Caller"}
suspend fun <T, R> singleGet(
    key: String,
    force: Boolean = false,
    timeLimit: Long? = null,
    fetch: suspend () -> ApiResponse<R>,   // the remote call
    store: suspend (R) -> Unit,       // write the answer to local storage
    read: suspend () -> T?,           // read local storage; null when nothing is stored
    map: (R) -> T,                    // remote answer to what callers receive
): Answer<T> = shared(if (force) "$key!force" else key) {
    val tracker = tracking.get(key)
    val fresh = tracker != null && !tracker.dirty && tracker.launch == launch &&
        (timeLimit == null || now() - tracker.fetchedAt < timeLimit)
    if (fresh && !force) {
        read()?.let { return@shared Answer.Success(it, Source.Storage) }
    }
    when (val response = fetch()) {
        is ApiResponse.Success -> {
            tracking.atomically {
                store(response.data)
                tracking.put(Tracker(key, launch, dirty = false, fetchedAt = now()))
            }
            Answer.Success(map(response.data), Source.Remote)
        }
        is ApiResponse.Failure -> {
            val cause = response.cause
            val saved = if (tracker != null && cause != Cause.NotAllowed) read() else null
            if (saved != null) Answer.Success(saved, Source.Fallback(cause)) else Answer.Failure(cause)
        }
    }
}
```

Read it from the top. It shares the run. It reads the tracker and works out `fresh` from the table above. If fresh, it answers from storage. Otherwise it fetches. A success is stored and the key marked fresh in one transaction, so a crash between the two cannot leave data marked fresh that was never stored. A failure applies the second table.

## Step 4: Writes say what they make stale

The most common bug in this area is "I saved it, but the list did not change". It happens because the write did not say what else it affects. So a write names the keys it makes stale, right where it is written.

```kotlin {title="Caller.kt, inside Caller"}
suspend fun <T, R> singleWrite(
    key: String,
    makesStale: List<String>,         // other keys this write changes
    send: suspend () -> ApiResponse<R>,
    store: suspend (R) -> Unit,
    isComplete: (R) -> Boolean,       // does the answer hold the whole item?
    map: (R) -> T,
): Answer<T> {
    val remote = when (val response = send()) {
        is ApiResponse.Success -> response.data
        is ApiResponse.Failure -> return Answer.Failure(response.cause)
    }
    withContext(NonCancellable) {     // the remote accepted it: finish locally even if cancelled
        tracking.atomically {
            store(remote)
            tracking.put(Tracker(key, launch, dirty = !isComplete(remote), fetchedAt = now()))
            tracking.markDirty(makesStale)
        }
    }
    return Answer.Success(map(remote), Source.Remote)
}
```

The remote call runs first. Only when the server accepts does the local step run, in one transaction: store the item, mark the item's key (fresh only if the response held the whole item, otherwise dirty), and mark every declared key dirty. If the caller is cancelled after the server accepted, the local step still finishes, because the server has already changed and the copy must follow.

## Step 5: A repository describes a resource

Now the repository has little left to do. This one is for an invented notes service. `NotesApi`, `NotesDao` and the mappers are yours, so this part is a sketch and I did not compile it.

```kotlin {title="NotesRepository.kt (sketch, not compiled)"}
class NotesRepository(
    private val caller: Caller,
    private val api: NotesApi,
    private val dao: NotesDao,
    private val account: String,
) {
    private fun noteKey(id: String) = key("note", account, id)
    private fun listKey(filter: String) = key("notes", account, filter)

    suspend fun note(id: String, force: Boolean = false) = caller.singleGet(
        key = noteKey(id),
        force = force,
        fetch = { api.note(id) },
        store = { dao.upsert(it.toRow()) },
        read = { dao.find(id)?.toNote() },
        map = { it.toNote() },
    )

    suspend fun edit(id: String, text: String) = caller.singleWrite(
        key = noteKey(id),
        makesStale = listOf(listKey("all"), listKey("pinned")),
        send = { api.edit(id, text) },
        store = { dao.upsert(it.toRow()) },
        isComplete = { true },
        map = { it.toNote() },
    )
}
```

There is no "if offline", no lock and no freshness check in it. If a repository seems to need one, the caller has a gap. Fix the caller, not the repository.

## Step 6: Watching stored data, and verifying it

Screens usually follow stored data as a `Flow`, so they update when a write lands. But a stored value is not yet a *checked* value. The **verifier** is a read of the same key, run once alongside the stream, that fetches if the data is not fresh.

```kotlin {title="Observe.kt"}
data class Observed<T>(val data: T, val checked: Boolean, val problem: Cause? = null)

fun Answer<*>.problem(): Cause? = when (this) {
    is Answer.Failure -> cause
    is Answer.Success -> (source as? Source.Fallback)?.cause
}

fun <T> observe(stored: Flow<T>, validate: suspend () -> Answer<*>): Flow<Observed<T>> = flow {
    val check = MutableStateFlow<Answer<*>?>(null)
    coroutineScope {
        launch { check.value = validate() }
        emitAll(stored.combine(check) { data, answer ->
            Observed(data, checked = answer != null, problem = answer?.problem())
        })
    }
}
```

Each emission says what is known. `checked` is false until the check has finished, and `problem` carries the cause if the check had to fall back or failed.

| `Observed` | What it means for a screen |
|---|---|
| empty data, `checked = false` | Nothing yet. Do not show "nothing here" |
| data, `checked = false` | Show it now. A check is running |
| `checked = true`, no problem | Verified |
| `checked = true`, with a problem | This is the saved copy, and here is why |

[Part 10](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-10/) turns this table into the states a screen shows.

## More than one way in

The point of one layer is that everything that can change the data goes through it, however it arrives:

| A change arrives from | What the layer does |
|---|---|
| The user opens a screen | `singleGet` |
| The user pulls to refresh | `singleGet` with `force = true` |
| The user saves | `singleWrite`, which marks what it affects |
| A push message says something changed | `markDirty` on its keys, so the next read fetches |
| A periodic sync | The same callers, forced |

The [offline-first page](https://developer.android.com/topic/architecture/data-layer/offline-first) describes push-based sync as relying on server notifications that data is stale, after which the app updates only the data marked as stale. `markDirty` is that, in one line.

## What this sketch leaves out

The spec has 32 checks, numbered C-01 to C-32. This sketch does not meet these, so do not rely on it for them:

- **Sessions** (C-16, C-17, C-18): a call bound to the account that started it, so a late answer can never write into the next account. This is the last row of the first table, and the key alone does not solve it.
- **A write racing a read** (C-14): a per-key version, so a response that began before a write cannot mark the key fresh after it.
- **Lists and paging** (C-19, C-26, C-27, C-30): cursors, a frontier, and refresh that replaces. The spec has a section on them.
- **A malformed answer** (C-28): checking the shape of the response before storing it.
- **Partly met**: a failure between two storage steps (C-15), and a push message marking a key dirty under the key's lock (C-31).

Queued writes that wait for the network (an outbox) are outside version 0.1 of the spec.

## Test it as tables

The two decision tables above are the tests I would write, one per row. Add a test for three readers of one key causing one remote call, one reader leaving without cancelling the others, a write that marks its declared keys, a cancelled call that is not a failure, and an empty copy with no tracker that is not an answer.

I wrote and ran checks like those, 45 of them, for an earlier version of this code in which a remote call threw exceptions. They passed. I then changed the callers to take an `ApiResponse`, and I only compiled the new version. So the behaviour described here is designed and was tested before that change, and it is **not re-verified** for the code as it stands.

## What I ran, and what I did not

- **Compiled:** the `Answer`, `Key`, `Tracker`, `Caller` and `Observe` blocks, together with Part 7's types, with Kotlin 2.4.10 and kotlinx.coroutines 1.10.2 on a desktop JVM.
- **Ran, before a later change:** 45 checks on the earlier, exception-based version (see above). I did not rerun them.
- **Not compiled or run:** the Room code, `NotesRepository` and anything on Android or another platform. I did not build an app around this.
- **Checked against the Android and Room pages linked above, not against a build:** `@Upsert` from 2.5.0, `androidx.room.withTransaction`, and `useWriterConnection` with `immediateTransaction`.
- **Not verified:** behaviour with `Dispatchers.Main`, or under load.

## Where to go next

- [The Kepty spec](https://qref.eknath.dev/specs/kepty/): the principles, the decisions, every rule and the checklist. Start with section 2 if you want to choose differently from my defaults.
- [Part 10: ContentState handlers](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-10/): what to show for every answer this layer can give.
- [Part 11: form state handlers](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-11/): the other half of a screen, the part that writes.
- [Part 1]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-1/" >}}): the choices this series builds on.

🔖 [Previous Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-8/)

🔖 [Next Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-10/)
