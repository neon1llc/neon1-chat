# How neon1 uses AI (https://neon1.tech/knowledge/policies/ai-use/)

How neon1 works with AI.

**Summary**

- A person decides what neon1 says, builds, and ships. AI helps do it faster.
- Your confidential information, passwords, and payment details stay out of AI services unless you approve one in writing.

I write and publish under my own name, and I make the decisions: what neon1 says, how its systems are built, and what ships. AI is part of how I work. It helps me research, polish, review, and build faster.

## Where the work comes from

Everything neon1 publishes, code and writing, builds on years of my own work: what I've learned and checked, the curricula I wrote, the guides and documentation I built, and constant study.

AI is my main tool for broad research, current and historical. I check facts, figures, and sources against the original before I use them.

It also reviews and polishes what I write, for a consistent voice and a short length. That matters to me because I tend to overwrite, whether it's a blog post a few people read or a comment no one will. AI helps me say it in fewer words, so I don't waste your time.

None of this plays down my part. The ideas are mine, and so are the hours of building, trying, refining, and getting something ready to share.

I use AI the way I think it should be used: carefully, with limits and a person in charge, to get more out of what I already know. I say so plainly because I respect the work, the people who read it, and the places it appears.

## Building

AI does much of the writing and checking of code, under Pradeep's direction. The architecture, the structure, the standards, and the release decisions are his, along with how things are organized and when they're done. Automated tests and scans run on every change.

Before a production release, he looks at what changed on desktop and on a phone, tries the paths clients rely on, logs a checklist, and approves it. Nothing reaches production without that approval.

The [AI quality and oversight](../standards/ai-quality.md) standard sets how AI is tested and where a person stays in charge. AI tools change quickly, so this page describes how neon1 works, not which products it uses.

## How it fits together

One loop runs through everything:

1. A person researches and decides.
2. They polish and build with AI's help, and check the result.
3. Automated tests run on every change, and it goes to a private copy of the site and 1NEON.
4. It's reviewed there, the release is approved, and it goes live.
5. After release, budgets and caps watch spend and misuse, and a weekly refresh keeps Neo's documents current.

neon1's words are written once, in the public corpus that holds this page. The site, Neo, and 1NEON read from it, so a fact changes in one place, and you can read what Neo and neon1's AI tools work from. When a model changes, Neo's test questions decide whether the new one replaces the old. [How neon1 is built](../company/architecture.md) shows the parts.

## Neo

Neo, the chat on neon1.tech, is an automated assistant and says so. It answers from neon1's public documents, can't take actions, and doesn't keep your messages. It's run against a fixed set of prospect questions before it changes, and its rules are public in [Neo's directives](../neo/chat.md). When it can't answer, it offers Pradeep by email or a call.

## AI in what neon1 builds for you

AI features inside a system built for you are a separate matter. They're tested and released under the [AI quality and oversight](../standards/ai-quality.md) standard.

## Your information

- Your confidential information, passwords, and payment details don't go into an AI service unless you've approved that service in writing.
- Health information goes into an AI service only if you've approved it and the service is covered by a business associate agreement.
- Many projects don't need your data in an AI tool at all, and they're set up that way when possible.

## Questions

Ask at [hello@neon1.tech](mailto:hello@neon1.tech) how AI was or wasn't used in your project.
