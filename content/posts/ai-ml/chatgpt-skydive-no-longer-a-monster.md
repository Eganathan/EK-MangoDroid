---
date: '2026-12-15T15:00:00+05:30'
lastmod: '2026-12-15T18:00:00+05:30'
draft: false
title: 'Skydive Changed How I See Where AI Is Going'
description: "Most AI releases felt obvious and slow. OpenAI's Skydive did not. It doesn't try to replace anyone, it promises not to keep your screen or voice, and it removes the friction between a person and the software they already use. That's the direction I want the frontier labs to take."
tags: ["AI","ChatGPT","Skydive","Accessibility","Reflections"]
categories: ["AI/ML","Thoughts"]
ShowToc: false
---

I'll be honest: I'd stopped getting excited about AI launches.

Every few weeks there's another one. A bigger number on a chart, a longer context window, one more agent that will do somebody's job. I'd scroll, nod, and close the tab. And underneath it, a quiet unease that a lot of us in software carry: every launch is one more step toward something coming for what we build. AI felt like a monster to me, a little bigger with every release.

Then I read about [Skydive](https://openai.com/index/meet-skydive/), and I felt something I hadn't felt about an AI release in a very long time. I loved it. It didn't feel like the monster. It felt like help, like someone had finally built something for the person at a laptop losing ten minutes to a menu they've never opened, instead of for a boardroom. I want to write down why before the feeling fades.

## Something that sits beside you

Skydive is a feature in the ChatGPT desktop app for Mac. You talk, and it works your computer: it sees the screen, clicks, types, moves between apps, and you can interrupt it and change direction as it goes. In the launch video it plays 2048, writes an email in Gmail, sketches in Excalidraw and designs a Swiss railway clock in Illustrator. If you'd like to watch it, it's right here.

{{< youtube suIHOhNhgao >}}

What gets me is what it isn't. The story from the labs has been replacement: an agent for every job, a startup around every agent. Skydive replaces none of those apps. Gmail is still Gmail, Illustrator is still Illustrator. You just stop fighting the interface. It's fast enough to talk to, over ten times faster than OpenAI's earlier computer use, because it streams live video of the desktop and your voice straight into the model. And it stays in your hands: it asks before it sends a message or deletes a file, and your mouse always wins.

I keep thinking about Zoho. The hardest part of a big business tool is finding things. The setting you need is in a menu you've never opened, and configuring some of it takes an expert, or someone you pay to be one. With something like this I expect most of that to get easy. The friction disappears and the product stays exactly what it was. So my bet is that this isn't a SaaS killer or a startup killer. It makes software more useful, which is good for the people who build it.

One small thing touched me more than I expected: the privacy promise. Until now privacy has mostly felt like something promised to enterprise customers. Here it's for everyone. The video of your screen and the audio of your voice are never stored, and at the launch they said the feeds aren't used for training. The only exception is a short text record if a safety check flags something. Normal users being thought of felt nice, because everybody deserves their own privacy.

Joking aside, I wonder if part of it is that nobody wants to store and analyse a humongous pile of screen video, and "privacy first" is a convenient answer. But jokes aside, what they said is really nice. As a daily Claude user, it felt a bit like a slap on the face for Anthropic.

## No longer a monster

That monster feeling is real, and it isn't only about jobs. When the news is always about replacement, you start to expect the next release to take something else from someone. Skydive is the first one that broke the pattern. It doesn't come for the business. It sits beside the person and the software they already use, and it keeps its hands off their data.

We may not notice the change at first, because it won't be loud. I'm not sure I'd use it much myself, or at all. I'm comfortable with my keyboard and shortcuts, and talking to a computer would probably slow me down. But I can see where it would be extremely useful: in a meeting, or brainstorming out loud and sketching wireframes as the conversation moves, where the screen keeps up with the thought.

And think of everyone who isn't comfortable with keys. They don't need to know where a setting lives, or learn a tool first, or pay someone who has. A voice interface that takes ten seconds a step is a demo. One that keeps up is something a person can work with.

It's only on Mac for now, so this is where it's heading, not where it is. But the direction is what moves me. I think it will change how engineers feel about AI more than any benchmark has.

## Who they chose to show

One more thing stayed with me. OpenAI didn't only show its own team using Skydive. The video includes a showcase by Danny Kurtzman and Steve Way, co-founders of The Good Bad Things, whose work, the announcement says, is about disability storytelling. They show how they use it for hands-free video editing in Premiere, by voice, fast enough to keep up.

Whether that's marketing or a genuine use case, I don't think it matters much to the person watching. A product showcase made by the people who would actually use it touched me, and I think it touches others the same way. It changes how the general population sees AI and the frontier labs: not as something that takes, but as something that can give someone a way into the tools everyone else takes for granted.

## Where each lab stands

I've written before about which model is good at what, in the [Choosing an AI Tool and Model](https://qref.eknath.dev/ai/choosing-ai-tools/) page on QuickRef. Skydive made me look at it from another side: not who scores higher, but what each lab seems hyper-focused on.

As a software developer watching from the outside, this is how I see it. Anthropic is hyper-focused on coding and productivity, in a very business-minded way. OpenAI goes for being general and reachable by everyone, and now, with Skydive, reaches toward ordinary people. Google is already general, with its products in most people's hands and Gemini amplifying them. Perplexity is all about data: finding it and getting it right. Each shines where it's focused and empowers people in a different way.

{{< tool name="quadrant" title="Where each lab puts its focus" x_label="Focus: narrow to broad" y_label="Aim: businesses to everyday people" quadrants="Narrow and personal, Broad and personal, Narrow and business, Broad and business" max="10" >}}
Anthropic | 2 | 2 | coding and productivity
OpenAI | 8 | 7 | general, and now Skydive
Google | 9 | 6 | general, products already in hand
Perplexity | 3 | 6 | data and accuracy
{{< /tool >}}

I'm a hardcore Claude Code user, and it gives me the best productivity of anything I've tried. I've tried ChatGPT too, and I'm trying Gemini for a few other things. Sitting in the business corner isn't a criticism of Claude. It's why Claude Code suits my work. What Skydive showed me is that the other corner, the one aimed at ordinary people and their bottlenecks, had far more room than I'd noticed.

That's what I'd like to see from the labs. Not another Google, not a copy of every business. Find the bottlenecks ordinary people hit, in software, in medicine, in many other places, and solve those. Skydive does that for one of them, the interface, and helps the businesses behind the software too. That's empowering software instead of squashing it, and I hope every lab goes that way.

I wrote this on hearing the news and watching the launch, before I've tried it myself. I'll write again when I have.
