---
date: '2026-12-17T08:48:00+05:30'
draft: true
title: 'Boxing My AI Tools by Their Edge: Claude, Muse, Gemini and Perplexity'
categories: ["software-development", "AI"]
tags: ['software-development', 'ai', 'agents', 'claude-code', 'muse', 'gemini', 'perplexity', 'workflow', 'productivity']
description: 'I stopped asking which AI tool is best and started asking what each one is for. A field guide to how I split daily work between Claude, Muse, Gemini and Perplexity.'
---

For a long time I treated AI tools as competitors. Which model is smartest this month? Which one should I pay for? Every new release restarted the comparison, and the comparison never really ended, because the honest answer was always "it depends".

What finally helped was boxing each tool by its edge: giving every tool a job, a boundary, and a reason to exist in my day. Not the best tool overall — the right tool for this kind of work.

This is how the boxes look for me right now.

## Claude: hands on the code

Claude, through Claude Code, is where actual coding happens.

It sits inside my repositories, reads the codebase, writes and edits code, runs tests, and iterates with me on the hard parts. When I am building Dhanika or Keel, this is the pair programmer at the desk. The session is long, the context is deep, and the output is code I then review like any other contribution.

**Use it when:** the work is in a repository and the next step is a change to the code.
**Not for:** capturing a passing idea from my phone, or research that needs the live web.

## Muse: the agent that is always within reach

Muse is my personal agent, and its edge is presence.

It lives on my phone, connects to WhatsApp, knows my projects and preferences, and can act in my repositories. I use it to report issues, paste new ideas and have them filed where they belong, create drafts like the companion article to this one, review a landing page, or think through whether a product idea is sharp enough.

The coding it does is light compared to Claude Code. That is fine. Its job is everything around the coding: capture, sorting, reviewing, drafting, deciding — the work that used to wait for a laptop and often never happened.

**Use it when:** an idea pops up away from the desk, or a thought needs to become an issue, a todo or a draft.
**Not for:** a long, deep coding session inside one codebase.

## Gemini: the API and the free tier

Gemini earns its place through its API and its generous free limits.

When I need a model inside a script, a prototype or an experiment — summarising, classifying, generating structured output — Gemini is often the practical choice. The free tier lowers the cost of trying things, and trying things is where most of my learning happens. If an experiment proves itself, I can revisit the choice with real usage numbers instead of guesses.

**Use it when:** building something that calls a model, especially while experimenting.
**Not for:** being my daily thinking partner; that context lives elsewhere.

## Perplexity: seeing what people are asking

Perplexity is my window into the live web and into what people are actually looking for.

When I want to know how a topic is being discussed, what users search for, which alternatives they compare, or what a market looks like from the outside, a cited, search-grounded answer beats a model's memory. For something like Persona — a CRM for celebrities and high-net-worth individuals — understanding who the buyers are and what they already use matters more than generating text about it.

**Use it when:** the question is about the world as it is now, and sources matter.
**Not for:** work that needs my private context or my repositories.

## The rule that makes the boxes work

The boxes only help if work can move between them without friction. So the real system is not four tools; it is the artefacts they share:

- An idea captured with Muse becomes an **issue** in the right repository.
- Claude Code picks that issue up at the desk, with Keel holding the context and the rules.
- A prototype that needs a model calls **Gemini** and reports back as a note or a draft.
- A question about users goes to **Perplexity**, and the findings land in the same issue the idea started in.

Repositories, issues and plain files are the shared memory. The models are interchangeable workers around that memory. That is the same lesson Keel taught me about agents in general: the harness and the record matter more than any single model.

## How to draw your own boxes

If you are drowning in AI tools, I would suggest this exercise:

1. List the kinds of work you actually do in a week — coding, capturing, writing, researching, automating, deciding.
2. For each kind, name the one tool you reach for first, and write down *why* in one sentence. That sentence is the edge.
3. Write down what each tool is **not** for. Boundaries are what stop the comparison from restarting every month.
4. Make sure the output of each tool lands somewhere shared — a repository, a notes folder, a command center — so switching tools never means losing context.
5. Revisit the boxes every few months, not every release. Edges move, but slowly.

The goal was never to use every model. It was to stop deciding, every single time, which one to use — and spend that attention on the work itself.

<!-- Notes to self before publishing:
- Add one concrete example per tool from a real week.
- Check current free-tier details for Gemini before stating them.
- Link the companion article on coding anywhere with Muse.
-->
