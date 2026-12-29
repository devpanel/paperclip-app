# What changed

The newest version first. What a number means, and how an app goes to a version and back, is in the README under "Versions and updates".

## 1.4.2 (2026-12-29)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents, as in 1.4.1.

By hand: nothing more than the usual update. An app that has its team already keeps the instructions it began with. The way back to 1.4.1 needs nothing: no data changes.

Changed since 1.4.1:

- The agents of the ready team are told to close their own task when their part is made. One that left it open made the CEO wait for it, and the owner got no answer.

## 1.4.1 (2026-12-29)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents, as in 1.4.0.

By hand: nothing more than the usual update. The way back to 1.4.0 needs nothing: no data changes.

Changed since 1.4.0:

- On the way from StackRun into VS Code there is only a wheel that turns. The words and the button are gone; the button comes after 8 seconds, for a browser in which VS Code does not open by itself.

## 1.4.0 (2026-12-29)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents, as in 1.3.1.

By hand: nothing more than the usual update. An app from before 1.4.0 gets no team and works as before. The way back to 1.3.1 needs nothing: no data changes.

New since 1.3.1:

- An app that StackRun made with an AI key opens on a team that is ready to work: a CEO, a product manager, a designer, a developer, a QA tester, a DevOps engineer and a security engineer, with a first task that waits for the owner's wish. The CEO hires somebody when the owner asks for it. `PAPERCLIP_TEAM_DIR=none` leaves the app empty, as it was before (see "Give it a team of agents" in the README).
- A website that this team made opens with one press, at an address that its owner can pass on.
- StackRun can lead into VS Code in an app with a team too, unless the team stands beside another app.

## 1.3.1 (2026-12-29)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents, as in 1.3.0.

By hand: nothing more than the usual update. The way back to 1.3.0 needs nothing: no data changes.

Repaired since 1.3.0:

- An app with a team could go on saying after its first start that the team is not loaded (`ownerInvite` stays `pending`), until it was started again: it had looked for the database's package while npm was still installing, and Node then never found that package again.

## 1.3.0 (2026-12-29)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents, as in 1.2.0.

By hand: nothing more than the usual update. The way back to 1.2.0 needs nothing: no data changes. The notices that are on tasks by then stay there, the folder with the files of the tasks stays on the disk, and so does the setting with which VS Code trusts the folders it opens.

New since 1.2.0:

- An app that StackRun made looks for itself whether the AI key that came with it is used up, while an agent works. Then every task on which somebody works gets one notice in plain words, which starts no agent, and StackRun is told when it asks how the app stands (see "An app that comes with its own AI key" in the README).
- StackRun can lead the owner into the app's VS Code without a password, to a folder with the files of each task under its number and title, also while Paperclip does not run (see "Creating it from another program" in the README). An app with a team has no such way.

## 1.2.0 (2026-12-29)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents, as in 1.1.0.

By hand: nothing more than the usual update. The way back to 1.1.0 needs nothing in an app without a team: no data changes. An app with a team stays on this version, 1.1.0 does not know teams.

New since 1.1.0:

- Whoever makes the app can have a team of agents wait in it, with a project and a first task, for the first person who comes in with a ticket (see "Give it a team of agents" in the README). An app without `PAPERCLIP_TEAM_DIR` stays as it was.
- The owner of such a team can put it on an AI key of their own, from Anthropic or OpenRouter, and take that out again, on one page and without a restart, unless `PAPERCLIP_TEAM_OWN_KEY` is `off`. When the included budget is used up, or a provider refuses a key or finds no money on it, the app can say so.

## 1.1.0 (2026-12-28)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents, as in 1.0.1.

By hand: nothing more than the usual update. Before you go back to 1.0.1, take off a memory that came from StackRun: 1.0.1 does not read it, and agents would keep it.

New since 1.0.1:

- StackRun, or another program that made the app, can connect the running app to a Hindsight, take it off again, and ask how it stands, without a restart (see "Give a running app its memory" in the README). An app that was not made that way stays as it was, and so does one with a memory in its own settings.
- Agents are told to ask their memory once more when it says that its session expired, which it does once after its Hindsight was started again.

## 1.0.1 (2026-12-28)

Paperclip 2026.1221.0, as in 1.0.0.

By hand: nothing more than the usual update. The way back to 1.0.0 needs nothing: no data changes.

- The page `/api/health` asks Paperclip without the visitor's `Content-Length` and `Transfer-Encoding`. It sends no body on, and with these words Paperclip could take the next request for one.

## 1.0.0 (2026-12-28)

Paperclip 2026.1221.0, with Claude Code 2.1.328 for its agents. The first version with a number.

By hand: nothing more than the usual update. The way back to 0.9.0 was tried.

New since 0.9.0:

- Paperclip 2026.1221.0. An app with data from 2026.1214.0 keeps it.
- The log says at each start which version runs, and when a Paperclip cannot be installed, which one was asked for and which one is there.
- The README says how to go to a version and back, and how to copy the database before that and put the copy back.
- The repository is called `paperclip-app`. Its old address leads here.

Gone:

- The memory that ran beside the app. Hindsight is an app of its own, and `PAPERCLIP_MEMORY_URL` and `PAPERCLIP_MEMORY_TOKEN` connect it. An app that still has `DP_HINDSIGHT_PORT` goes on without that memory.

What it could do before, it still does:

- It installs Paperclip in a DevPanel Node.js app, keeps it running, and keeps its data, files and plugins over a pause.
- It makes a link with which one person becomes the owner. A program that creates the app can make that link itself, and StackRun can let the person in without a password.
- With the address and token of a Hindsight it gives the agents of each organization a memory, and saves the comments there.
- It gives each organization the AI key that came with the app.

## 0.9.0 (before versions)

Paperclip 2026.1214.0, with Claude Code 2.1.328 for its agents. The last code from before there were numbers. It got this one afterwards, so that an app from that time has a version to go back to.
