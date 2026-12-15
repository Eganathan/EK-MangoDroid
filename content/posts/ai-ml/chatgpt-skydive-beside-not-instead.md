---
date: '2026-12-15T15:00:00+05:30'
lastmod: '2026-12-15T21:30:00+05:30'
draft: false
title: 'Beside, Not Instead: What Skydive Changed in How I See AI'
description: "A reflection on OpenAI's Skydive: why a release I would normally scroll past made me stop, and what it says about the direction AI is taking."
tags: ["AI","ChatGPT","Skydive","Accessibility","Reflections"]
categories: ["AI/ML","Thoughts"]
aliases: ["/posts/ai-ml/chatgpt-skydive-no-longer-a-monster/"]
ShowToc: false
---

> "A tool that sits beside you is not the same as a tool that stands in your place."

---

## Past the Noise

Most AI launches pass me by now. A bigger number on a chart, a longer context window, one more agent. I read the announcement, nod, and go back to work.

Among software developers, the talk around AI is mostly about job security. People already know it's useful. They can feel how it amplifies them. The worry sits in the perception of what it means for their work, and perception is loud. I've never needed convincing that AI is useful. In my [DevFest talk](/posts/software-development/devfest2025-solutionist-mindset-talk/) I said the better question isn't whether AI will replace us, it's what we'll do with the freedom it creates.

So what I was waiting for was not a better benchmark. It was a release that showed, in plain sight, AI standing with people.

Then Skydive came along.

---

## Beside, Not Instead

OpenAI introduced [Skydive](https://openai.com/index/meet-skydive/), a feature in the ChatGPT desktop app for Mac. You talk, and it works your computer. It sees the screen, clicks, types, moves between apps, and you can interrupt it and change direction as it goes.

{{< youtube suIHOhNhgao >}}

What got me was not the cleverness. It was what it doesn't try to do. So much of the conversation about AI is about what it can replace: an agent for every job, a startup around every agent. Skydive replaces none of the apps it touches. Gmail is still Gmail. Illustrator is still Illustrator. You just stop fighting the interface.

Think of any large business tool. The setting you need is three menus deep, in a place you've never opened, and configuring some of it properly takes an expert, or someone you pay to be one. That's the friction Skydive removes. The product underneath stays exactly what it was.

I wrote once in [To or Not to Use AI](/posts/ai-ml/to-or-not-to-use-ai-tools/) that AI is an equalizer for communication. This felt like the same thing, one layer up: an equalizer for interfaces.

So I stopped asking what it might change, and started asking who it was for.

---

## Made for the Ordinary Person

I'm honest enough to say I probably wouldn't use it much, or at all. I'm comfortable with my keyboard and my shortcuts, and talking to a computer would slow me down. But I can see exactly where it would shine: in a meeting, or brainstorming out loud and sketching wireframes as the conversation moves, where the screen keeps up with the thought.

Then there are the people the keyboard was never easy for. The launch includes a showcase by Danny Kurtzman and Steve Way, co-founders of The Good Bad Things, editing video hands-free in Premiere. Whether it's marketing or a genuine use case, a showcase made by the people who would actually use it stays with you. It touched me. I think it touches others too, and it changes what the general population sees when they look at AI: something that gives a way into the tools everyone else takes for granted.

The same feeling came from the privacy promise. Until now, privacy has mostly felt like something promised to enterprise customers. Here, the video of your screen and the audio of your voice are never stored, and at the launch they said the feeds aren't used for training. Only a short text record can be kept if a safety check flags something. Normal users being thought of at all felt like respect. Everybody deserves their own privacy.

That made me look at the whole field differently.

---

## Where Each One Stands

I've written before about which model is good at what, in [Choosing an AI Tool and Model](https://qref.eknath.dev/ai/choosing-ai-tools/). Skydive made me ask a different question: not who scores higher, but what each lab is hyper-focused on.

As a software developer watching from the outside, this is how I see it. Anthropic is hyper-focused on coding and productivity, in a very business-minded way. OpenAI goes for being general and reachable by everyone, and now, with Skydive, reaches toward ordinary people. Google is already general, with its products in most people's hands and Gemini amplifying them. Perplexity is all about data: finding it and getting it right.

{{< tool name="quadrant" title="Where each lab puts its focus" x_label="Focus: narrow to broad" y_label="Aim: businesses to everyday people" quadrants="Narrow and personal, Broad and personal, Narrow and business, Broad and business" max="10" >}}
Anthropic | 2 | 2 | coding and productivity
OpenAI | 8 | 7 | general, and now Skydive
Google | 9 | 6 | general, products already in hand
Perplexity | 3 | 5 | data and accuracy
{{< /tool >}}

I'm a hardcore Claude Code user, and it gives me the best productivity of anything I've tried. I've tried ChatGPT too, and I'm trying Gemini for a few other things. Sitting in the business corner is not a flaw, it's why Claude Code suits my work. But reading about Skydive, I felt it as a slap on the face for all of us: every lab, and everyone building on AI. AI agents aren't new, and Perplexity has its own [local-first one](https://www.perplexity.ai/hub/products/portable-computer) for Windows and Linux. What moved me about Skydive was how it was shown, with real people, beautifully. And the corner aimed at ordinary people had far more room than I'd noticed.

---

## The Road Ahead

That's today. What I keep thinking about is where it goes.

The first friction I notice is language. Skydive seems to work well in English, and I hope it grows to every language, because the people who struggle with an interface and the people still learning English are often the same people.

Then the platforms. It's Mac first, OpenAI has said Windows is coming, and I'd guess Linux isn't far behind. Mobile feels like the natural last step. Google already does something like it with Gemini, to an extent, though tied to its own platform. A phone holds your OTPs and your banking, and that sounds scary. But the same risk is there when Gmail is open on a desktop, and the difference is that we're watching it happen, as it happens. Maybe that watching is what keeps the trust, and this friction fades too.

The part I find most interesting has little to do with technology. When I started dictating instead of typing, I noticed that speaking to a person and speaking to a computer are completely different, and getting used to the second takes time. Once that smooths out, people will grow up expecting to say what they want. And most of us talk less now, with less social interaction than before. Talking to something that listens creates a small bond. It sounds tiny, but I think it does people good.

If the models get cheaper, maybe small enough to run locally, something small you simply talk to, a pin or a locket, might start to feel natural. That's the idea behind my [Persona](https://projects.eknath.dev/projects/persona/): one place that knows your life and quietly helps you learn more and get better at what you do. Beside, not instead, again.

---

## Final Reflection

Skydive is the first release that made AI feel like it sits beside people, not in their place, and the road ahead only makes that clearer.

We may not notice the change at first, because it won't be loud. It's only on Mac for now, and many people won't touch it. But the direction is what moves me. I'd like the labs to find the bottlenecks that ordinary people hit, in software, in medicine, in many other places, and quietly remove them. Not to become another Google or a copy of every business, but to give people back their time, and the freedom that comes with it.

That's the AI I'm happy to see more of.
