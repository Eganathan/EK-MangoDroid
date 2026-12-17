---
date: '2025-02-22T11:23:17+05:30'
lastmod: '2026-12-15T13:03:52+05:30'
draft: false
title: 'Room: The Entity, the DAO and the Database (#OF03)'
description: "The three pieces Room generates code from, with a small notes example, and how to create the database on Android and in shared Kotlin Multiplatform code."
tags: ["Room","Android","Offline-First-App","KMP"]
aliases: ["/posts/upgrading-your-app-to-offline-first-with-room-part-3/"]
categories: ["Android","KMP"]
ShowToc: true
---

In the [previous part]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-2/" >}}) Room was added to the project. Room generates its code from three kinds of class: the **entity**, the **DAO** and the **database**. After reading, you can write all three for a small notes app, create the database on Android and in shared code, and read and write a note.

From here on the series uses one running example, a notes app, so each part builds on the last.

**Use it** the first time you use Room, or to refresh the basics. Entities and DAOs each get a full part after this one.

## Before You Begin

- Room is set up, in Track A (an Android app) or Track B (a shared KMP module) of Part 2.
- You know Kotlin coroutines and `Flow` at the level of "a `suspend` function runs once, a `Flow` keeps emitting".

## The three pieces

| Piece | What it is | What Room does with it |
|---|---|---|
| **Entity** | A class that describes one table. Each instance is one row | Creates the table from it |
| **DAO** (Data Access Object) | An interface that lists the questions you ask the database | Writes the code behind each function, and checks your SQL |
| **Database** | A class that names the entities, the version and the DAOs | Creates the database, and gives you the DAOs |

## The entity

A class marked `@Entity` is a table. The note below has an id, a title and a body.

```kotlin {title="NoteRow.kt"}
@Entity
data class NoteRow(
    @PrimaryKey val id: String,
    val title: String,
    val body: String,
)
```

Things to know, from the `Entity` and `PrimaryKey` reference pages:

- Every entity needs at least one `@PrimaryKey` field, or a list of them in `@Entity(primaryKeys = ...)`. The key must be unique, since it is how a row is identified.
- Without a `tableName`, the table is named after the class. The next part customizes names.
- For a `Long` or `Int` key with `autoGenerate = true`, Room treats `0` as "not set" when you insert, and makes the next number. This note uses a `String` key, because in an offline-first app most rows come from the server, which already gave them an id. Use an auto-generated key only for rows that start on the device.

A good habit: keep entities simple, one kind of data each, and put no logic in them.

## The DAO

A **DAO** is where you list every way the app reads and writes a table. It is an interface, or an abstract class. You write the functions and annotations, and Room writes the code.

```kotlin {title="NotesDao.kt"}
@Dao
interface NotesDao {
    @Query("SELECT * FROM NoteRow ORDER BY title")
    fun observeAll(): Flow<List<NoteRow>>

    @Query("SELECT * FROM NoteRow WHERE id = :id")
    suspend fun find(id: String): NoteRow?

    @Upsert
    suspend fun upsert(note: NoteRow)

    @Delete
    suspend fun delete(note: NoteRow)
}
```

What each function does:

- `observeAll` returns a `Flow`. It emits the current list, then emits again whenever the data in the table changes. A screen that collects it stays up to date by itself.
- `find` returns one note, or `null`. It is `suspend`, so it runs once and does not block the main thread.
- `upsert` inserts the note, or updates it if the primary key already exists. The DAO part covers it in detail.
- `delete` removes the row that matches the note's primary key.

Room's docs say it does not allow database access on the main thread. The way to meet that is the one above: one-off work in `suspend` functions, and changing data as a `Flow`. Their [async queries page](https://developer.android.com/training/data-storage/room/async-queries) also notes that an observable query runs again whenever any row in its table is updated, not only the rows it returned.

The same tables-and-queries idea holds for several DAOs: one DAO per table is a tidy way to start. Complex cases (raw queries, relations) come in later parts.

## The database

The database class lists the entities, the version number and the DAOs you want to reach.

In Track A, an Android app, it is this (I did not compile this form; the Room reference describes the `@Database` options):

```kotlin {title="NotesDatabase.kt (Android, not compiled)"}
@Database(
    entities = [NoteRow::class],
    version = 1,
)
abstract class NotesDatabase : RoomDatabase() {
    abstract fun notes(): NotesDao
}
```

In Track B, a shared module, it also needs the constructor declaration from Part 2:

```kotlin {title="commonMain/NotesDatabase.kt"}
@Database(entities = [NoteRow::class], version = 1)
@ConstructedBy(NotesDatabaseConstructor::class)
abstract class NotesDatabase : RoomDatabase() {
    abstract fun notes(): NotesDao
}

// The Room compiler generates the actual implementation.
@Suppress("KotlinNoActualForExpect")
expect object NotesDatabaseConstructor : RoomDatabaseConstructor<NotesDatabase> {
    override fun initialize(): NotesDatabase
}
```

What to know about it:

- `entities` is every table. A class missing from the list is not a table.
- **`version`** starts at 1. Raise it when you change the tables. Room then needs a migration, or it refuses to open the old database. Migrations have their own part.
- `exportSchema` is `true` by default, and the Room Gradle plugin writes the schema to the folder from Part 2. Auto-migrations need it to be `true`.
- An app can have several databases, and each is its own class.

## Creating the database

**On Android**, you build it with a `Context`, a name and the class. Do it once, and keep the result:

```kotlin {title="MainActivity.kt (Android, not compiled)"}
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val database = Room.databaseBuilder(
            applicationContext,
            NotesDatabase::class.java,
            "notes.db",
        ).build()
        val notes = database.notes()

        // ... give `notes` to the rest of the app
    }
}
```

**In shared code**, use the builder function for each platform and the common finishing function from Part 2:

```kotlin {title="Anywhere in shared code (not compiled)"}
val database = createDatabase(getDatabaseBuilder(/* platform arguments */))
val notes = database.notes()
```

My rules for either path: create **one** instance for the whole app, and hand it out through your dependency injection or a single holder.

## Using it

A first read and write looks like this:

```kotlin {title="Using the DAO (not compiled)"}
scope.launch {
    notes.upsert(NoteRow(id = "n1", title = "Groceries", body = "Milk, eggs"))
    notes.observeAll().collect { list ->
        println(list.map { it.title })   // ["Groceries"], then again after any change
    }
}
```

## What Room wrote for you

You wrote an interface with annotations. At build time, KSP runs Room's compiler, and it generates the classes behind them: an implementation of the DAO and of the database. Since Room 2.7.0 the generated code is Kotlin. You do not edit it, but it is worth reading once to see what you did not have to write. The DAO part shows one.

## Room 3

In Room 3 these three pieces are the same idea. The annotations live in `androidx.room3` packages and the artifacts are `room3-*` (see Part 2's table). Read its Android training page for the exact imports.

## What I checked, and what I did not

- **Checked against official pages:** the `Entity`, `PrimaryKey`, `Dao`, `Database` and `RoomDatabase` references, and the async queries page.
- **Compiled:** the entity, the DAO and the shared-code database class, with Room 2.8.5 and KSP 2.3.15 on a desktop JVM project. Room accepted them and generated the code.
- **Not compiled or run:** the Android database class, the Android builder, and the usage snippets. I did not run any database operation.

## What's Next?

The next part takes the entity much further: names, indexes, unique columns, foreign keys, embedded objects and type converters.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)** 
💫 **[LinkedIn-Post for comments and feedbacks](https://www.linkedin.com/posts/eganathan_offlinefirstandroid-offlinefirst-android-activity-7294912159627546624-TG77?utm_source=share&utm_medium=member_desktop&rcm=ACoAABYcOpgBgvDfy-0uUjfX0HTNqzzLfKZQAQU)** 

🔖 [Previous Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-2/" >}})

🔖 [Next Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-4/" >}})
