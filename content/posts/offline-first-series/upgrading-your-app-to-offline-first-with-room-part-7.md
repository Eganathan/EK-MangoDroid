---
date: '2025-06-01T09:00:00+05:30'
lastmod: '2026-12-15T13:08:30+05:30'
draft: false
title: 'ApiResponse<T>: One Type for Every Network Result (#OF07)'
description: "A network call can succeed, fail in a dozen ways, or be cancelled. This part builds one small sealed type that every call returns, so no exception leaves the network layer."
tags: ["Android","Kotlin","KMP","Ktor","Offline-First-App","Architecture"]
categories: ["Android","KMP"]
ShowToc: true
---

The first six parts built the local side of the data layer. This part starts the other side, the network. The problem it solves is not making a request, which a library does. It is what happens at every call site afterwards. A call can succeed with data, succeed with nothing, be refused with a list of field errors, be refused because you are signed out, hit a server error, time out, find no connection, or return an answer that is not what you expected. If each screen handles those itself, each handles them differently.

After reading, you have one sealed type, `ApiResponse<T>`, that every network call returns. No exception leaves the network layer, and every failure carries a cause that a screen or a repository can act on. It does not depend on any HTTP library, so it works in any app.

**Use it** in any app that calls an API. **Skip it** if one screen makes one call and you are happy with a `try` and a `catch` there.

## Before You Begin

- You make HTTP calls with a client. The Ktor client is the multiplatform choice, and the examples use it. The same idea works with any client.
- You know sealed types and `when` in Kotlin.

## What can happen to a call

Here is the full list, and what each becomes. This table is the design.

| What happened | Becomes |
|---|---|
| 2xx with a body | `Success(data)` |
| 2xx with no body (204) | `Success(Unit)` |
| 400, 409 or 422, maybe with field errors | `Failure(Refused(fields))` |
| 401 or 403 | `Failure(NotAllowed)` |
| 404 | `Failure(NotFound)` |
| 408, or a client timeout | `Failure(TimedOut)` |
| 429 or 5xx | `Failure(Server(code))` |
| No connection | `Failure(Offline)` |
| A 2xx whose body cannot be read | `Failure(Unknown)` |
| The caller was cancelled | **Nothing. The cancellation continues** |

The last row matters most. A cancelled call is not a failure: the user left the screen, and the code above must stop, not show an error. The Kepty spec puts it as a rule: failure is typed, and cancellation is not failure.

## Step 1: The cause and the response

A **cause** says what went wrong in terms an app can act on. It is the same list the Kepty spec calls its failure causes.

```kotlin {title="Cause.kt"}
sealed interface Cause {
    data object Offline : Cause                                       // no connection
    data object TimedOut : Cause                                      // the server did not answer in time
    data object NotAllowed : Cause                                    // not signed in, or access removed
    data object NotFound : Cause
    data class Refused(val fields: Map<String, String> = emptyMap()) : Cause   // the server said no, maybe per field
    data class Server(val code: Int) : Cause                          // the server failed, or says slow down
    data object Unknown : Cause                                       // none of the above, or a bad answer
}
```

Then the response itself. It has two cases:

```kotlin {title="ApiResponse.kt"}
sealed interface ApiResponse<out T> {
    data class Success<out T>(val data: T) : ApiResponse<T>
    data class Failure(val cause: Cause, val detail: String? = null) : ApiResponse<Nothing>
}
```

`Failure` carries the cause, and a `detail` string for your logs. `T` is `out`, so a `Failure` fits any `ApiResponse<T>`.

## Step 2: Absorbing exceptions

Exceptions are how clients report problems: a timeout, a dropped connection, a body that does not parse. The absorber is a function that runs a call and turns anything thrown into a `Failure`, and lets cancellation through.

```kotlin {title="ApiCall.kt"}
suspend fun <T> apiCall(
    classify: (Throwable) -> Cause,
    block: suspend () -> ApiResponse<T>,
): ApiResponse<T> =
    try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Throwable) {
        ApiResponse.Failure(classify(e), e.message)
    }
```

Two things to read in it. The `catch` for cancellation comes first and rethrows: without that line, a cancelled coroutine would be reported as a failure. And the `classify` function is yours, because which exceptions mean what depends on your client and platform.

## Step 3: Status codes

When the server answers, you get a status code, which is not an exception. This function maps it:

```kotlin {title="Status.kt"}
fun causeForStatus(status: Int, fields: Map<String, String> = emptyMap()): Cause = when (status) {
    401, 403 -> Cause.NotAllowed
    404 -> Cause.NotFound
    408 -> Cause.TimedOut
    400, 409, 422 -> Cause.Refused(fields)
    429, in 500..599 -> Cause.Server(status)
    else -> Cause.Unknown
}
```

These are my defaults, and they are decisions you can change:

- **400, 409 and 422** are "the server refused this", and they can carry per-field detail: `Refused(fields)`. A form (a later part) puts those on its fields.
- **401 and 403** become one cause, `NotAllowed`. The data layer treats it specially later: a failure that means access was removed must not be hidden by an old copy.
- **429** (slow down) is reported as `Server(429)`. A screen can say "try again later".
- Everything else is `Unknown`.

## Step 4: A Ktor adapter

Now connect it to a client. This is the one part that depends on a library. It is not compiled. I wrote it from Ktor's documentation, and the facts it uses are these:

- By default, the Ktor client **does not** treat a non-2xx response as an error: it hands it to you, and you read `response.status`. The [response validation page](https://ktor.io/docs/client-response-validation.html) says so. Setting `expectSuccess = true` turns non-2xx responses into exceptions (`ClientRequestException` for 4xx, `ServerResponseException` for 5xx).
- The [timeout page](https://ktor.io/docs/client-timeout.html) says that a timeout throws `HttpRequestTimeoutException`, `ConnectTimeoutException` or `SocketTimeoutException`.

I use the default, so status codes come back as values and only real failures are exceptions:

```kotlin {title="KtorApi.kt (not compiled)"}
suspend fun <T> callApi(
    request: suspend () -> HttpResponse,
    read: suspend (HttpResponse) -> T,
): ApiResponse<T> = apiCall(::classifyKtor) {
    val response = request()
    val status = response.status.value
    if (status in 200..299) {
        ApiResponse.Success(read(response))
    } else {
        ApiResponse.Failure(
            cause = causeForStatus(status, parseFieldErrors(response.bodyAsText())),
            detail = "HTTP $status",
        )
    }
}

fun classifyKtor(error: Throwable): Cause = when (error) {
    is HttpRequestTimeoutException,
    is ConnectTimeoutException,
    is SocketTimeoutException -> Cause.TimedOut
    else -> Cause.Unknown
}
```

`parseFieldErrors` turns your API's error body into a map of field name to message, and it is specific to your API, so I do not show it. A call then looks like this:

```kotlin {title="Using it (not compiled)"}
val notes: ApiResponse<List<NoteDto>> =
    callApi({ client.get("$baseUrl/notes") }) { it.body() }
```

If the body is not what `body()` expects, the conversion throws, `apiCall` absorbs it, and `classifyKtor` returns `Unknown`: the "answer I did not expect" row of the table.

> [!WARNING]
> `classifyKtor` does not map "no connection" to `Offline`. The Ktor pages I read do not name a multiplatform exception for a failed connection, so I did not guess one. Until you add it, a dropped connection arrives as `Unknown`. Put the device in airplane mode, make a call, and read the exception that arrives. Then add it to the `when`. This is the first thing to check in a new app.

If your app uses Retrofit on Android only, the same absorber fits: you map its HTTP error and IO exceptions in `classify`. I could not load Retrofit's current documentation when I wrote this, so I do not show its types.

## Step 5: Using the response

Callers take the response apart with `when`. The compiler makes sure you handle both cases.

```kotlin {title="Using the response (not compiled)"}
when (val response = notes) {
    is ApiResponse.Success -> show(response.data)
    is ApiResponse.Failure -> when (response.cause) {
        Cause.Offline -> showOffline()
        Cause.NotAllowed -> signOut()
        else -> showError(response.cause)
    }
}
```

A small helper keeps a mapping from the network type to your own type tidy, and passes a failure through untouched:

```kotlin {title="ApiResponse.kt"}
inline fun <T, R> ApiResponse<T>.map(transform: (T) -> R): ApiResponse<R> = when (this) {
    is ApiResponse.Success -> ApiResponse.Success(transform(data))
    is ApiResponse.Failure -> this
}
```

## What the network layer must never do

- **Throw**, except to let cancellation continue.
- **Return `null`** to mean failure.
- **Hide the status.** The cause keeps what the status meant, and `detail` keeps the code for logs.
- **Decide what the screen shows.** It reports what happened. The layers above choose the words.

## What this part leaves out

- **Retries and back-off.** Whether to retry depends on the call: a read is safe to repeat, and a create needs an idempotency key (Part 9 returns to this).
- **Refreshing a sign-in token.** It is a real need in a real app, and it is outside this series.
- **Logging.** Log `detail` and the cause where you build the response. Never log a token or a personal value.

## What I checked, and what I did not

- **Checked against official pages:** Ktor's response validation, timeout, serialization and engines pages (default behaviour for non-2xx, `expectSuccess`, the timeout exceptions). Retrofit's pages returned 404 when I tried, so nothing here is checked against them.
- **Compiled:** `Cause`, `ApiResponse`, `apiCall`, `causeForStatus` and `map`, with Kotlin 2.4.10 and kotlinx.coroutines 1.10.2 on a desktop JVM. I did not run them.
- **Not compiled or run:** the Ktor adapter and the usage snippets. **Not found in the docs I read:** a multiplatform exception for "no connection", and which exception Ktor throws when a body cannot be converted.

## What's Next?

The next part puts the two sides together in a plain repository: network, Room and `Flow`. It works, and it also shows exactly where it breaks, which is the reason for the layer after it.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**  

🔖 [Previous Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-6/" >}})

🔖 [Next Article in this Series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-8/)
