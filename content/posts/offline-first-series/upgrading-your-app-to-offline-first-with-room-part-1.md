---
date: '2025-02-09T09:23:57+05:30'
lastmod: '2026-12-15T12:40:53+05:30'
draft: false
title: 'Upgrading Your App to Offline First With Room (#OF01)'
description: "What offline-first means, the choices you make before writing code (what the user can change offline, how data reaches the device, which local store), and the map of the whole series."
tags: ["Room","Android","Offline-First-App"]
aliases: ["/posts/upgrading-your-app-to-offline-first-with-room-part-1/"]
categories: ["Android","KMP"]
ShowToc: true
---

An app that asks the server for the same data every time a screen opens is slow, and it is useless on a bad connection. Making it **offline-first** fixes both, and it also means fewer requests for your server to answer.

This is the first part of a series that builds a complete data layer for an Android app, from the local database to the state a screen draws. This part has no code. It makes the choices that the later parts depend on. After reading it, you can say what offline-first means for your app, what your users may change without a connection, how data will reach the device, and where it will be stored.

**Use it** when your app shows server data and you want it to open fast and work without a connection. **Skip it** if your app has no server, or if all of its data is private to the device.

## Before You Begin

- You build Android apps in Kotlin.
- Your app, or the one you plan to build, fetches data from an API.

## A Quick Disclaimer

There are many ways to do offline-first. What I describe is **my approach**, and it fits my requirements. Another approach can be better for yours, so take these as suggestions, not rules. If you have feedback or a better way, I would like to hear it. I update these articles as I learn more.

## What offline-first means

The core idea is to **store the data fetched from the server on the device**, and to let the screens read from there. The user sees the data at once, and the app skips network requests until the data expires or something makes it stale.

The Android guidance on [offline-first apps](https://developer.android.com/topic/architecture/data-layer/offline-first) puts it the same way: the local data source is "the canonical source of truth" for the app. The screens read local data. The network is how the local data gets updated.

If your app already keeps a copy of what it fetches, and reads from it, it is offline-first. If it does not, this series shows how to make it so.

## Decision 1: What can the user change without a connection?

This is the choice with the most consequences, because it decides how hard everything else is. There are three common answers.

| Mode | The user can | The risk | Best for |
|---|---|---|---|
| **Fully offline** | Create, read, update and delete without a connection, and sync later | A user forgets to sync on one device, opens another, and thinks the data is lost. Conflicts between devices are hard | Apps with one user on one device, where the loss of data after a lost device is a trade-off you accept |
| **Partial offline** | Read offline. Change data only online | Offline, the user can look but not edit | Most apps, simple or complex, with one or many users and devices |
| **Hybrid** | Read offline. Change some data offline (a profile, personal notes) and the rest only online | Every kind of data needs its own rule | Apps that allow only one device per login, where only that user is affected by a mistake |

I use **partial offline** and suggest it for most apps. Data is always complete and consistent on the server, so several devices cannot disagree. There is almost no chance of losing data, and the code is much simpler. The series builds this mode.

The Android page describes the writes side with its own names: online-only writes, queued writes and lazy writes. Partial offline is the online-only one. The fully offline and hybrid modes need the other two, which are a larger topic that comes near the end of this series.

## Decision 2: How does data get from the server to the device?

| Strategy | What it means | The cost |
|---|---|---|
| **On demand** (pull-based) | Fetch data when the user needs it. It is invalid once it expires or is deleted | Light, and fetches only what is relevant |
| **Clone** (push-based) | The local database mirrors the server. The server sends a flag when something changed, and the app updates | Heavy: it may download data nobody opens |
| **Hybrid** | On demand, plus loading a few things the user will need next | A little more to design |

The Android page calls these pull-based, push-based and hybrid synchronization. I use **on demand**, with a small hybrid part: some data the user will need on the next screen is loaded early. After that everything is on demand, driven by the user. Data that a push message marks as stale is easy to add to this design, and the series shows how.

## Decision 3: Which local store?

I use Google's **Room**, a layer over SQLite. These are my reasons:

- It checks your SQL queries at compile time, so many mistakes never reach a device.
- It works with Kotlin data classes, coroutines and `Flow`.
- It has less boilerplate than raw SQLite, and has built-in support for migrations and for paging.
- It is not only for Android: since version 2.7 it is a Kotlin Multiplatform library. Its release notes list Android, iOS, desktop JVM and native Mac and Linux.

Other local stores exist and can work. The repository layer in a later part does not depend on Room, so what you learn there carries over.

## What we are building

A data layer is a set of layers, each with one job. This is the picture the series fills in, from the bottom up:

{{< tool name="diagram" title="The layers of the data layer" direction="lr" >}}
Screen -> State handler: draws one state
State handler -> Repository: asks for data
Repository -> Room database: reads and stores
Repository -> Remote service: fetches and sends
{{< /tool >}}

The screen draws a state. A state handler turns what the repository knows into that state. The repository owns the data and decides where an answer comes from. Room keeps the copy, and the remote service is where the data comes from. The parts of the series follow it in the same order.

## Where the series is going

The series has three phases. First the normal flow: the local database, the network, and a plain repository. Second a repository layer that stops the bugs the plain one cannot, with the state handlers for the screen above it. Third the complicated cases, where that layer earns its keep.

| Phase | Part | What you build |
|---|---|---|
| 1. The normal flow | 1 | This part: the choices |
| | 2 | Set up Room |
| | 3 | Room's three components and the database |
| | 4 | Entities |
| | 5 | DAOs |
| | 6 | Raw queries |
| | 7 | `ApiResponse<T>`: one type that absorbs every network result |
| | 8 | A plain repository: network, Room and `Flow` |
| 2. Kepty and the layers above it | 9 | A repository layer that works for most apps |
| | 10 | ContentState handlers: Loading, Empty, Error and Content |
| | 11 | Form state handlers |
| 3. The complicated cases | 12 | Lists and paging |
| | 13 | Accounts, sessions and sign-out |
| | 14 | Writes and sync |
| | 15 | Testing the layer as tables |

The order can change as I write, but the destination does not. Parts 2 to 6 are Room and can be read on their own. From Part 7 on, the parts build on each other.

## What I checked, and what I did not

- **Checked:** the terms for writes and sync, and the "canonical source of truth" wording, against the Android offline-first page. The platforms Room supports, against the Room release notes.
- **Not checked:** the claims about the cost and speed gains. They depend on your app and your server.

## What's Next?

The next part sets up Room: the dependencies, the plugins and the schema folder, for the current versions.

## **Final Thoughts**  

This is my journey in **building an offline-first app**. I’d love to hear your feedback, suggestions, or questions!  

Feel free to connect with me on:  
📩 **[Email](mailto:mail@eknath.dev)**      
🌍 **[Website](https://eknath.dev)**        
💫 **[LinkedIn-Post for comments and feedbacks](https://www.linkedin.com/posts/eganathan_offlinefirstandroid-offlinefirst-android-activity-7294912159627546624-TG77?utm_source=share&utm_medium=member_desktop&rcm=ACoAABYcOpgBgvDfy-0uUjfX0HTNqzzLfKZQAQU)**


🔖 [Next Article in this Series]({{< relref "/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-2/" >}})
