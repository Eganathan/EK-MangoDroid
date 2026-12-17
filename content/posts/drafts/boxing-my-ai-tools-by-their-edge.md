---
date: '2026-12-17T08:48:00+05:30'
draft: true
title: 'Boxing My AI Tools by Their Edge: Claude, Muse, Gemini and Perplexity'
categories: ["software-development", "AI"]
tags: ['software-development', 'ai', 'agents', 'claude-code', 'muse', 'gemini', 'perplexity', 'workflow', 'productivity']
description: 'Most people ask which AI tool is best. I ask what each one is for. A field guide to how I split daily work between Claude, Muse, Gemini and Perplexity.'
---

Most people seem to see AI tools as competitors in a race. Which model is the smartest this month? Which one is the largest, since larger must be better? Which single one is worth paying for? Every new release restarts the comparison.

I never saw it that way. A larger model is not automatically the better one for what I need at that moment. When I collected independent test results for [Choosing an AI Tool and Model](https://qref.eknath.dev/ai/choosing-ai-tools/) on QuickRef, no model won everything: the one that led on one job was behind on the next.

That page compares models by their scores. This article is the other half: what I open, and when. For the plain list of everything I use, kept up to date, see [my stack](https://eknath.dev/uses/). I box each tool by its edge, so every tool has a job, a boundary and a reason to exist in my day.

These are my boxes right now:

| Tool | Its edge | I open it when |
| --- | --- | --- |
| **Claude** | Hands on the code | The next step is a change in a repository |
| **Muse** | Always within reach | An idea comes up away from the desk |
| **Gemini** | A colleague I can ask anything | I want to think out loud, learn or just talk |
| **Perplexity** | A database of right now | I need current facts I can check |

## Claude: hands on the code

Claude, through Claude Code, is my daily driver and the place where the actual coding happens.

It sits inside my repositories, reads the codebase, changes the code, runs the tests and stays with me on the hard parts. When I am building [Dhanika](https://projects.eknath.dev/projects/dhanika-cmp/) or [Keel](https://projects.eknath.dev/projects/keel/), it is the pair programmer at the desk, and I review its code like any other contribution.

Inside this box I choose by the work too, not by size or price. Sonnet 5.5 was my daily model until I found that Opus 5.5 does the same job better. Neither is the largest Claude model: that is Fable 5.2, and I don't need it for an ordinary day.

- **Use it when:** the work is in a repository and the next step is a change to the code.
- **Not for:** catching a passing idea while I am on my phone.

## Muse: the agent that is always within reach

Muse is my personal agent, and its edge is presence.

It lives on my phone, works through WhatsApp, knows my projects and preferences, and can act in my repositories. In one morning, without opening a laptop, I had it review Dhanika's repository and turn the findings into GitHub issues, then file suggestions for my landing page where they belong.

It codes less than Claude Code does, and that is fine. Its job is everything around the coding: capturing, sorting, reviewing and deciding. That work used to wait for a laptop, and often it never happened. I wrote more about this in [The Thought Survived: Why I'm Loving Muse](/posts/ai-ml/the-thought-survived-why-im-loving-muse/).

- **Use it when:** a thought needs to become an issue, a todo or a first draft.
- **Not for:** a long, deep coding session inside one codebase.

## Gemini: the colleague I can ask anything

Gemini is my advisory companion, and its edge is flexibility.

I can use it like a colleague at the next desk: the one you turn to with a half-formed idea, a basic question, or something that has nothing to do with work. It goes along with whatever I bring:

- **Ideation:** talking through an idea that is still too vague to be an issue.
- **Learning:** asking about something new, then asking again until it makes sense.
- **Personal things and the farm:** questions from the part of my life that has no repository.
- **Carefree conversation:** the talks that don't need a goal, a plan or a result.

That is how it differs from Muse. With Muse, I know what the thought is and want it to go somewhere. With Gemini, I may still be finding out what the thought is.

It has a place at the desk too. Through `agy`, the command line of Google's Antigravity, I use it to draft some of my articles. Partly that is practical: I reach for it when my Claude usage is running low. But it is also about the writing. Muse is quick with a first draft, yet I know it will miss some of the points that make an article mine.

- **Use it when:** you want advice, a second opinion, or simply someone to think with.
- **Not for:** keeping the record. When a conversation produces something worth keeping, it has to leave the chat.

## Perplexity: the database of right now

Perplexity feels less like a chatbot to me and more like a database I can ask in plain words. Two things make it feel that way, and they are what I like most about it:

- **The data is curated.** It gathers what is out there, sorts it, and gives me an organised answer instead of a page of links to dig through.
- **The data is current.** It has a grip on what is happening now, where a model working from memory only knows what it was trained on.

The sources are right there as well, so I can open them when the answer matters. It can still be wrong, like any of these tools.

I use it to see how a topic is being discussed, which alternatives people compare, or what a market looks like from the outside. When I have a product idea, knowing who would buy it and what they already use is worth more than another page of generated text about it.

- **Use it when:** the question is about the world as it is now, and you want facts you can check.
- **Not for:** work that needs my private context or my repositories.

## How an idea moves through the boxes

Boxes only help if work can move between them. This is the path an idea can take:

1. **Gemini** helps me talk a vague idea into shape.
2. **Perplexity** tells me whether the world already has it, and who would want it.
3. **Muse** files it as an issue in the right repository, with those findings in it.
4. **Claude Code** picks the issue up at the desk, with Keel holding the context and the rules.

Few ideas need all four, and the lines are not strict. When one tool runs out or is not at hand, another one steps in.

That works because no tool owns the work. Issues, plain files and repositories do. [Keel taught me the same lesson](/posts/software-development/keel-from-folder-of-markdown-to-a-workspace-agents-can-trust/) about agents: the record matters more than any single model.

## How to draw your own boxes

My boxes fit my days, not yours. To draw your own:

1. **List the kinds of work you do in a week,** such as exploring ideas, coding, writing, researching and deciding.
2. **Name the one tool you reach for first** for each kind, and write down why in one sentence. That sentence is its edge.
3. **Write down what each tool is not for.** Boundaries stop the comparison from restarting every month.
4. **Send every result somewhere shared,** such as a repository or a notes folder, so switching tools never means losing context.
5. **Look at the boxes again every few months,** not at every release.

If you have no favourite for some kind of work yet, the [QuickRef comparison](https://qref.eknath.dev/ai/choosing-ai-tools/) is a good place to find one to try.

The goal is not to find the one best tool, or to use all of them. It is to stop spending attention on that choice, and spend it on the work.

<!-- Notes to self before publishing:
- Gemini: add one real example, such as a question about the farm.
- Perplexity: add one real question and what it changed.
- Move the file out of drafts/, set draft to false, and link here from the QuickRef comparison page.
-->
