---
date: '2026-12-17T08:48:00+05:30'
draft: true
title: 'Coding Anywhere: What Changes When the Agent Lives in Your Pocket'
categories: ["software-development", "AI"]
tags: ['software-development', 'ai', 'agents', 'muse', 'workflow', 'productivity']
description: 'Ideas rarely arrive at a desk. Notes on using Muse from my phone to turn a passing thought into issues, drafts and decisions in the repositories where the work already lives.'
---

Ideas rarely arrive at a desk.

They arrive while walking, while waiting, in the middle of a conversation, or just after using one of my own products and noticing what is wrong with it. Earlier, each such idea had to survive a journey: remember it, reach a laptop, open the right repository, find the right place, and only then write it down. Most ideas did not survive that journey. The ones that did often arrived thinner than they started.

That is the friction I have been trying to remove for a while. My Command Center, and then [Keel](/posts/software-development/keel-from-folder-of-markdown-to-a-workspace-agents-can-trust/), were built so that work has a place to live and an agent can pick it up with context. But the capture step still assumed a laptop.

Using Muse from my phone changed that part.

## A morning that would not have happened before

This is not a hypothetical workflow. On the morning I started writing this, from my phone, I:

- Asked how to improve [Dhanika](https://github.com/Eganathan/Dhanika-CMP), my Kotlin Multiplatform budget app, and got back a review grounded in the actual repository: its modules, its tests, its open issues, even a destructive-migration fallback I should remove before a release.
- Turned that into a set of GitHub issues, organised around one question: what solid features would make this product unique, rather than merely longer? Safe-to-spend forecasting, capturing a UPI message without typing, insights that explain instead of charting, privacy you can prove.
- Asked for an opinion on [eknath.dev](https://eknath.dev), and filed the suggestions as an issue in the landing-page repository.
- Did the same for Keel, and for [tools.eknath.dev](https://tools.eknath.dev), where the agent built one of my own link tools — a quadrant of effort against impact — to show me it could.
- Talked through Persona, an old idea of mine, until it sharpened from "an all-in-one life platform" into "a CRM for celebrities and high-net-worth busy individuals", and filed that as a todo in my Command Center repository.
- And then asked for this article to be drafted, in this repository, as a draft.

None of that needed a laptop. More importantly, none of it ended as a chat transcript I would have to mine later. Each conversation ended where the work lives: an issue, a todo, a draft.

## The interaction feels natural because the context is real

What surprised me is not that an agent can write an issue. It is that the conversation can stay a conversation.

I can ask a loose question — "Keel, do you have any opinion on that?" — and the answer comes back after reading the actual site. I can push back — "it already has llms.txt, does it not?" — and it checks, corrects itself, and we learn something together: if the agent misread my site, other models will too, and that is a design bug worth fixing. That became an issue as well.

This is different from prompting a model in a vacuum. The agent has my repositories, my projects, my preferences. It remembers that I want solid, unique features rather than a longer list. It knows Dhanika is privacy-first, so when I suggested syncing through Google Sheets, the conversation immediately went to client-side encryption and avoiding the OAuth permissions page altogether — the "trust me" screen that undoes a privacy-first product.

Context is what makes it feel less like issuing commands and more like thinking with someone who has read the codebase.

## Capture is the real product

I have come to believe capture is where every personal productivity system leaks.

We optimise the doing: faster editors, better agents, stronger models. But the idea that pops up away from the desk has a half-life of minutes. If capturing it costs opening a laptop, finding a repository and formatting an issue, we quietly decide it was not that important. Multiplied over months, that is a lot of lost direction.

When capture costs a sentence — spoken or typed, from the phone already in my hand — the economics flip. Ideas get sorted on the run: this one becomes an issue, that one becomes a draft, this other one is just a conversation that sharpens the next decision. The Command Center stops being a place I visit and becomes a place that is always within reach.

WhatsApp integration matters for the same reason. The best interface is the one already open. If an idea can be dropped into a chat I already use, and from there reach the right repository, the distance between "I should…" and "it is filed" nearly disappears.

## What this empowers, and what it does not

I do not think this replaces sitting down and building. The hard coding, the testing, the judgement about what to cut — that still happens at a desk, with tools like Claude Code, and it should.

What changes is everything around the building:

- **Direction gets captured at full strength**, while the idea is warm, instead of reconstructed later.
- **Reviews happen in the gaps** — a landing page, a product, a roadmap — because asking costs nothing.
- **The backlog stays honest**, because filing a good issue is no longer a chore I postpone.
- **Small decisions compound.** Each conversation leaves an artefact in a repository, so the next session, human or agent, starts from a better place.

That last point is the one I keep coming back to. My projects used to advance only when I was at the keyboard. Now they advance in the in-between moments too — not by writing code on a phone, but by making sure that when I do sit down, the thinking is already sorted, filed and waiting.

The laptop is still where I build. It is just no longer where ideas go to be remembered.

<!-- Notes to self before publishing:
- Add a screenshot or two: an issue created from the phone, the quadrant link.
- Mention how long the morning session actually took, and what it cost in approvals.
- Link the companion article on boxing AI tools by their edge.
-->
