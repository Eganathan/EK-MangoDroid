---
date: '2026-12-18T15:00:00+05:30'
draft: true
title: 'Sustainability as a Developer: Treat Everything as a Resource'
description: 'Servers, bandwidth, battery, app size, AI tokens and the time of the person using the app are all resources. How I decide what an app fetches, prefetches and keeps, with real numbers from building Dhanika.'
tags: ["Sustainability", "Performance", "Mobile", "Offline-first", "Kepty", "AI"]
categories: ["software-development"]
---

This article is about one habit: seeing everything an app uses as a resource, and spending it on purpose. The server's capacity, the network, the phone's battery and memory, the size of the app, the AI tokens we burn while building it, and above all the time of the person using it. You will end with a short checklist you can run against your own app. It is written for app developers, mobile and web, who have shipped something and now want it to cost less for everyone involved. The examples come from [Dhanika](https://projects.eknath.dev/projects/dhanika-cmp/), a budget app I build in Compose Multiplatform, measured this week.

## Everything is a resource

Every app spends things it does not own. The table below lists the ones I look at, who pays for each, and what waste looks like.

| Resource | Who pays | What waste looks like |
|---|---|---|
| The server | The service, and every other user sharing it | Asking for the same data again and again, or for data nobody will look at |
| The network | The person: mobile data, and waiting | Large first downloads, files that are downloaded again on every visit |
| The device | The person: battery, memory, a phone that gets warm | Work on the main thread, duplicate queries, an app the browser has to kill |
| App size | The person: storage, and the download before they can start | Libraries for one function, assets for every screen at once |
| AI tokens | The developer, and the planet's electricity | Reading whole files to change one line, running every test after every edit |
| The person's time | The person | Waiting, and tapping through five screens to find one thing |

The last row matters most, and every other row ends up in it.

## The server: ask only when something can have changed

A server is shared. When one client asks for the same list every time a screen opens, it takes capacity from everyone else, and the answer is almost always the same as last time.

The rule I follow: **a client asks the server only when its own copy can be out of date.** That needs a record of when the copy was fetched and whether anything has made it stale since. I wrote this down as the [Kepty Spec](https://qref.eknath.dev/specs/kepty/), a pattern for keeping a local copy you can trust: storage answers, the remote validates, and many screens asking for the same thing share one request.

Dhanika keeps its data in a Google Sheet that the person owns, through a small script on their own Google account. That script has Google's daily limits, and it belongs to one person, so every call counts. The app follows four rules:

- **A change is sent 5 seconds after the last one**, so ten quick entries become one call, not ten.
- **When the app opens with nothing waiting to be sent**, it asks the sheet "anything new?" at most once every 15 minutes. That question is one small call that compares a stamp. Before this rule, every switch back to the app asked again.
- **Sync now always asks.** The person decides when they want certainty.
- **Nothing else.** No polling, no timer in the background.

The device is the source of truth. The sheet holds a copy for the person's other devices, and is asked only when there is a reason.

## The lightest server is the one you don't run

The most resource-friendly server is one that doesn't exist. Dhanika has no server of its own and no accounts. Everything a person enters stays on their device. When they want a copy elsewhere, they choose where, and the app does not need me for either way:

- **A backup file.** One file with everything, saved wherever the person likes.
- **Their own Google Sheet, with their own code.** They copy a template sheet into their Google account. The small script that receives the data comes inside that copy, where they can open it, read every line, and deploy it themselves. It runs on their account, under their limits, and the data goes nowhere else.

This is what offline-first apps do gracefully. The app works fully on the device, and the network is used only to share or keep a copy, when there is something to send. Nobody waits for a server to show their own data, and no server is asked to serve data the device already has. I wrote about building an app this way in the [offline-first series](/posts/offline-first-series/upgrading-your-app-to-offline-first-with-room-part-1/).

This is a choice about resources as much as privacy. There is no database of mine to host, back up, secure and pay for, no servers sitting idle at night, and nothing to scale when more people join: each person brings their own few kilobytes of storage. The cost of keeping someone's data is paid once, by the one person who needs it, with tools they already have.

## Prefetch only what most people need

Prefetching means fetching data before the person asks for it, so it is there when they do. It makes an app feel instant, and it is also the easiest way to waste the server, the network and the battery on data nobody looks at.

I prefetch only when two things are true: **most people need it on most visits, and it is small.** Some examples:

- **Preferences and settings, in every app.** Almost every screen reads them, and they are tiny.
- **The newest emails, in an email app.** It is the first thing nearly everyone looks at.
- **The current month, in Dhanika.** The home screen shows it at once.

Everything else is fetched **when the person goes there.** Last year's transactions, a contact's full history, a report: these load when someone opens them, with a clear loading state, not on the chance that they might. A short wait on a screen someone chose to open is fine. A slow app start because it fetched everything is not.

## The person's time is the scarcest resource

On a phone, people use an app in short moments: in a queue, between two meetings. Every tap spent finding something is taken from that moment.

That is why I like a **global search** that reaches everything in the app from one place: screens, settings, records and actions. The person types what they want instead of remembering where it lives. In Zoho TeamInbox we built this as a semantic search, which matches what someone means, not only the exact words. It turns five taps through menus into one search.

<!-- TODO (owner): a sentence or two on what the TeamInbox search covers and what you learned building it, if you want to share it publicly. -->

Time is also lost to jank, the small stutter when a screen cannot draw its next frame in time. In Dhanika on the web, opening the form to add a transaction used to make about 7 trips to the database before the form appeared, while an animation ran on the same thread. The data was already in memory elsewhere in the app. Now the form starts from that memory in its first frame, with no queries.

## App size and the first load

Every byte of an app is downloaded by every person who installs it or opens it in a browser, before they can do anything.

Dhanika on the web is a Compose Multiplatform app compiled to WebAssembly. A first visit downloads about 5.6 MB: 7.4 MB of Skia, the engine that draws everything, 6.3 MB of the app itself, and 0.9 MB of SQLite, sent compressed. Here is what each change bought, measured with Lighthouse on its mobile settings:

| Change | What it did |
|---|---|
| Preload the WebAssembly in the page | The browser downloads the files side by side instead of one after another. Speed Index went from 9.3 s to 5.3 s; time to interactive from 27.9 s to 13.8 s. |
| A service worker that keeps the files on the device | The second visit downloads nothing it already has. In a local test the app opened in about 0.25 s, also with no connection. |
| Brotli compression instead of gzip (next) | Skia alone would go from 3.0 MB to 2.4 MB. GitHub Pages only sends gzip, so this needs a CDN in front. |

The cheapest byte is the one that is never sent again.

## The device: battery, memory and the main thread

A phone is not a server. Its memory is shared with everything else the person has open, and its battery is theirs.

Two lessons from this week:

- **Count the work, then cut the duplicates.** A small test that counted Dhanika's database queries found 15 when the app opens, and 5 of them were the same query asked by different screens. Saving a transaction cost only 4 to 6, so that was not where the stutter came from. Measuring first stopped me fixing the wrong thing.
- **A browser can close a page that uses too much memory.** On an iPhone, Safari does this without warning. A heavy web app is not only slow there: it can be closed. Drawing less, and keeping less in memory, is part of keeping it alive.

## AI tokens are a resource too

Building with an AI agent spends tokens, and tokens are computing time and electricity. The same rules apply:

- **Read only what the task needs.** Search for the function, then read those lines, not the whole file.
- **Don't repeat work that cannot have changed.** Running every test after every small edit spends tokens and time to learn nothing new. Run the tests the change can affect, and the full set before you publish.
- **Keep what you learned.** Notes in a tracker and a short memory file save the next session from working it all out again.

## Why I'm building tools like Kepty

Everything above is easy to agree with and easy to forget on a busy day. That is why I'm building small tools: each one writes a lesson down once, in a form that does the work for me, simple enough that using it is the easy path.

- **[Kepty](https://qref.eknath.dev/specs/kepty/)**, a spec today and a library I'm building now with Dhanika as its first user, is how an app keeps its data across memory, storage and a remote: one request where screens would have made many, no asking when nothing can have changed, and every answer saying how far it can be trusted. Written once, it stops each new app from fetching the same data again in its own slightly wrong way.
- **[Tools](https://tools.eknath.dev/)** are small single-page tools: a checklist, a chart, a QR code. They run in the browser, and the data after `#` in a link stays there, so there is no server behind them either.

Simple and elegant is not only about looks. Less code, fewer requests and fewer servers are also fewer things that use energy, break, and need my time to fix.

## A checklist for your app

Run your app against these questions. Each "no" is a resource being spent without a reason.

- [ ] Does your app need a server of yours at all, or could people keep their data on their device and in a place they own?
- [ ] Does the client ask the server only when its copy can be out of date?
- [ ] Do screens that need the same data share one request?
- [ ] Is everything you prefetch small, and needed by most people on most visits?
- [ ] Is everything else fetched when the person goes there, with a clear loading state?
- [ ] Can a person reach any screen, setting or record from one search?
- [ ] Is the second visit or start faster than the first, because files are kept on the device?
- [ ] Are your files compressed with the best method the platform supports?
- [ ] Have you counted the work a common action does, before you optimised it?
- [ ] Does your AI agent read and run only what the task needs?

## Related

- [Kepty Spec](https://qref.eknath.dev/specs/kepty/): the pattern behind "ask only when something can have changed".
- [Compose Multiplatform Release with GitHub Actions](/posts/cmp/cmp-release-github-actions/): how Dhanika is built for every platform from one tag.
- [web.dev: Fast load times](https://web.dev/explore/fast): Google's guides to measuring and cutting what a page downloads.
