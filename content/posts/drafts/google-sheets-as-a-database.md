---
date: '2026-12-20T09:10:00+05:30'
draft: true
title: 'Google Sheets as a Database: A Living Field Guide'
categories: ["software-development", "architecture"]
tags: ['google-sheets', 'apps-script', 'backend', 'privacy', 'dhanika', 'hopper', 'bring-your-own-cloud']
description: 'How I use Google Sheets plus Apps Script as a borrowed backend: quotas, limits, cleanup, and the patterns that keep it safe. A living document, updated as I learn.'
---

> **Living document.** I keep coming back to Google Sheets plus Apps Script as a
> database. This post is where I collect what I learn: quotas, limits, cleanup
> processes, and the patterns that work. Last updated 2026-12-20.

## Why Sheets as a database at all?

Because the backend is borrowed and the data is owned. Everyone already has a
Google account. There is no server for me to run, no database bill, no
permissions page asking users to trust my app with their account. The user
copies a template Sheet, deploys an Apps Script web app as themselves, and
pastes the deployment URL plus a secret token into the app.

I use this pattern in Hopper (short links kept in a Sheet) and I am designing
it into Dhanika (realtime backup sync across devices, encrypted client-side,
so the Sheet only ever holds ciphertext).

## The quota question

The obvious worry: will we cross Google's limits?

The key fact is that **Apps Script quotas are per user**. Consumer accounts
get 20,000 URL Fetch calls a day and 90 minutes of trigger runtime a day;
Google Workspace accounts get 100,000 calls and 6 hours. Every execution is
capped at 6 minutes on all account types.
(Source: Google's Apps Script quotas page.)

That changes the scaling story completely. In a bring-your-own design, each
user runs their own script under their own quota. A user syncing every minute
makes about 1,440 calls a day against their own 20,000. Ten thousand users do
not share a ceiling; each person brings their own Google. The architecture
scales by distributing quota to users, the opposite of a central backend
where success is what kills you.

The one shape where limits do bind is a single account serving everyone, like
my own Hopper instance. There the answer is keeping the hot path off Apps
Script entirely: redirects happen on the static site, and the script only
handles rare writes.

## Patterns that keep it safe

- **Append-only log, not a mutable table.** Rows are events: record id,
  device id, timestamp, tombstone, payload. Conflicts and deletes become
  data, not corruption.
- **Encrypt before upload.** If the Sheet holds ciphertext, a leaked Sheet
  leaks nothing readable.
- **Batch writes.** Never write row by row in a loop; build the array, write
  once.
- **Poll with backoff.** Sync on change where possible, not on a fixed timer.
- **Cache hot reads** with CacheService.
- **Lock around writes** with LockService, so simultaneous writers cannot
  corrupt rows or collide on ids.
- **Secrets in Script Properties**, validated server-side in the script,
  never shipped in page JavaScript.
- **Quota errors are pauses, not data loss.** The local database stays the
  source of truth; sync retries later.

## Keeping it limited: cleanup and compaction

An append-only log grows forever unless something compacts it. The cleanup
process I am designing:

- Periodically fold superseded rows: keep the latest event per record id,
  drop older ones past a retention window.
- Tombstones are kept longer than updates, so a device that was offline for
  weeks still learns about deletes.
- Compaction runs as a time-based trigger in the user's own script, inside
  their quota, in small batches that respect the 6-minute execution cap.
- A hard row ceiling with a warning surfaced in the app before it is reached,
  so growth is a managed event, not a surprise failure.

## What I still want to learn

- Real latency numbers for Apps Script web app calls from mobile networks.
- How the Sheets cell limits (10 million cells) interact with long-lived
  append-only logs in practice.
- The cleanest self-host setup flow: template Sheet, one-click deploy,
  token generation, and how to explain Google's "anyone with the link"
  wording without scaring people.
- When to graduate: the point where PocketBase or a real backend honestly
  beats the borrowed one.

<!-- Notes to self before publishing:
- Add Hopper as a worked example with real numbers.
- Add the Dhanika sync design once implemented.
- Date-stamp every update; this is a living document.
-->
