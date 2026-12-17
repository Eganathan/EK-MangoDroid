---
date: '2025-07-13T09:00:00+05:30'
lastmod: '2026-12-15T13:14:42+05:30'
draft: false
title: 'Accounts, Sessions and Sign-Out: Never Show the Wrong Account (#OF13)'
description: "When one person signs out and another signs in, stored data and calls in flight must not cross over. This part shows the session that prevents it, and the one path out."
tags: ["Android","Kotlin","KMP","Security","Offline-First-App","Architecture"]
categories: ["Android","KMP"]
ShowToc: true
---

An app that keeps a local copy of server data has a risk a plain network app does not have: **the copy outlives the person**. Account A signs out. Account B signs in on the same device. Whatever A left in the database is still there, and a call A started a moment ago can still be on its way back from the server. If either reaches B's screen, you have shown one person another person's data. In an app for business data, that is a serious incident.

After reading, you can explain why keys alone do not isolate accounts, you have a `Session` that cancels its work and tells late work apart from a plain cancel, and you have one sign-out path that clears everything and is safe to run twice.

**Use it** in any app with more than one account, or one account that can sign out. **Skip it** only if the app has a single fixed user and never signs out.

## Before You Begin

- Part 9: keys, trackers and the caller.
- Part 7: cancellation is not a failure.

## Two things go wrong

| What | Why it happens |
|---|---|
| **Stored rows cross over** | The previous account's rows are still in the tables, and a query that does not name the account returns them |
| **A late answer crosses over** | A call started by account A finishes after account B is signed in, and its result is written to storage, or shown |

Part 9 put the account in every key. That helps with the first row, and it is not enough on its own. The Kepty spec says it plainly (P-50): **isolation between accounts must not rest on keys alone.** A key is a label on a freshness record. It does not stop a query for notes from returning every note in the table.

## Isolate the rows

There are two honest ways, and you choose one.

| Option | How | The cost |
|---|---|---|
| **Scope in every row's identity** | The primary key of each row includes the account: `@Entity(primaryKeys = ["account", "id"])`, and every query filters on the account | Every query and every entity carries the scope, and one forgotten `WHERE` leaks |
| **One database per account** | Each account gets its own database file. Signing out deletes that file | Cleanest isolation, and wiping is deleting a file. A little more plumbing to open the right one |

The `Entity` reference lists `primaryKeys` for a composite key, which is what the first option uses. A database per account gives the cleanest isolation: a bug cannot leak what is not in the same file. Whichever you pick, write it down. A reader of your code should be able to say how rows are kept apart.

## The session

A **session** is the lifetime of one signed-in account (and tenant, if you have one). Every call of that account runs inside it, and ending it cancels them.

```kotlin {title="Session.kt"}
/** The signal a session sends to its calls. Callers can tell it from their own cancellation. */
class SessionEnded : CancellationException("The session ended")

class Session(val account: String) {
    private val job = SupervisorJob()

    /** Every call of this account runs in here. */
    val scope = CoroutineScope(job + Dispatchers.Default)

    val active: Boolean get() = job.isActive

    fun end() = job.cancel(SessionEnded())

    /** Call inside the storage transaction, before the write. */
    fun requireCurrent() {
        if (!active) throw SessionEnded()
    }
}
```

Three things in it carry the design:

- **`scope`** is where every call of this account runs. When the session ends, everything in it is cancelled.
- **`SessionEnded`** is a cancellation that says why. A caller that was cancelled for its own reasons (the user left the screen) and a caller cancelled because the account signed out can tell the difference (P-47). The first just stops. The second might need to reset a screen.
- **`requireCurrent`** is for the storage side. Cancelling a coroutine does not stop work that cannot be cancelled, such as a write that already started. So every write checks, **inside its own transaction**, that its session is still current, and refuses if it is not (P-48). A late answer then cannot write into the next account.

Here is where the check goes in Part 9's caller. This is a sketch, not compiled:

```kotlin {title="Inside the caller (sketch, not compiled)"}
tracking.atomically {
    session.requireCurrent()      // refuse a write from an account that has left
    store(response.data)
    tracking.put(Tracker(key, launch, dirty = false, fetchedAt = now()))
}
```

Every call the caller makes runs in `session.scope`, so a sign-out cancels it, and the check above covers the one thing cancellation cannot: a step that is already running.

## One way out

Leaving a session is the dangerous moment, so there is exactly one path. It must end the session **first**, so no late work lands during the cleanup. It must run **every** step even if one fails, because a half-cleared account is worse than a failed sign-out. And it must be safe to run twice, because a crash during sign-out means it runs again.

```kotlin {title="Wipe.kt"}
/** One path out of a session. Every step runs, even if one fails. Running it twice is safe. */
class Wipe(private val steps: List<suspend () -> Unit>) {
    private val gate = Mutex()

    suspend fun run() = gate.withLock {
        val failures = mutableListOf<Throwable>()
        for (step in steps) {
            try {
                step()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                failures += e
            }
        }
        failures.firstOrNull()?.let { first ->
            failures.drop(1).forEach { first.addSuppressed(it) }
            throw first
        }
    }
}

suspend fun signOut(session: Session, wipe: Wipe) {
    session.end()      // first: late work must not write into the next account
    wipe.run()         // then clear everything this account left
}
```

`signOut` is the whole path: end the session, then wipe. The steps are yours: clear the database (or delete the account's file), clear the stored tokens, forget cached images, cancel scheduled background work. Each step must be safe to repeat. The `Wipe` class keeps two runs from overlapping, and reports the first failure with the others attached, after it has tried everything.

Background work belongs to the session too (P-77). A job that a system scheduler starts after sign-out must run inside a session, or it must not run. Otherwise it is the late answer again, arriving by another door.

## Switching accounts

The order matters, and this table is the whole procedure:

| Step | Why it comes here |
|---|---|
| 1. End the old session | Everything in flight is cancelled, and late writes are refused |
| 2. Run the wipe | Nothing of the old account is left to read |
| 3. Make the new session | A new scope and a new identity |
| 4. Open the new account's data | The right database or scope, with empty trackers |
| 5. Let the screens ask | Nothing is fresh, so every read goes to the server |

A screen that is still collecting a flow from the old session sees it end. The `SessionEnded` signal is how it learns that this is a sign-out and not an ordinary cancel.

## What the layer asks of the app

A repository needs to know the current account and tenant. The spec says (P-4) that a repository receives them as a parameter or an interface, and never reads them from hidden global state. That is what makes the session testable: a test hands in a session, ends it, and checks that nothing crossed.

## What this part leaves out

- **Secure storage** of tokens and keys. It is platform specific, and outside this series.
- **Several accounts at once**, with switching without a wipe. The "keep other accounts' data" option in the spec needs row scope or separate databases, and every rule above applied per account.
- **Server-side sign-out.** Revoking a token on the server is a call like any other, and it can fail. Decide whether a failed revoke blocks a local sign-out. Blocking strands users who are offline, so it is a decision to make on purpose.

## What I checked, and what I did not

- **Checked against the Kepty spec:** rules P-4, P-11, P-46 to P-50 and P-77, and decision "Leaving a session". Against the Room reference: that `primaryKeys` allows a composite key.
- **Compiled:** `SessionEnded`, `Session`, `Wipe` and `signOut`, with Kotlin 2.4.10 and kotlinx.coroutines 1.10.2 on a desktop JVM. I did not run them, and I did not test a sign-out race.
- **Not built or compiled:** the `requireCurrent` hook in the caller (the sketch above), a database per account, or any scheduler integration.

## What's Next?

The next part is the third complicated case: writes that must survive the app being offline, and how the layer syncs them later.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**  

🔖 [Previous Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-12/)

🔖 [Next Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-14/)
