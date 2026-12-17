---
date: '2025-05-25T08:18:39+05:30'
lastmod: '2026-12-15T13:06:15+05:30'
draft: false
title: 'Raw Queries in Room: Why, When and When Not (#OF06)'
description: "@RawQuery runs SQL you build while the app runs. This part shows when it is worth it, how to build the SQL safely, and what you give up."
tags: ["Room","Android","Offline-First-App","KMP"]
aliases: ["/posts/upgrading-your-app-to-offline-first-with-room-part-6/"]
categories: ["Android","KMP"]
ShowToc: true
---

[Part 5]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-5/" >}}) covered the DAO annotations, where Room checks every query when it builds. `@RawQuery` is the exception: you hand Room a query at run time, and it runs it as given. After reading, you can decide whether you need one, build one without opening the door to SQL injection, and know what you lose.

**Use it** when a screen lets the user compose a filter or sort that cannot be written as a fixed query. **Skip it** otherwise: `@Query` is checked when you build, and a raw query is not.

## Before You Begin

- The notes table from the earlier parts.
- Parts 3 to 5: the DAO and the `@Query` annotation.

## What `@RawQuery` is

The `RawQuery` reference describes it in a few rules:

- You pass the query to the DAO function as a parameter, and Room runs it. The function **must return something** (not `Unit`), and it can only read: **raw queries are for reads**.
- The parameter can be a `RoomRawQuery` (added in Room 2.7.0, available in shared code) or a `SupportSQLiteQuery` (Android only).
- If the function returns a `Flow` and you want it to update when data changes, list the tables it reads in `observedEntities`. Without it, the query does not know which tables to watch.
- Room does **not** verify the SQL. The reference says: "If you know the query at compile time, you should always prefer `Query` since it validates the query at compile time", and that a wrong query "will result in a runtime failure or an undefined result".

## Try a plain `@Query` first

Many "dynamic" screens are not. Optional filters can often be one query where an unused filter switches itself off:

```kotlin {title="NotesDao.kt (not compiled)"}
@Query(
    """
    SELECT * FROM notes
    WHERE (:pinned IS NULL OR pinned = :pinned)
      AND title LIKE '%' || :text || '%'
    ORDER BY updatedAt DESC
    """
)
fun filtered(pinned: Boolean?, text: String): Flow<List<NoteRow>>
```

Pass `null` for "any" and `""` for "no text". This stays checked at build time. Reach for `@RawQuery` only when the shape of the query itself changes: a variable set of conditions, a chosen sort column, a join that only some filters need.

## When a raw query is worth it

- **A filter the user builds.** Several optional conditions, a sort the user picks, and a search, in any combination.
- **Offline behaviour that normally lives on the server.** When there is no connection, the app answers filtering, sorting and searching from the data it already has, the way the server would have. Part 1 chose reading offline, and this is how a rich filter screen keeps working.
- **Trying SQL quickly** during development, without writing it into a DAO first.

## A safe way to build one

The danger is SQL injection: a user's text becomes part of the SQL. The rule that prevents it has two halves. The SQL text is assembled **only from fixed pieces that you wrote**. Everything the user typed travels as a **bound argument** (a `?` in the SQL), never inside the SQL.

Here is the DAO function, in shared code. It takes a `RoomRawQuery`:

```kotlin {title="NotesDao.kt"}
@RawQuery(observedEntities = [NoteRow::class])
fun observeRaw(query: RoomRawQuery): Flow<List<NoteRow>>
```

And a small builder that turns a filter object into one:

```kotlin {title="NoteFilter.kt"}
data class NoteFilter(
    val text: String = "",
    val pinnedOnly: Boolean = false,
    val newestFirst: Boolean = true,
)

fun NoteFilter.toQuery(): RoomRawQuery {
    val where = mutableListOf<String>()
    val args = mutableListOf<String>()
    if (text.isNotBlank()) {
        where += "title LIKE '%' || ? || '%'"
        args += text
    }
    if (pinnedOnly) where += "pinned = 1"
    val order = if (newestFirst) "DESC" else "ASC"
    val sql = buildString {
        append("SELECT * FROM notes")
        if (where.isNotEmpty()) append(" WHERE ").append(where.joinToString(" AND "))
        append(" ORDER BY updatedAt ").append(order)
    }
    return RoomRawQuery(sql) { statement ->
        args.forEachIndexed { index, value -> statement.bindText(index + 1, value) }
    }
}
```

Read the builder with the two halves in mind:

- The condition text (`title LIKE '%' || ? || '%'`, `pinned = 1`) and the direction (`DESC` or `ASC`, chosen from a `Boolean`) are all written in your code. A user cannot add to them.
- The search text goes through `statement.bindText`, which fills the `?`. A title like `x' OR '1'='1` is just text to look for.
- The sort column is fixed. If you let the user choose a sort column, map their choice to a column name from a list you wrote, and never copy their string into the SQL.

On Android only, the same function can take a `SupportSQLiteQuery` instead, and you build the query with `SimpleSQLiteQuery`, which carries the SQL and an array of arguments. This is not compiled:

```kotlin {title="Android only (not compiled)"}
@RawQuery(observedEntities = [NoteRow::class])
fun observeRaw(query: SupportSQLiteQuery): Flow<List<NoteRow>>

// Bad: the value is inside the SQL
val unsafe = SimpleSQLiteQuery("SELECT * FROM notes WHERE title = '$title'")

// Good: the value is an argument
val safe = SimpleSQLiteQuery("SELECT * FROM notes WHERE title = ?", arrayOf(title))
```

## When not to use it

| You give up | What it means |
|---|---|
| **Build-time checking** | A wrong table or column name fails when the query runs, possibly in front of a user, with a vague error |
| **A guarantee about the result** | Room maps the rows to your return type, and you are responsible for the columns matching |
| **Safety by default** | One string concatenation with user input is an injection |
| **Writes** | It is for reads. Use `@Insert`, `@Update`, `@Delete` or `@Query` to change data |

## Habits that keep it safe

- Prefer `@Query`. Use `@RawQuery` for the one function that needs it, and keep everything else checked.
- Build the SQL in one place, like the builder above, and nowhere else.
- Bind every value. Choose columns and directions from lists you wrote.
- Test every combination of the filter, since the compiler does not. (I did not write those tests here.)

## Room 3

I did not find `@RawQuery` on the Room 3 pages I read, so I cannot say here how it works there. `RoomRawQuery` does appear in one example, as a parameter type, on its async queries page. Check the current Room 3 reference before you rely on this part.

## What I checked, and what I did not

- **Checked against official pages:** the `RawQuery` and `RoomRawQuery` references, and the Room 3 pages for what they do and do not mention.
- **Compiled:** `observeRaw` and the filter builder in shared code, with Room 2.8.5 and KSP 2.3.15 on a desktop JVM project. Room accepted them.
- **Not compiled:** the plain `@Query` alternative, and the Android `SupportSQLiteQuery` code. **Not run:** every query. I did not test the builder against an injection string, so the safety above comes from how the pieces are put together, not from a test.

## What's Next?

That finishes Room itself. The next part leaves the database for the other side of the data layer, the network, and builds one type that absorbs whatever a network call does.

If you want to see another way to build the filter, I have shared my own query builder in this gist: [CustomQueryBuilder](https://gist.github.com/Eganathan/6692e2ea77fe51daf02f9e34a036f1b5).

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**  
💫 **[LinkedIn-Post for comments and feedbacks](https://www.linkedin.com/posts/eganathan_offlinefirstandroid-offlinefirst-android-activity-7294912159627546624-TG77?utm_source=share&utm_medium=member_desktop&rcm=ACoAABYcOpgBgvDfy-0uUjfX0HTNqzzLfKZQAQU)** 

🔖 [Previous Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-5/" >}})

🔖 [Next Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-7/" >}})
