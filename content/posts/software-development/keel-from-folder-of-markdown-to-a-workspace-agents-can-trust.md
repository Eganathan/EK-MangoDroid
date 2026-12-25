---
date: '2026-12-06T21:00:00+05:30'
lastmod: '2026-12-25T14:45:00+05:30'
draft: false
title: 'Keel: My Command Center, With the Rules Enforced'
categories: ["software-development", "AI"]
tags: ['software-development', 'ai', 'agents', 'mcp', 'claude-code', 'tools', 'workflow', 'python']
description: "My Command Center was a folder of Markdown for months. Keel is the same idea with the rules checked by software, and the Command Center now runs on it."
ShowToc: true
cover:
  image: "/img/post-covers/keel-board.webp"
  wide: true
  alt: "The Keel web page showing a backlog as a board with four columns: Open, In progress, Testing and Done, each holding small cards with a project and a priority."
  caption: "The Keel web page (keel ui) on a demo workspace with made-up items. Cards move between columns, and the workflow rules still apply."
---

> **This is the companion to, and the newer version of, [The AI Command Center](/posts/software-development/ai-command-center-expriment/).** That post describes the `.ops/` folder of Markdown files; this one is what replaced it. Read that one first if you want the original idea; read this one if you want the current setup.

In the Command Center post I ended with a promise to myself: stop adding machinery until the workflow actually asks for it. A few months later the workflow asked.

The Command Center worked. It carried me through a hard handover, and I would start there again. Its strength was that it was plain Markdown, which humans and agents both read natively. Its limit was that nothing *checked* anything. A todo could go to "done" without a changelog entry. An agent could skip `now.md` and start from a stale guess. Every rule lived in a paragraph of `AGENTS.md`, and a rule that lives in a paragraph is a habit, not a mechanism.

So I built the next version as software. It is called **Keel**, it is open source, and it is in alpha. **My own EK Command Center, the one from that post, now runs on it**, with the same independent repositories underneath and the `.ops/` folder gone.

This post explains what Keel is, why I moved, the decisions that mattered and what I got wrong. It is an explanation, not a tutorial.

**This is for you if** you run coding agents across more than one repository, keep your plans and todos in plain files, and want to know whether a tool that checks the rules is worth moving to. **It is not for you if** you use one repository with one agent and a short todo list: a checklist file is enough. If you want to try it at once, skip to [Try It](#try-it).

**Words used below.** An **agent** is an AI coding assistant such as Claude Code. **MCP** (Model Context Protocol) is a standard way for an agent to call a program's functions, which it calls *tools*. A **hook** is a script the agent runs automatically at a moment such as the start of a session or when it stops. A **briefing** is the short summary of what is in flight that an agent reads first.

---

## Where `.ops/` Hit Its Limits

The old setup was not broken, and I want to be fair to it. After a few months of living in it, these are the limits I hit, in the order they started to cost me:

1. **Nothing was enforced.** A backlog was a Markdown checklist. Ticking a box needed no changelog entry, no verification and no state. The "definition of done" lived in a paragraph, so it held only on the days I and the agent both remembered it.
2. **Everything was prose, so nothing could be queried.** To find the open P1s for one project, an agent read whole backlog files and filtered them in its head. That costs tokens on every session, and it gets worse as the files grow. A list with a priority and a state is a question you can ask; a checklist is a document you must read.
3. **`now.md` drifted.** One file held "what is in flight", written by hand, so it was only as true as my last edit. When it was wrong, the agent was wrong with total confidence.
4. **The changelog could not tell the truth in one line.** A table of PR numbers could not separate "verified locally" from "pushed" from "live". I fixed that with longer dated receipts, which were honest but heavy to write and impossible to check.
5. **The glue was mine to maintain.** A status script, an identity script, a dashboard (small, but still code), and hooks for session start and end-of-day rotation. Each one was easy to write and each one broke quietly when a path moved.
6. **One workspace was easy; more was not.** Per-project state, claims (who is working on this) and a second agent in parallel all needed conventions I had not invented yet.

The common thread: the files were fine, and the *discipline around them* was a habit instead of a mechanism. I could keep the habit going, but I was spending attention on bookkeeping that software is better at. That is the whole reason to move.

---

## The Idea: Keep the Files, Add the Checks

Keel keeps the best part of the Command Center, which is that the state of the work lives in files you can read, diff and commit. It changes who is responsible for the rules. This is what a workspace looks like on disk:

```text
your-project/
└── .keel/
    ├── collections/todos/items/fix-login.json     ← one small file per item
    ├── collections/changelog/items/…
    ├── workflows/todo.json                        ← states, allowed moves, rules
    ├── actions/daily/                             ← a saved script and its notes
    └── local/                                     ← per machine, never committed
```

Each item is a JSON file, so a Git diff shows exactly what changed. Each collection has a **workflow**: the states an item can be in, the moves allowed between them, and what must be true before a move. If a todo may only reach `testing` when a changelog entry names it, then the move is *refused* until that is true, with a message that says which rule failed. The agent does not need to remember the rule. It cannot get around it.

A **workflow** is that set of states, moves and rules. People use Keel through a command-line tool (CLI) and a small local web page. Agents use it through an MCP server, or through the same commands when MCP is not available.

---

## Decision 1: The Specification Is the Product

Keel is written spec first. The JSON Schemas in `spec/` define every file in a workspace, and 45 small tool definitions are what the MCP server registers its tools from. The tests check that the code, the examples and the specs agree.

This sounds like ceremony, and for a weekend script it would be. It paid off because an AI agent is a very literal reader. When the tool description, the schema and the behaviour are the same thing, the agent stops guessing. Most of my early bugs were a tool saying one thing and doing another.

---

## Decision 2: Reading Should Cost About What a Plain Folder Costs

My first Keel build made agents *slower and more expensive* than reading the Markdown folder I replaced. Every `list` returned whole items. The agent instructions in `AGENTS.md` grew to about 9 KB and grew again on every upgrade.

I treated token cost as a bug, not a footnote:

- The default list returns only an id, title, state and parent. You ask for more fields when you need them.
- The always-loaded agent text shrank by about two thirds, and a test now fails if it grows past its budget.
- Session start loads a briefing inside a token budget, with the least important lines dropped first.
- On a test workspace of a thousand todos and 3 MB of notes, listing takes about 12 ms and a whole-workspace briefing about 190 ms. A script in the repository measures this, so a slowdown shows up as a number.

I also ran the slimmed-down instructions against real tasks to see whether the agent still behaved. It did, with caveats I wrote down rather than hid.

---

## Decision 3: Freeze the Data Format Early

A workspace is people's real work. I decided the file format would be frozen at version 1, and that an upgrade may only add optional things inside a version. A change that is not additive means a new version number, a migration and a test fixture made by the previous release. `keel upgrade` backs the workspace up first and can undo itself, and Keel never deletes your data.

It is the least exciting decision here and the one I would most want from a tool I depended on.

---

## Decision 4: Scripts Are Allowed, but a Person Approves Them

The thing I missed most from my own hand-built setup was that I could add a script for any chore and have the agent use it. Keel calls these **actions**: a Markdown file that says what it is for, and usually a script beside it.

An agent can write one. An agent cannot approve one. Approval is a hash of the exact files, stored per machine, and the moment either file changes the action switches itself off until a person approves it again. That one rule is what makes it reasonable to let an agent add to your toolbox.

Approved actions show up as real Claude Code slash commands. An action can also *listen*: before a move, it can warn or block. My example is a stacking guard that stops me starting more work while two items of the same project are still waiting in testing. It fails open if it crashes, and cannot be bypassed by a different way of moving the item, because every move goes through one place.

> **Update, 14 December 2026.** Keel 0.1.0a7 changes this. An action the agent writes is ready at once, because opening another terminal to approve it only got in the way; one added or edited by hand still waits for me. The same release lets me run any action myself with no agent, see a local server it started and stop it, and switch off any action or skill. What I switch off, the agent cannot switch back on. It is a switch, not a lock: a program that can edit files can get around it.

---

## Decision 5: Reach Me Where I Am

The change I use most is small. When Claude Code stops, needs my permission or hits an error, a message arrives on my phone. If I reply, the reply continues the same session. I wired that up by hand in my earlier setup, and it taught me four things that Keel now builds in:

1. **A waiting hook can hold a session hostage.** My old version waited for a reply while background agents were still finishing, and their reports only arrived after I pressed Esc. Keel's version waits only while I am away from the keyboard, stops the moment I come back, does not wait while background work is running, and ends cleanly on Esc, inside a hard time limit.
2. **Several projects need addressing.** A reply goes to the project whose message you replied to, or to `@project`, never to a guess.
3. **When something sticks you need a record.** Keel keeps a tiny log (about 20 KB, newest lines kept, oldest dropped) of what each hook did and when, with facts only and never message text.
4. **Show progress without talking.** My message gets a 👀 when it arrives and a 👌 when it reaches Claude, and the chat shows "typing" while Claude works. Claude's reply arrives formatted (bold, code, tables), not as raw Markdown symbols, and if Telegram refuses the formatting Keel sends the same words as plain text.

Keel also only takes what is meant for it: a reply to one of its messages, `@project`, one of its own commands, or a plain message while one of its sessions waits. Everything else in the chat is left alone, so another tool sharing it is not emptied. (Two programs reading the *same* bot can still clash, because Telegram gives each message to one reader. The fix is a bot of its own for each.)

I set it up once for the whole machine, and every project, new ones included, uses it with no further work. It is one command, and it asks for the bot's token without showing it.

---

## How I Migrated, and Why It Took Longer Than I Expected

I did not flip a switch. I moved the Command Center itself onto Keel on 4 December, and I treated it as a real migration with a way back:

1. **Try it on a copy first.** The real hub stays untouched until the copy behaves, and the copy leaves out the per-machine `local/` folder so nothing private travels with it.
2. **Create the workspace and register the projects.** `keel init --preset command-center` makes the collections (todos, a changelog with statuses, work by stage, docs, projects), and `keel discover --apply` found the six site repositories and registered them as projects. They stay independent Git submodules, exactly as before.
3. **Bring the content in, not the format.** The backlogs became todos with a state, priority and project. The dated receipts became changelog rows. The Markdown that explains *why* (memos, project guides, the style guide) did not move into JSON at all: it stayed Markdown in `docs/`, and Keel keeps a docs index that points at it and notices when a doc has gone stale compared with the code it describes.
4. **Repoint, then delete.** Once Keel's links pointed at the new locations, one commit removed `.ops/`: live docs to `docs/`, scripts and tests to `scripts/` and `tests/`, config to `config/`, and the dashboard dropped. 116 files changed, about 640 lines gone and 74 added. On the day of the move the hub held 77 todos, 30 changelog rows, 35 docs and 6 projects in Keel, and the `AGENTS.md` shrank to the rules that still need saying.

**What blocked me from doing it sooner** is the honest part. A migration only works when the new tool does everything the old one did that you still use. Mine could not, at first:

- It had no way to confirm that work sitting in testing is really live, so the changelog stayed wrong. That became `keel confirm`.
- It had no saved scripts. My old setup let me add a script for any chore and have the agent use it. That became actions, with the approval rule above.
- It could not guard a move beyond its own rules, so the stacking guard I rely on had nowhere to live. That became listeners.
- It could not reach my phone, so I kept a separate hook running next to it. That became the Telegram bridge, and it is why the two had to be told apart (more on that below).
- And it was slow. I only noticed when the web page lagged and switching between pages felt sticky, which sent me back to measuring instead of assuming.

Some of this is still not done: bringing working rules over from `CLAUDE.md`-style files, and a proper importer for older setups, are on the list. A tool you cannot move into without losing something is a tool you will not use, so I kept the old setup running until each gap closed.

---

## What I Got Wrong

- **I built tools, not a harness.** For a while Keel gave agents capabilities and nothing made them reach for them. A tool the agent uses only when asked is not much of a workflow. The fix is to put the rules in hooks that run on their own (session start, stop, tool events) instead of hoping a model reads a paragraph. That work is next.
- **My first Telegram setup took four steps nobody would do.** Export a variable, save it in the keychain, find a chat id, install hooks. It is now one command that asks for the token, waits for you to message the bot, and does the rest.
- **I trusted tests over the real thing.** The tests passed, and then my own machine showed two programs reading one bot at once. I added a status command that says what is installed, and now only notes it, because telling a person to remove their other tools is the wrong default.
- **I left a testing switch on.** To try the reply flow at my desk I set the hook to wait after every stop. I forgot to set it back, and from then on every stop held the terminal until I pressed Esc. The log showed it in one glance, and the fix is that the setting now ends by itself after an hour, and a wait that is already running follows a setting you change.

---

## Update, 24 December 2026: a Crew That Does the Work

Keel 0.1.0a9 adds the part this post did not have: agents that do a job, not only remember it. I wanted to type a request and get tested work back, instead of watching one agent all day.

I call them the **crew**. Each member is a Claude Code session that runs without a window, in one project's folder. You give a job in the web page, or in the terminal:

```sh
keel ask @website add an export button --run
```

This is what the crew does with it:

- **It picks who works the job.** Left on automatic, a project manager sizes it and chooses, for example, a researcher for a question, a writer for a draft, or a worker followed by a tester for a change.
- **Code keeps the rules, not the model.** Keel runs the project's check itself and sends failing work back before it asks me.
- **Nothing is pushed on its own.** The crew commits on my computer and cannot push. I try the result, then ship it with one click.
- **It reads what I name with `@`:** a project, or a skill, a spec or a resource from my own library. A *skill* says how to do one kind of work, and a *spec* is a standard the work must meet.

A security review before the release changed one thing you will see. A workspace can name its own commands for checking or previewing a project, and those travel with Git. Keel now shows each one and runs it only after you allow it on your computer. Run the crew only on workspaces you trust.

At that point it could not keep working with the laptop lid closed, or start again by itself when the Claude session limit reset. The second is fixed in 0.1.0a11: the job keeps its session and carries on after the reset.

---

## Update, 25 December 2026: The Bottlenecks That Shaped It

Keel 0.1.0a11 came two days after the crew, and it is a big release. I did not plan it as a list of features. I used Keel all day for my own work, got stuck, and fixed what I got stuck on. This is that list, in the order it hurt.

### I Did Not Believe It Was Working

The page said a job was *working*. I doubted it, and I was right: its agent had died, and the page was still showing the last thing it knew.

An agent you cannot see is only as good as what the page tells you about it. So the page now pulses only for work that is really running. It shows who is at it, for how long and the last step, and a job whose agent stopped has a **Restart** button.

### It Kept Stopping to Ask

I looked at 28 of the crew's sessions. Out of 512 commands the agents tried, 81 were refused, because a headless agent cannot ask and nobody had allowed them beforehand. That is 16% of the commands, and tokens were spent on each one.

The planner already knows what a job will need. So a plan now lists its commands, and one click approves the plan and allows them. The guard still refuses a push, a new branch and any change to itself, whatever I allowed.

### I Was the Glue Again

My todos were in Keel, but the issues and pull requests were on GitHub. I was carrying things between two tabs, which is the job I built Keel to end.

Now they sit beside the todos. I can start a job from an issue, and have an agent that only reads write a review of a pull request. Merging stays my click.

I did not want GitHub inside Keel's core, because the next person uses something else. So it became an **add-on**: a small program in any language that Keel starts for one question and that then ends. GitHub, Discord, my memory server [Smriti](https://projects.eknath.dev/smriti/) and the agents' page Sabha are the first four.

### It Had Become Cluttered

Halfway through I stopped adding and started removing. Each piece had made sense on the day I built it. Together they were tiring:

- **Settings** had eleven tabs. It is now one page in three groups, and each line says how that thing stands.
- **The prompt coach**, a helper that reviewed the words of a job before I sent it, is gone. It was one more thing between me and the work.
- **Every `keel ui` took another port**, and I lost track of which one was real. There is now one page per profile, and a second one offers to take over.
- **The sidebar** listed every project. It is now one switch: one project, or all of them.
- **Changing a page** dimmed the screen. Now the page stays as it is, and a thin line runs under the header.

This is the part I would do earlier next time. A tool for reducing noise must not make its own.

### It Worked, but It Did Not Feel Like Mine

A counter that says "14 in testing" is correct and cold. The first page now starts from the question I open it with: *what needs me?* Each line has the button that deals with it. It also says good morning, by name.

The same thinking went into the smaller things. States have colours, so I can read a list without reading it. A job I typed in a rush gets a proper name. A set-up page gives the steps, the exact permissions and the command, instead of the name of a missing variable. One box, opened with Cmd or Ctrl and K, goes anywhere.

![Keel's Home page with made-up data: a greeting, counts, the week's cost with a note about an expensive day, a question to answer, a plan to approve and a finished job to accept, then the agent at work and the todos in progress](/img/keel-home.webp)

### I Did Not Know if It Was Worth It

The crew costs money, and "it feels faster" is not an answer. A **Numbers** page now shows what each role and job cost, and how often it failed or asked.

A page I have to remember to open does not catch a bad day, though. So the week's cost is now on the first page, with a bar for each day. When today costs at least twice a usual day, one line says which job the money went to and how many of its turns failed. That tells me where to look first.

I can also have a finished job done again in two or more ways, for example by plain Claude and by the crew, with the job's own tests as the judge. I have only a handful of such runs so far, which is too few to say which one wins.

### I Was Still Doing the Planning

I was still cutting every idea into jobs, and starting each one when the last had finished. Since 0.1.0a12, released the same day, I can give the crew **one goal**. An agent splits it into jobs, and I approve the plan once. The jobs run in order, and another agent compares the result with what I asked for. In a small trial across two toy projects it took two clicks from me and cost $1.16. A real goal is the next test.

### What Comes Next

Two things are planned:

- **Other models.** Gemini, OpenAI, DeepSeek and others, through an add-on that my other projects can use too. Then one crew role on another model, compared with Claude on finished jobs.
- **A stable release.** That needs less building and more proof: other people using it, a security review by someone who did not write it, and a quiet stretch with fixes only.

Some things are still open:

- The crew runs only on Claude Code.
- Keel's page works at a phone's width and there is a way to open it from one, but I have not yet used it on a real phone.
- It still does not work with the laptop lid closed.
- I am its only known user. Before I call it stable, a few other people need to set it up from the docs alone and tell me where they got stuck.

---

## Try It

**Before you begin:** Python 3.11 or newer and [uv](https://docs.astral.sh/uv/getting-started/installation/), a tool that installs Python programs. You do not need an AI agent to try the first steps.

The commands below install Keel (`--prerelease allow` is needed while it is an alpha), make a workspace in a project folder, add one todo and move it:

```sh
uv tool install --prerelease allow "keelhq[mcp]"
cd your-project
keel init --preset tracker
keel add todos first --title "Try Keel" --description "Add one todo and move it along."
keel move todos first in-progress
keel move todos first done
```

You should see the first move succeed and the second one **refused**, with the reason and what is allowed instead. This is the part to notice, because it is what an agent would be told too:

```text
keel: workflow todo does not allow moving from in-progress to done
      (from in-progress you can move to: testing)
```

Then run `keel agent-guide` to read exactly what an agent is shown about this workspace, and `keel doctor` to check the files.

**What I ran and what I did not.** I ran the install from PyPI (version 0.1.0a4) and every command above on macOS. I ran a fresh install again with 0.1.0a11. I have not run Keel on Windows, and the away-from-keyboard check for the Telegram bridge only works on macOS today; on other systems it treats you as always away.

**Where next.** Keel is alpha and its tool surface can still change, but its data format will not. The [code and guide are on GitHub](https://github.com/Eganathan/keel) (read the guide there for setup with Claude Code). The [Keel cheatsheet on QuickRef](https://qref.eknath.dev/tools/keel/) lists every command on one page, and the [Working with Keel skill](https://qref.eknath.dev/skills/working-with-keel/) walks an agent or a person through a day of work in it step by step. The earlier post, [The AI Command Center](/posts/software-development/ai-command-center-expriment/), explains the `.ops/` idea Keel grew from.

---

## What Changed

**Before:** A folder of Markdown and a paragraph of rules in `AGENTS.md`. It worked well, and it stayed true only as long as I and the agent both stayed careful.

**After:** The same shape, with the Command Center itself running on Keel: the rules enforced by a tool that refuses a bad move, saves repeated work as scripts I approve once, and can message my phone when an agent needs me. The state is still readable, committed and mine.
