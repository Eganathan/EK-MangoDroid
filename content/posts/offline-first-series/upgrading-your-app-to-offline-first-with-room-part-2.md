---
date: '2025-02-10T10:02:29+05:30'
lastmod: '2026-12-15T13:03:09+05:30'
draft: false
title: 'Setting Up Room: Android and Kotlin Multiplatform (#OF02)'
description: "Add Room to an Android app, or to a shared Kotlin Multiplatform module that serves Android, iOS and desktop, with the current versions and what each line does."
tags: ["Room","Android","Offline-First-App","KMP"]
aliases: ["/posts/upgrading-your-app-to-offline-first-with-room-part-2/"]
categories: ["Android","KMP"]
ShowToc: true
---

[Part 1]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-1/" >}}) chose Room as the local store. This part adds it to a project. After reading, you can set up Room 2.8.5 in an Android app, or in a shared Kotlin Multiplatform (KMP) module that Android, iOS and desktop apps (including Compose Multiplatform apps) all use. You will know what each line of the setup does, so you can fix it when a version moves.

**Use it** when you are adding Room to a project. **Skip it** if Room is already in your build and generating code.

## Before You Begin

- A project that builds. Room needs these minimums, from its release notes: **Kotlin 2.0** (the 2.7.0 notes), **Android Gradle Plugin 8.4** for the Room Gradle plugin (2.8.0), and **minSdk 23** (2.8.0).
- The KSP version below needs **Gradle 8.13+**, **Kotlin Gradle plugin 2.2.10+** and, from KSP 2.3.12, **Android Gradle Plugin 8.12+**, according to the KSP release notes.
- Decide your track:

| Track | Use it when | Where Room lives |
|---|---|---|
| **A. Android app** | One Android app | The app module |
| **B. KMP and Compose Multiplatform** | Android plus iOS and/or desktop, sharing the data layer | A shared module, in `commonMain` |

The rest of the series writes entities, DAOs and the database in shared code, so Track B is where you end up if you want one data layer for every platform. Track A is the same code in an Android module, and every later part says where the two differ.

## The versions, checked on 15 December 2026

| Piece | Version | Where I read it |
|---|---|---|
| Room | 2.8.5 (9 September 2026) | The [Room release page](https://developer.android.com/jetpack/androidx/releases/room), Stable column |
| KSP | 2.3.15 | The [KSP releases](https://github.com/google/ksp/releases) page, marked Latest |
| Room, KMP guide example | `androidx.sqlite:sqlite-bundled` 2.7.1 | The [Room KMP guide](https://developer.android.com/kotlin/multiplatform/room) |

KSP versions changed shape. Older guides use `2.0.21-1.0.27`, the Kotlin version and a KSP version joined. The current KSP pages use a plain version such as `2.3.15`. Check KSP's release notes for the Kotlin versions a release works with, and check both pages again before you copy these numbers.

## What each piece does

Room is several pieces that work together. Knowing which does what makes build errors easier to read.

| Piece | What it does |
|---|---|
| `room-runtime` | The library your app runs: the database, the DAOs' base classes, the transactions |
| `room-compiler` | Reads your annotations at build time and **generates** the code behind your DAOs and database. It also checks your SQL |
| **KSP** (Kotlin Symbol Processing) | The tool that runs the Room compiler on your Kotlin code |
| **Room Gradle plugin** | Tells the compiler where to write the schema files, so the build stays reproducible |
| **Schema directory** | A folder in your project where Room exports a JSON description of every database version. You commit it. It is how auto-migrations and migration tests know what each version looked like |

Since Room 2.7.0 the generated code is Kotlin and not Java, by default (`room.generateKotlin`, default `true` as of 2.7.0, requires KSP).

## Track A: an Android app

### 1. Repositories

Room is on Google's Maven repository. Make sure `google()` and `mavenCentral()` are in your repositories. A new Android project already has them.

### 2. Plugins

In the top-level `build.gradle.kts`, declare the two plugins without applying them:

```kotlin {title="build.gradle.kts (project)"}
plugins {
    id("androidx.room") version "2.8.5" apply false
    id("com.google.devtools.ksp") version "2.3.15" apply false
}
```

In the app module's `build.gradle.kts`, apply them:

```kotlin {title="app/build.gradle.kts"}
plugins {
    id("androidx.room")
    id("com.google.devtools.ksp")
}
```

### 3. Dependencies

```kotlin {title="app/build.gradle.kts"}
dependencies {
    val roomVersion = "2.8.5"

    implementation("androidx.room:room-runtime:$roomVersion")
    ksp("androidx.room:room-compiler:$roomVersion")
}
```

Two lines are all a Kotlin project needs. The Room release page lists a few optional artifacts:

| Artifact | Add it when |
|---|---|
| `room-paging` | You return a Paging 3 `PagingSource` from a DAO |
| `room-testing` | You want Room's test helpers, for example for migrations |
| `room-rxjava2`, `room-rxjava3`, `room-guava` | You use RxJava or Guava |
| `room-ktx` | You do not need it. The 2.7.0-alpha01 release note says it was merged into `room-runtime` and the artifact is now empty, although the dependency list on the release page still shows it as optional |

### 4. The schema directory

Inside the `android` block of the app module:

```kotlin {title="app/build.gradle.kts"}
android {
    // ...
    room {
        schemaDirectory("$projectDir/schemas")
    }
}
```

The Room release page says setting a `schemaDirectory` is **required** when you use the Room Gradle plugin, and that the files should be checked into your repository for validation and auto-migrations.

### 5. Build

Sync Gradle and run `./gradlew build`. When the build has seen a `@Database` class (the next part adds one), the generated code appears under the module's `build/generated/ksp` folder.

## Track B: Kotlin Multiplatform and Compose Multiplatform

Compose Multiplatform is the UI. Room does not care about it: Room goes in the shared module that both the Compose UI and your other code depend on. The shared module has `commonMain` for code every platform uses, and one source set per platform for what differs.

### 1. Plugins and dependencies

This is the setup for the shared module. The Room version is 2.8.5. The Android target block depends on your Android Gradle Plugin version, so follow the Android Kotlin Multiplatform setup for that part, and keep the rest as it is.

```kotlin {title="shared/build.gradle.kts"}
plugins {
    kotlin("multiplatform")
    id("com.google.devtools.ksp")
    id("androidx.room")
    // plus the Android library plugin your AGP version uses for the Android target
}

kotlin {
    // androidTarget(), as your AGP version requires
    iosArm64()
    iosSimulatorArm64()
    iosX64()
    jvm("desktop")

    sourceSets {
        commonMain.dependencies {
            implementation("androidx.room:room-runtime:2.8.5")
            implementation("androidx.sqlite:sqlite-bundled:2.7.1")
        }
    }
}

dependencies {
    // One for every target you build. Names follow the targets.
    add("kspAndroid", "androidx.room:room-compiler:2.8.5")
    add("kspIosArm64", "androidx.room:room-compiler:2.8.5")
    add("kspIosSimulatorArm64", "androidx.room:room-compiler:2.8.5")
    add("kspIosX64", "androidx.room:room-compiler:2.8.5")
    add("kspDesktop", "androidx.room:room-compiler:2.8.5")
}

room {
    schemaDirectory("$projectDir/schemas")
}
```

Three things differ from Track A:

- **KSP is configured per target.** The KMP guide says to add the compiler to every target your app uses. The KSP 2.3.10 release notes deprecate the plain `ksp(...)` configuration in KMP projects in favour of target-specific ones.
- **The `room` block is at the top level**, as the KMP guide shows it, not inside an `android` block.
- **A SQLite driver.** Room on KMP talks to SQLite through a driver. `BundledSQLiteDriver` is the one the guide recommends: it includes SQLite compiled from source, so every platform runs the same SQLite. The guide also names `AndroidSQLiteDriver` and `NativeSQLiteDriver` for iOS, which needs `-lsqlite3` linked.

If you use Kotlin 1.9.x, the guide says you must add `kotlin.native.disableCompilerDaemon = true` to `gradle.properties` for Room's KSP processor to work.

### 2. The database constructor

In shared code, a `@Database` class needs a constructor that Room generates for each platform. You declare it with an `expect object`, and Room's compiler writes the `actual`s. The next part explains the database class. This is its shape:

```kotlin {title="commonMain/Database.kt"}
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

### 3. One builder per platform

Only the builder differs by platform, because it needs a file path. These are from the Room KMP guide (the guide shows them for Room 3; I did not compile these with Room 2.8.5):

```kotlin {title="androidMain/Database.android.kt"}
fun getDatabaseBuilder(context: Context): RoomDatabase.Builder<NotesDatabase> {
    val appContext = context.applicationContext
    val dbFile = appContext.getDatabasePath("notes.db")
    return Room.databaseBuilder<NotesDatabase>(
        context = appContext,
        name = dbFile.absolutePath,
    )
}
```

```kotlin {title="iosMain/Database.ios.kt"}
fun getDatabaseBuilder(): RoomDatabase.Builder<NotesDatabase> {
    val dbFilePath = documentDirectory() + "/notes.db"
    return Room.databaseBuilder<NotesDatabase>(name = dbFilePath)
}

@OptIn(ExperimentalForeignApi::class)
private fun documentDirectory(): String {
    val documentDirectory = NSFileManager.defaultManager.URLForDirectory(
        directory = NSDocumentDirectory,
        inDomain = NSUserDomainMask,
        appropriateForURL = null,
        create = false,
        error = null,
    )
    return requireNotNull(documentDirectory?.path)
}
```

```kotlin {title="desktopMain/Database.desktop.kt"}
fun getDatabaseBuilder(): RoomDatabase.Builder<NotesDatabase> {
    val dbFile = File(System.getProperty("java.io.tmpdir"), "notes.db")
    return Room.databaseBuilder<NotesDatabase>(name = dbFile.absolutePath)
}
```

The guide's desktop example puts the file in the temporary folder. Use a proper application data folder for a real app. Then, in common code, finish the builder the same way for every platform:

```kotlin {title="commonMain/Database.kt"}
fun createDatabase(builder: RoomDatabase.Builder<NotesDatabase>): NotesDatabase =
    builder
        .setDriver(BundledSQLiteDriver())
        .setQueryCoroutineContext(Dispatchers.IO)
        .build()
```

### What is different in shared code

The KMP guide lists what does not work, so you know before you write code that needs it:

- On platforms other than Android, **DAO functions must be `suspend`** (or return a `Flow`).
- **`LiveData` is not available** in KMP. Use `Flow`.
- `setQueryCallback`, `setAutoCloseTimeout`, the `createFrom*` prepackaged-database functions, and `enableMultiInstanceInvalidation` are not supported in KMP.

## Room 3

The official Room pages now describe a new line, **Room 3**, with its own coordinates: `androidx.room3:room3-runtime` and `androidx.room3:room3-compiler`. The Android training page uses version 3.0.3 in its setup snippet, and the KMP guide uses 3.1.0-alpha04. Neither says in words whether Room 3 is stable, and I could not confirm it, so this series teaches Room 2.8.5 and marks where Room 3 differs. From those pages:

| | Room 2.8.5 | Room 3 |
|---|---|---|
| Artifacts | `androidx.room:room-runtime`, `room-compiler` | `androidx.room3:room3-runtime`, `room3-compiler` |
| Annotation processing | KSP (KAPT remains an alternative for Java) | KSP only: "Room 3.0 requires KSP" |
| Gradle plugin | `androidx.room` | `androidx.room3` |
| `room-ktx` | Not needed since 2.7.0 | Not listed |
| Type converter annotation | `@TypeConverter` | `@ColumnTypeConverter` |
| Migrations | `migrate(db: SupportSQLiteDatabase)`, or `migrate(connection: SQLiteConnection)` since 2.7.0 | `suspend fun migrate(connection: SQLiteConnection)` |
| Android `Cursor` and `SupportSQLiteDatabase` | Supported | Not supported by default. The `room3-sqlite-wrapper` artifact is the way over |

The Room 3 pages disagree on how the schema block is written: the KMP guide uses `room { }` and the migration page uses `room3 { }`. Check the page for the version you use.

## What I checked, and what I did not

- **Checked against official pages:** the dependency block, the plugin and `schemaDirectory` placement for Android (Room release page); the KMP Gradle setup, the database constructor, the platform builders and the list of KMP limits (Room KMP guide); KSP's version scheme and minimums (KSP releases page); Room 3 coordinates and the differences in the table (Room training and KMP pages).
- **Compiled:** the database class, with Room 2.8.5, KSP 2.3.15 and Kotlin 2.4.10, in a throwaway desktop JVM project. Nothing else here was compiled.
- **Not compiled or run:** the Android target, the iOS target and any app build. The platform builders above are from the guide. The Android Gradle target block depends on your AGP version, and I did not try one.

## What's Next?

The next part covers the three pieces Room generates code from: the entity, the DAO and the database. It also shows how to create the database in Android and in shared code.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**  
🌍 **[Website](https://eknath.dev)**       
💫 **[LinkedIn-Post for comments and feedbacks](https://www.linkedin.com/posts/eganathan_offlinefirstandroid-offlinefirst-android-activity-7294912159627546624-TG77?utm_source=share&utm_medium=member_desktop&rcm=ACoAABYcOpgBgvDfy-0uUjfX0HTNqzzLfKZQAQU)** 

🔖 [Previous Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-1/" >}})

🔖 [Next Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-3/" >}})
