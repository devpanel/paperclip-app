# paperclip-app: Paperclip for DevPanel

Runs [Paperclip](https://github.com/paperclipai/paperclip) as a DevPanel Node.js app. From creating the app to being its owner takes about 5 to 15 minutes, most of it waiting.

The number of this version is in [VERSION](VERSION). What each version brought is on the [releases page](https://github.com/devpanel/paperclip-app/releases), and how an app goes to one and back is under [Versions and updates](#versions-and-updates).

## Set it up

1. **Create a project** in DevPanel of type Node.js, with this repository (or your copy of it) as its source.
2. **Create an application** in it with these settings:

   | Setting | Value |
   |---|---|
   | Container image | `devpanel/nodejs:24-base` or newer. Paperclip needs Node 24.11 or later |
   | Size | 1 CPU and 2 GB of memory. It also runs on 0.5 CPU, but starts about half as fast |
   | Disk | 10 GB |
   | Use multiple databases (MySQL & Postgres) | on |
   | Enable Code Server | on |

3. **Open the app's address.** It says "Paperclip is being installed" and moves on to Paperclip by itself. If it says "Paperclip needs a database", "Use multiple databases" was off. That cannot be changed later: delete the application and create it again.
4. **Become the owner.** When Paperclip is ready, the app's address shows these same steps. Go to the app's overview page in DevPanel. Under Code Editor, copy the password and open the editor with it. There, open the file `owner-link.txt` and open the link in it in your browser. Register, and you are the owner.

The link works once, for 72 hours. Whoever opens it first becomes the owner, so treat it like a password. Without the link, a visitor can register but cannot become the owner or create a company.

## When something is wrong

| What you see | What to do |
|---|---|
| "Paperclip is being installed" for more than 20 minutes | Read the end of `.logs/paperclip.log` in the editor |
| "Paperclip cannot start" | Read the end of `.logs/paperclip.log` in the editor. It is tried again after a wait that grows from 10 s to 5 minutes; restart the app to try at once |
| There is no `owner-link.txt` | Wait a minute after Paperclip shows up. If Paperclip already has an owner, none is made. If the editor opens without a password, none is made either, because anyone could read it |
| System plugins shows "Package root not found" | The plugin was installed by an older version of this app, which did not keep plugins. Press **Uninstall** next to it and install it again; its settings are still there |
| The owner link has expired | In the editor's terminal run `bash scripts/owner-link.sh`. It makes a new link and the old one stops working |

## Give the agents a memory (Hindsight)

Optional. With [Hindsight](https://github.com/vectorize-io/hindsight) the agents remember what people said on earlier tasks. You tell an agent something once, in a comment; later another agent of the same organization knows it, on another task.

- Saved are the comments on tasks that are given to an agent, and the comments agents write.
- At the start of a task the agent looks in its memory.
- Each organization has its own memory. One does not see another's.

### Switch it on

You need a running Hindsight app in DevPanel. There is nothing to set up inside Paperclip: the app does it when it has these two values.

| Name | Value |
|---|---|
| `PAPERCLIP_MEMORY_URL` | the address of the Hindsight app; without `https://` it is added |
| `PAPERCLIP_MEMORY_TOKEN` | its token: in the Hindsight project under **Secret Managers**, `HINDSIGHT_API_TENANT_API_KEY` |

1. In this Paperclip's project in DevPanel open **Secret Managers** and add a set with the two names and values. An app reads one set only: if it already has one, add the two to that set and keep what is in it. A Paperclip that StackRun hands out has one, named after the app's id; without it nobody gets in from StackRun any more.
2. Choose the set as **Secret Manager** when you create the application. For an application that exists, choose it on its configuration page and press **Apply Configuration** (an app without the file `VERSION` is updated first, see [Versions and updates](#versions-and-updates)).
3. Become the owner and make your organization. Its memory is on within a minute. A new organization later gets its own the same way.

### What you will see

| Where in Paperclip | What is there |
|---|---|
| **Plugins**, then **Connections** | **Memory**, open to all agents, with two tools: `recall` (look something up) and `retain` (keep something), and an instruction that tells agents to look first. It is called **Memory (Hindsight)** when you already have something else called Memory |
| **Plugins**, and **Settings**, **System plugins** | **Hindsight Memory**, the plugin that saves the comments. It has a **Connect** button: pressing it changes nothing for the agents, they get their tools from **Memory** |
| Secrets of the organization | **Hindsight token** |

If somebody had already connected this Hindsight by hand (the same memory), no second connection is made: that one is taken over. It gets the app's address and token, and is then open to all agents with `recall` and `retain`, whatever had been chosen for it before.

### What you can change

These stay as you leave them, also after a restart and an update:

- the instruction of **Memory**;
- **Memory** switched off or deleted, for one organization. The agents then have no memory, but the plugin goes on saving new comments;
- **Auto-retain Issue Comments** switched off in the plugin's settings, and the plugin's other settings;
- the plugin uninstalled.

These are put back within a minute: the address and the token in the plugin and in the connections, one memory for each organization (**Bank Granularity**), that the secret **Memory** signs in with is switched on (**Hindsight token**, unless you had connected it by hand before), and that Hindsight offers agents `recall` and `retain` only, never the tools that delete.

A newer version of this app upgrades the plugin, and replaces the instruction if you did not edit it.

### Switch it off

Set `PAPERCLIP_MEMORY_URL` to `off` in the set and press **Apply Configuration**. **Memory** and the plugin are switched off and nothing is deleted. With an address again, what was switched off this way is switched on again.

Taking the two values away does **not** switch it off. Nothing changes then: Paperclip keeps the token and the agents go on using the memory. This way an upgrade that forgets the set does not cost you your memory.

### Is it working

`https://<the app's address>/api/health` has `memory` and `memoryCheckedAt` (when it was last checked, every five minutes). The reasons are in `.logs/paperclip.log`, on lines with `[starter] memory:`.
A failed save shows only when Hindsight gives up on it, after some tries of its own: that can take several minutes.

With more than one organization, Paperclip itself writes `startup config delivery rejected — single-tenant plugin configured for multiple companies` in the same log when it starts. It is harmless: the plugin reads each organization's settings when it needs them.

| `memory` | What it means and what to do |
|---|---|
| `on` | It works |
| `off` | Switched off, or the app never got the two values |
| `waiting for an organization` | Become the owner and make an organization |
| `setting up` | Wait a minute or two. If it stays, read the log |
| `failing: address or token missing` | The app lost one of the two values. Give it the set again. Memory goes on meanwhile |
| `failing: not checked for 15 minutes` | The part that sets up memory is not running. Restart the app, then read the log |
| `failing: Paperclip refused the setup` | Read the log. One cause: your organization already used both names, **Memory** and **Memory (Hindsight)**, for connections of its own. Paperclip keeps both names also after you delete or rename those connections, so the setup cannot make a memory in that organization. The other organizations' memory goes on working, but `/api/health` says this until that organization is archived. The other cause: the Hindsight answers the setup, but Paperclip cannot use the **Memory** connection. The log then has a line like `could not have Paperclip check the connection <id> of <organization> again: Paperclip: POST /api/tool-connections/<id>/health-check -> 502 Remote app returned HTTP 401`, ending in Paperclip's own reason. It is tried again, at most five minutes apart |
| `failing: plugin not running` | Restart the app, then read the log |
| `failing: not reachable` | The Hindsight does not answer. Check that its app runs and that the address is right |
| `failing: token refused` | The token is not this Hindsight's. Correct it in the set and press **Apply Configuration** |
| `failing: AI key refused` | The Hindsight app's own AI key is wrong, or its limit is used up. Correct that in the Hindsight. Comments from this time are saved afterwards |
| `failing: last save failed` | Read the log. It is tried again |

### Comments from before, and those that were missed

When memory comes on, the newest 200 comments of each organization that were written before are saved too, one after another in the background. Paperclip's own notices on a task are not comments anybody made, and are not saved. So are comments that could not be saved, once saving works again, and the newest 200 again for a new Hindsight at another address.

- While the plugin or **Auto-retain Issue Comments** is switched off, nothing is saved, and what was written then is not saved later.
- While only **Memory** is switched off, the plugin still saves new comments. To stop that too, switch **Auto-retain Issue Comments** off.
- A comment is left out, with a line in the log, when Hindsight refuses its content, or when it failed three times while other saves succeeded.
- A comment that failed three times is tried at most once an hour until another save succeeds.

### What it costs

Hindsight calls an AI for each comment it saves, and again for its own work on what it saved. Its app's AI key pays for that. The comments from before count too: up to 200 for each organization.

## An app that comes with its own AI key

DevPanel can make this app with an AI key of its own. A Paperclip that StackRun starts can be made this way. Nothing has to be entered:

- **AI key.** Each organization gets a connection named "Included with this app" as soon as it is made, so Paperclip's "Connect a model" has a key to offer: choose **Claude**, then `claude-haiku-5-5`, then **Connect**. The app makes this connection once for each organization (`scripts/ai-key.js`); if you delete it or switch it off, it does not come back. Agents without any connection work on the app's key too.
- **The model.** Paperclip's own default is `claude-opus-5-5`, which would use up the key's limit much sooner. So an agent on this connection whose model is left at "Default" gets `claude-haiku-5-5`, within a second when you add it and within half a minute when another agent does. Another model that you choose for an agent stays.
- **Your own AI key.** An app with a team has a page for it (see "Give it a team of agents"). In any other, connect it in Paperclip and select it for the agent: that agent then uses your key and your provider. Agents for which you do not select it stay on the app's key. A key you type into an agent's environment by hand also needs `ANTHROPIC_BASE_URL` there (`https://api.anthropic.com` for Anthropic itself), because otherwise the app's address for AI stays.
- **A new key for the app.** Change `DP_AI_VIRTUAL_KEY` in the app's settings and press **Apply Configuration**: it goes into the same connection. A new `DP_AI_BASE_URL` gives a new connection, which you then select for the agents that are there.
- **Subscriptions only.** In an organization's settings, **AI billing policy** can be set to **Subscription only**. The app's key counts as a paid key, so agents on it stop working until you allow API keys there again. The memory goes on.
- **Your own key for the whole app.** When the app's settings have any of `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `ANTHROPIC_MODEL`, `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_CODE_USE_BEDROCK` or `CLAUDE_CODE_USE_VERTEX`, the app's key is not used at all, and no connection is made. One that was made before stays until you delete it.
- **When its budget is used up.** The gateway then refuses the agents' work, which Paperclip shows only after some minutes and without a word of the budget. So an app that another program made (see below) looks for itself, from the moment its owner first came in with a ticket: while an agent works on the app's key, and once after the last one stopped, it asks the gateway every 15 seconds for its list of models, which costs nothing and is refused as well. A failed run that names the budget says it too, for a gateway that gives the list all the same. From then on every task on which somebody works gets one notice, "The AI work included with this app is used up, so the agents cannot go on", which starts no agent (a task page that is open just then shows it after a reload, or at the next change of the task), and the program that made the app is told (`ai`, under "Give a running app its memory"). `scripts/used-up.js` does this and keeps what it knows in `.paperclip/used-up.json`, without the key. A new `DP_AI_VIRTUAL_KEY` begins anew.

## Creating it from another program

A program that creates the app can hand over the owner link itself, so that nobody needs the editor. It makes a random token, gives the app the variable `PAPERCLIP_OWNER_TOKEN_SHA256` with the token's SHA-256 in lower-case hex, and keeps the token. The owner link is `https://<the app's address>/invite/<token>`. It works once, for 30 days, and no `owner-link.txt` is made.

It can also let the person in without a password, which is what StackRun does: it sends the browser to `https://<the app's address>/_stackrun/enter?t=<ticket>`. The ticket holds the token and the person's email, sealed with the token's SHA-256, and works once, within a minute (`seal` in `scripts/enter.js` makes one). The first time the app registers the person and makes them the owner, later it signs them in again, also on another browser. The password it gives them is made from the token; if they change it, they get Paperclip's own sign-in. A ticket that is not good gets a page that says to open the app from StackRun, and `.logs/paperclip.log` says why, on a line with `[starter] enter:`.

Once somebody has come in that way, Paperclip's pages lead back to the address given in the ticket by themselves when the hour is over or the app has stopped answering, so nobody is left at an error page (`scripts/back.js`). Nothing is added to what Paperclip shows. In Paperclip's folder, `.paperclip/`, the front keeps `used.json`, the random values of the tickets used lately so that a restart does not let one in twice, and `entered.json`, the end of the hour and StackRun's page from the last good ticket, for the way back. `https://<the app's address>/_stackrun/state` answers `{"left": <seconds>, "page": "<address>"}`, both `null` before the first ticket; an app without this way in answers with Paperclip's own page there.

To know when to open it, ask `https://<the app's address>/api/health` and read `ownerInvite` in the JSON answer:

| `ownerInvite` | Meaning |
|---|---|
| `pending` | The invitation is not stored yet, or it has expired. For an expired one, give the app a new token and restart it |
| `stored` | The owner link works |
| `failed` | The invitation could not be stored. It is tried again when the app restarts; the reason is in `.logs/paperclip.log` |
| `owned` | An owner has registered |

While Paperclip is being installed or started, the answer is a page with status 503, not JSON: ask again later.

A ticket can also lead into the app's VS Code, which DevPanel runs at `https://cs-<the app's address>` behind a password: one that holds `g`: `"code"` gets a page that signs its reader in there by itself. No address, file or log line holds the password, only that one answer, which nothing keeps. VS Code opens on `.paperclip/files-by-task`, a folder of links that is made anew at each press: the files of each task under its number and title, and what an agent wrote outside a task under the agent's name. A task that begins later is in it after the next press. This works also while Paperclip does not run. So that VS Code does not ask whether to trust these files, its setting `security.workspace.trust.enabled` is `false` unless the app has settings for it already. Nothing else is open beside the files: the address leaves out the welcome page, and `.vscode/settings.json` in that folder, which is not shown, switches off the chat with its sign-in there and nowhere else. Whether an app can do this is in the answer to `state` below (`editor`); in one that cannot, such a ticket leads to Paperclip.

### Give a running app its memory

Such a program can also connect the running app to a Hindsight and take it off again, without a restart; what agents are doing goes on, and they have the memory from their next run. It sends `POST https://<the app's address>/_stackrun/memory` from its server. The body is one sealed message as `text/plain`, never as JSON: an app without this door hands it on to Paperclip, which writes the JSON it refuses into its log.

A message is made as a ticket is, under another word: `seal(<the token's SHA-256>, message, undefined, 'stackrun memory v1')` in `scripts/enter.js`. It works once, within a minute, and one from before a restart of the app is refused: make a new one for each try. It holds:

| Field | Value |
|---|---|
| `t` | the owner token |
| `i` | the time it was made, in milliseconds |
| `n` | 16 random bytes in base64url |
| `a` | what to do: `connect`, `off` to take the memory off, or `state` to ask how it stands |
| `u` | to connect: the Hindsight's address, with `https://` |
| `k` | to connect: the Hindsight's token |

The answer is JSON and always has `answer`. It is not sealed and holds no token.

| Status | `answer` | Meaning |
|---|---|---|
| 200 | `taken` | The app does it now. Sent again for the memory the app has already, it changes nothing |
| 200 | `state` | How the memory and the app stand, in the fields below |
| 200 | `own setting` | The app has a memory, or `off`, in its own settings (see "Switch it on"). That wins, and nothing was changed |
| 200 | `address refused` | Not `https`, a port, a number or a single word as the host, a host that ends in `.svc`, `.local`, `.internal` or `.localhost`, or the app itself. An app whose own address is `localhost` takes these. No app takes an address with a user, a password, a `?` or a `#` part |
| 403 | `refused` | Not a good message. The reason is in `.logs/paperclip.log`, on a line with `[starter] memory door:` |

`own setting` and `address refused` leave a line there too, without the address. A name that only a cluster knows can look like any other, as `kubernetes.default` does. It is taken, and nothing is sent there: over `https` the other side first has to show a certificate for that name.

Any other answer does not come from the door. A page with 404 (`Cannot POST /_stackrun/memory`) means that the app has none: it is older, or has no `PAPERCLIP_OWNER_TOKEN_SHA256`. A page with 503 is such an app while Paperclip is not up. An app with a door answers also then.

What became of a message that was taken is asked with `state`, as in `{"answer":"state","memory":"on","address":"https://<the Hindsight>","rows":["paperclip::<id>"],"ai":"on","editor":"on"}`:

- `ai` is about the AI key that came with the app: `on`, or `used up` once its budget is. It is missing when that says nothing about the agents: the app has no such key, they all work on others, or nobody came in with a ticket yet. An app whose memory is an `own setting` says this and the next one too.
- `editor` is `on` when a ticket can lead into VS Code now, and missing when not: the app has none, it asks for no password, it does not run, or the app has a team that stands beside another app.
- `address` is the Hindsight the app was given, or `null` when it has none from the door.
- `rows` are this app's rows in the Hindsight's list of banks, one for each organization, oldest first. Empty while there is no organization, no memory, or the app has not looked since the last message.
- `memory` has the words of `/api/health`, and is never about the Hindsight the app had before:

| `memory` | Meaning here |
|---|---|
| `on` | Connected, and it works |
| `waiting for an organization` | It works, and begins with the first organization |
| `setting up` | With an address: it is being connected, or the app has started again and has not looked yet. Without: it is being taken off, and agents may still have it |
| `off` | Without an address: there is none, or it is off by now. With one: its owner switched it off inside Paperclip |
| `failing: not reachable`, `failing: token refused` | The Hindsight does not answer, or does not take the token. When it does again, this changes by itself. Until a new Hindsight has answered, agents keep the tools of the one before |
| another `failing: ...` | See "Is it working" |

The address and the token are in `.paperclip/memory-door.json`, which only the app's own user can read and which is kept over a restart and a pause. A Hindsight given this way is asked every 30 seconds, however long it did not answer. Its state is in `/api/health` as for any other (see "Is it working").

### Give it a team of agents

Whoever makes the app can have a team wait in it: a company with agents, a project and tasks, which belongs to the first person who comes in with a ticket (see above). In an app without `PAPERCLIP_OWNER_TOKEN_SHA256` nothing of this happens.

An app that StackRun made has a team without any setting, when an AI key came with it and its settings say nothing about Claude: the seven agents in the folder [team](team). They work in `work/`, which is kept over a restart, and on the included key only. A website that they make there opens at an address of its own, `/_site/<key>/<its folder>/`, which the CEO names: it needs no sign-in, so its owner can pass it on, and it runs apart from Paperclip. All websites of an app have the same key: who has the address of one can open the others by the names of their folders. Of a website everything in its folder is shown but hidden files; what is in no such folder is not. The CEO may hire others. An app from before 1.4.0 gets no team when its code is updated, and works as before.

| Name | Value |
|---|---|
| `PAPERCLIP_TEAM_DIR` | `none` for a Paperclip in which nobody waits (decided at the first start: a team does not come later), or the folder with another team, in the form in which Paperclip exports a company (`COMPANY.md`, `.paperclip.yaml`, `agents/`, `projects/`, `tasks/`) |
| `PAPERCLIP_TEAM_WORK` | the folder in which the project's agents work; it is made if it is not there. Its websites are shown at `/_site/<key>/`, unless the team stands beside an app. In the team's files `{{work}}` stands for it, and `{{site}}` for that address |
| `PAPERCLIP_TEAM_HOME` | for a team that stands beside an app: the app's address, for which `{{app}}` stands in the team's files. Then no ticket leads into VS Code |
| `PAPERCLIP_TEAM_OWN_KEY` | `off` for a trial that shall work on its included AI key only: the page for an own key takes none. With anything else, or without it, the page is open; for the team that comes without a setting it is `off` |

In `.paperclip.yaml`, `{{connection}}` and `{{grant}}` stand for the AI key that came with the app (see "An app that comes with its own AI key"), which such an app has to have.

- **Before anybody comes** the team is loaded once, by a technical user that has no password anybody knows. This takes some seconds after Paperclip is up, and costs nothing: the agents are paused. Until it is through, everybody gets the page that says Paperclip is starting, and `ownerInvite` is `pending`, or `failed` when the owner's invitation could not be stored: then nothing is loaded before a restart. A load that was cut off is taken away and done again at the next start. A team that is there is never touched, whatever became of it.
- **Until the first ticket** the app's address shows only a page that says to open the team from StackRun, and passes nothing on to Paperclip but the question at `/api/health`: Paperclip lets everybody who reaches it make an account. For the same reason the Paperclip of such an app listens inside its own pod only (`PAPERCLIP_BIND=loopback`), and the technical user's address is one that only this app can work out.
- **The first ticket** gives the technical user's place in the company to its person, sets the agents going and opens the first task that is not done. To set an agent going, Paperclip asks the AI one short question. The agent that has nobody above it is asked last, when the others are awake or after 10 seconds, so that there is somebody for the work it hands on. What the person wrote meanwhile is started as soon as it is awake. Agents for which the AI refuses the question are asked again once a minute.
- **After a pause or a restart** no agent goes on by itself. What was running is closed, its task goes back to "Backlog", and a comment in the task starts it again. An app without a team keeps Paperclip's own behaviour.
- **A task that Paperclip leaves lying** goes on within a minute. Paperclip wakes an agent when the task it waits for is done, but refuses that when the other agent has not quite ended, and may then not come back to it. The app looks for such tasks and starts them again. A task that waits for something else is left alone.
- **How the team is** a program in the same pod can ask with `GET http://127.0.0.1:<PORT>/_stackrun/team`. The answer is `{"loaded": true or false, "key": "included" or "own", "trouble": ..., "ownKey": true or false}`. `loaded` is true from the moment `ownerInvite` in `/api/health` is `stored`, and stays so once it is `owned`; while Paperclip does not answer, as after a restart, it is false. `trouble` is `null`, or the reason why the agents do not work: "not started" (the agent that leads the others is still off: the AI has refused its first question, or not answered it for a minute), "dollar" (the budget of the included key is used up), "refused" or "no money" (what the provider said of the key when a task last used it). `ownKey` is false when `PAPERCLIP_TEAM_OWN_KEY` is `off`. Anybody else gets a 404.
- **A key of its owner's own.** The page "Use your own key", `/_stackrun/key`, puts all of the team's agents on a key of Anthropic or OpenRouter, from their next task on and without a restart. A ticket that holds `g`: `"key"` leads there. The key is first checked at its provider, by a question that costs nothing, and nothing changes when it is refused. The page also takes the key out again: it is then deleted here, and the team works on the included one. The page opens only for the person the team belongs to. An agent that this person has put on another connection in Paperclip stays on that. With `PAPERCLIP_TEAM_OWN_KEY=off` the address only says that the trial works on its included dollar, what is sent to it is not read, and such a ticket leads to the open task. Paperclip's own settings are not closed by it.

`scripts/team-db.js` holds everything that is read and written in Paperclip's own tables for this. When you update Paperclip, go this whole way once with the new one before it goes out. `scripts/used-up.js` and `scripts/task-files.js` read its tables as well, and the first writes the notice: let a key be used up and open VS Code with the new one too.

## Pausing

Pausing keeps everything Paperclip stores. Accounts and companies are in PostgreSQL; settings, files, installed plugins and the sign-in secret are in `.paperclip/`, which git ignores. After resuming, Paperclip takes one to two minutes to start.

## Versions and updates

At each start, `.logs/paperclip.log` gets a line that says which version runs, which Paperclip is in it, and where you read what changed:

```
[starter] paperclip-app 1.4.2, Paperclip 2026.1221.0. What changed: https://github.com/devpanel/paperclip-app/releases
```

`cat VERSION` in the app's folder shows the version that the next start runs. An app without that file is from before 1.0.0. Nothing tells you that a newer version is out: look at the [releases page](https://github.com/devpanel/paperclip-app/releases).

| The new number | For example | What it means for your app |
|---|---|---|
| MAJOR | 1.4.2 to 2.0.0 | You have to do more by hand than the usual update below. The release says what |
| MINOR | 1.4.2 to 1.5.0 | It has a new ability or a new Paperclip |
| PATCH | 1.4.2 to 1.4.3 | It has a fix |

An app keeps its version until you fetch another one. But when DevPanel deploys the app again, it brings the newest code of the branch the app was made from (`develop` has a version first, `main` later), also over a version you went back to. **Apply Configuration**, a pause and a restart do not. An app made from `main` that is on a version `main` does not have yet stays on it until `main` has it, if its files are still there: the deployment's `git pull` ends with "Need to specify how to reconcile divergent branches" and changes nothing.

In DevPanel's console, on the page of the app:

- To restart it: **Overview**, **Pause**, and once it is paused, **Unpause**.
- To have it deployed again there is no button while it runs. **Danger Zone**, **Deactivate Application** deletes its database and usually its files too, with everything in Paperclip and the copy you make below; only then does its page have the steps that end with **Deploy Application**. So do not use it to update.

### Update to a version

Everything here is typed in the code editor's terminal, in the app's folder.

1. Note down the version you have, and copy the database. An app without the file `VERSION` has no number: note down what `git log -1 --format=%h` prints.

   ```bash
   cat VERSION 2> /dev/null || git log -1 --format=%h
   sudo apt-get update && sudo apt-get install -y postgresql-common
   sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
   . scripts/env.sh
   sudo apt-get install -y postgresql-client-$(psql "$DATABASE_URL" -Atc 'show server_version_num' | cut -c1-2)
   pg_dump "$DATABASE_URL" -Fc -f .paperclip/before-update.dump
   ```

   The middle lines fetch a `pg_dump` as new as the database server: the one in the container image is older and refuses.
2. Get the version. For another one than 1.4.2, put its number in both places:

   ```bash
   git fetch https://github.com/devpanel/paperclip-app.git tag v1.4.2 && git reset --keep v1.4.2
   ```

   The address is in the command because DevPanel can remove it from the app's git. If you edited a file that the version changes too, git says so and changes nothing. What you committed in the app's folder is left out as well, and git does not say so: `git branch mine` before the command keeps it.
3. Restart the app. A new Paperclip is installed once, which takes a few minutes, and brings the database up to date by itself. If it cannot be installed, the log has the reason and a line with the Paperclip that was asked for and the one that is in the folder. It is tried again by itself.

From 2026.1214.0 to 2026.1221.0 a small app kept all its data and its agent went on working (tried on 2026-12-27).

If your app was made from your own copy of this repository, these commands would leave out what you changed there. Bring the version into your copy instead, and fetch that: `git pull <the address of your copy> $(git branch --show-current)`.

### Go back to a version

Fetch the version you had, and restart the app. An app from before 1.0.0 goes back to exactly the code it had with `git reset --keep <what you noted>`, without a fetch. If you noted nothing, 0.9.0 is the last code from that time:

```bash
git fetch https://github.com/devpanel/paperclip-app.git tag v0.9.0 && git reset --keep v0.9.0
```

The database stays as the newer Paperclip made it. From 2026.1221.0 back to 2026.1214.0 the same small app still worked with all its data. For a later Paperclip, its release says whether the way back was tried.

Should the older Paperclip not work with that database, put the copy back. What was made since the copy is lost. Run the four middle lines from above again, because a restart removes what they fetched, then these, and restart the app:

```bash
pkill -f 'scripts/(run|memory|ai-key|owner-link)|bin/paperclipai'   # stops Paperclip until the restart
psql "$DATABASE_URL" -c 'drop owned by current_user' && pg_restore --no-owner --single-transaction -d "$DATABASE_URL" .paperclip/before-update.dump
```

### When you change this repository

- Whoever opens a pull request into `develop` that changes what an app gets raises the number in `VERSION`, and writes an entry at the top of `CHANGELOG.md` that names the Paperclip. What an app gets is every file here except `README.md`, `CHANGELOG.md`, `.gitignore` and `.gitattributes`.
- When it is merged, the merge gets a tag, `v` and the number, and a GitHub release that says what changed and what has to be done by hand. With a new Paperclip it also says whether the way back was tried. A number that is out never gets other code.
- This repository had another name before 1.0.0. GitHub leads the old address here, and apps made with it get their code that way. So the old name is never given to another repository.
- `overrides` in `package.json` gives Paperclip's agents Claude Code 2.1.328. From npm, Paperclip 2026.1221.0 comes with 2.1.257, and Claude Opus 5.5 needs 2.1.280 or newer. 2.1.328 is the version Paperclip's own build uses. When you update Paperclip, try it without this line first.
- `postgres` in `package.json` is for the scripts here. Paperclip has a copy too, but keeps it where they do not find it.

## How it starts

DevPanel runs `.devpanel/custom_package_installer.sh` each time the container starts. That starts `scripts/run.sh` in the background, which keeps two things running:

- `scripts/front.js` answers on the app's address. It passes visitors on to Paperclip, or shows a page that says what is going on while Paperclip is not up.
- `scripts/start.sh` installs Paperclip when needed and runs it on the next port. It connects to PostgreSQL with encryption, which DevPanel's database servers require; set `PGSSLMODE=disable` for a server without it.

An app that has, or had, the two memory values, or was made with an owner token, also gets `scripts/memory.sh`. Without the values it waits for a memory to come through the door. Then it waits for Paperclip to be installed, then runs `scripts/memory.js`, which looks after the memory for as long as the app runs, and runs it again if it stops.

An app with an AI key of its own that was made with an owner token also gets `scripts/used-up.sh`, which looks whether that key is used up.

An app with a team gets `scripts/team.sh`, which loads it and is then done. In such an app `scripts/start.sh` also closes what was running when the app stopped, before it starts Paperclip.
