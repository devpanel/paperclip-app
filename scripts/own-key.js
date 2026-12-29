'use strict';
// The page on which the owner of a team gives it an AI key of their own, and takes it out again: /_stackrun/key. And what
// keeps the team from working, as far as it is the key: `state`, for scripts/team.js.
// The key goes from the form into Paperclip's own store of keys, which first asks the provider about it. No address, log
// line or answer of ours holds it.
const crypto = require('crypto');
const fs = require('fs');
const actAs = require('./act-as.js');
const { NAME: INCLUDED } = require('./ai-key.js');
const save = require('./save.js');

const PATH = '/_stackrun/key';
// Whoever makes the app can switch it off, for a trial that shall work on its included key only.
const TAKEN = process.env.PAPERCLIP_TEAM_OWN_KEY !== 'off';
const PROVIDERS = {
  anthropic: { name: 'Anthropic', keys: 'https://platform.claude.com/settings/keys', begins: 'sk-ant-' },
  openrouter: { name: 'OpenRouter', keys: 'https://openrouter.ai/settings/keys', begins: 'sk-or-', routing: (models) => ({ kind: 'openrouter', protocol: 'messages', auth: 'bearer', models: models.map((id) => ({ id })) }) },
};
const connectionOf = (from) => `Your own key (${PROVIDERS[from].name})`;
const OURS = Object.keys(PROVIDERS).map(connectionOf);

// The same model has another name at OpenRouter: claude-haiku-5-5 is anthropic/claude-haiku-5.5 there. Names of another
// form, as those with a date, are not guessed.
const plain = (model) => model.replace(/^anthropic\//, '').replace(/\.(\d+)$/, '-$1');
function modelAt(from, model) {
  if (from !== 'openrouter') return plain(model);
  if (!/^claude-[a-z]+-\d+(-\d\d?)?$/.test(plain(model))) throw Object.assign(new Error('unknown model'), { json: { code: 'model_not_known' } });
  return `anthropic/${plain(model).replace(/-(\d+)-(\d+)$/, '-$1.$2')}`;
}

// ---- what a run says about the key it worked on. By its text: the status differs between versions of the gateway.
const TROUBLES = [
  ['dollar', /budget has been exceeded|budget_exceeded/i],
  ['no money', /credit balance is too low|insufficient credits|key limit exceeded|reached your specified .*usage limits/i],
  ['refused', /invalid (x-)?api[ -]key|no auth credentials|authentication_error/i],
];
const troubleIn = (error) => TROUBLES.find(([, words]) => words.test(error))?.[0] ?? null;

// When the key was last changed, and whether the included dollar was used up by then: what a run before that says is not
// about the key of now. `left`: connections of ours that could not be taken out.
const KEPT = '.paperclip/team-key.json';
function kept() {
  const none = { at: 0, dollar: false, left: [] };
  try { return { ...none, ...JSON.parse(fs.readFileSync(KEPT, 'utf8')) }; } catch { return none; }
}

async function state(db) {
  const [name, { at, dollar }] = [await db.ownKey(INCLUDED), kept()];
  const run = await db.lastRun(at);
  return { own: name, trouble: run ? troubleIn(run.error) : !name && dollar ? 'dollar' : null };
}

// ---- the change

const log = (line) => console.log(`[starter] team: ${line}`);
const known = (from) => (Object.hasOwn(PROVIDERS, from ?? '') ? from : undefined);

const REFUSALS = {
  ai_connection_api_key_rejected: 'refused', ai_connection_billing_required: 'no-money', ai_connection_rate_limited: 'busy',
  ai_connection_provider_unavailable: 'away', ai_connection_verification_timeout: 'away', ai_connection_provider_unreachable: 'away', ai_connection_verification_failed: 'away',
  model_not_known: 'model',
};

async function remove(ask, company, connection) {
  await ask('DELETE', `tool-connections/${connection.id}`);
  // Paperclip only files the connection away: the key itself is a secret of its own.
  const secret = (await ask('GET', `companies/${company}/secrets`)).find((s) => s.name === `ai-${connection.grantId}`);
  if (secret) await ask('DELETE', `secrets/${secret.id}`);
}

// Puts the team's agents on this key, or without one on the included key, and takes the one before out. Answers what could
// not be taken out: the agents work on the other key all the same.
async function change(ask, from, apiKey) {
  // The team's company is the first: its owner can make others.
  const [{ id: company }] = (await ask('GET', 'companies')).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  const { connections } = await ask('GET', `companies/${company}/ai-connections`);
  const included = connections.find((c) => c.name === INCLUDED);
  const before = connections.filter((c) => OURS.includes(c.name));
  // An agent that its owner has put on something else in Paperclip stays there.
  const agents = (await ask('GET', `companies/${company}/agents`)).filter((a) => a.status !== 'terminated' && [included, ...before].some((c) => c?.id === a.runtimeConfig?.aiConnection?.connectionId));
  const bind = (agent, model, aiConnection) => ask('PATCH', `agents/${agent.id}`, { adapterConfig: { model }, runtimeConfig: { ...agent.runtimeConfig, aiConnection } });

  let to = included;
  if (from) {
    const models = [...new Set(agents.map((a) => modelAt(from, a.adapterConfig.model)))];
    // Paperclip asks the provider now, and keeps nothing when it says no.
    const { connectionId, grantId } = await ask('POST', `companies/${company}/ai-connections`, {
      method: 'api_key', ownership: 'shared', allAgents: true, provider: from, name: connectionOf(from), apiKey, ...(PROVIDERS[from].routing && { routing: PROVIDERS[from].routing(models) }),
    });
    to = { id: connectionId, grantId };
  }
  const done = [];
  try {
    for (const agent of agents) {
      done.push(agent);
      await bind(agent, modelAt(from, agent.adapterConfig.model), { provider: from ?? 'anthropic', method: 'api_key', mode: 'shared', connectionId: to.id, grantId: to.grantId });
    }
  } catch (error) {
    for (const agent of done) await bind(agent, agent.adapterConfig.model, agent.runtimeConfig.aiConnection);
    if (from) await remove(ask, company, to);
    throw error;
  }
  const left = [];
  for (const { id, grantId } of new Map([...kept().left, ...before].map((c) => [c.id, c])).values()) {
    await remove(ask, company, { id, grantId }).catch((error) => {
      log(`a key could not be deleted, that is tried again at the next change: ${error.status ?? error.name}`);
      left.push({ id, grantId });
    });
  }
  return left;
}

// ---- the page

const escaped = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const STYLE = `
:root{color-scheme:light dark;--ink:#16181d;--soft:#5b6270;--line:#d5d9e0;--back:#f5f6f8;--card:#fff;--act:#1d4ed8;--bad:#a32a12;--good:#17653a}
@media(prefers-color-scheme:dark){:root{--ink:#eceef2;--soft:#a3abb9;--line:#3a404b;--back:#14161a;--card:#1c1f25;--act:#8fb0ff;--bad:#ff9d85;--good:#7ed6a4}}
*{box-sizing:border-box}
body{margin:0;background:var(--back);color:var(--ink);font:16px/1.55 system-ui,sans-serif}
main{max-width:34rem;margin:0 auto;padding:clamp(1.25rem,6vw,4rem) 1.25rem}
h1{font-size:1.6rem;line-height:1.25;margin:0 0 .5rem}
p{margin:.5rem 0}
a{color:var(--act)}
.said{border-left:4px solid var(--bad);padding:.25rem 0 .25rem 1rem;margin:1.5rem 0}
.said.good{border-color:var(--good)}
.said p:first-child{font-weight:600}
form{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:1.25rem;margin:1.5rem 0}
form.quiet{background:none;border:0;padding:0}
fieldset{border:0;margin:0;padding:0}
legend,.label{display:block;font-weight:600;padding:0;margin:0 0 .5rem}
.from{display:flex;align-items:center;gap:.6rem;min-height:44px}
.from label{flex:1;padding:.6rem 0}
.from a{display:flex;align-items:center;min-height:44px}
input[type=radio]{width:1.15rem;height:1.15rem;margin:0;accent-color:var(--act)}
.label{margin-top:1rem}
input[type=password]{width:100%;min-height:48px;padding:.6rem .8rem;border:1px solid var(--soft);border-radius:8px;background:var(--card);color:var(--ink);font:inherit}
button{min-height:48px;margin-top:1.25rem;padding:.6rem 1.25rem;border:0;border-radius:8px;background:var(--act);color:var(--card);font:inherit;font-weight:600;cursor:pointer}
.quiet button{background:none;color:var(--act);border:1px solid var(--line);margin:0}
button:disabled{opacity:.65;cursor:progress}
:focus-visible{outline:3px solid var(--act);outline-offset:2px}
.notes{color:var(--soft);padding-left:1.2rem}
.notes li{margin:.5rem 0}`;
const SCRIPT = "for(const form of document.forms)form.addEventListener('submit',()=>{const b=form.querySelector('button');b.disabled=true;b.textContent=b.dataset.busy})";
const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${crypto.createHash('sha256').update(SCRIPT).digest('base64')}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
};

// What came of a press. Said for a key that works, or was taken out, only when it is so.
const KEPT_ALL = 'Nothing was changed.';
const RESULTS = {
  works: (p) => [`Your ${p} key works. The next task uses it.`, 'A task that has stopped goes on when you write in it.'],
  // The new key is in use, and the one before it is still kept here.
  'works-left': (p) => [`Your ${p} key works. The next task uses it.`, 'Your earlier key could not be deleted here yet. Delete it where you made it, if you do not need it any more.'],
  included: () => ['Your team works on the included key again.', 'Your own key was deleted here. Delete it where you made it too, if you do not need it any more.'],
  left: () => ['Your team works on the included key again.', 'Your own key could not be deleted here yet. Delete it where you made it, if you do not need it any more.'],
  refused: (p) => [`${p} does not accept this key.`, `${KEPT_ALL} Copy the whole key once more, or make a new one.`],
  'no-money': (p) => [`There is no money on the ${p} account of this key.`, `${KEPT_ALL} Add some there, then try again.`],
  busy: (p) => [`${p} takes no more questions from this account right now.`, `${KEPT_ALL} Try again in a minute.`],
  away: (p) => [`${p} does not answer right now.`, `${KEPT_ALL} Your key may be fine: try again in a minute.`],
  model: () => ['One of your agents works on a model that this page does not know at OpenRouter.', `${KEPT_ALL} Use a key from Anthropic.`],
  failed: () => ['Something went wrong here, not with your key.', `${KEPT_ALL} Try again in a minute.`],
  stuck: () => ['Your key could not be taken out.', 'Try again in a minute.'],
  empty: () => ['Paste your key into the field first.', ''],
  shape: () => ['That is not a whole key.', 'Copy it once more: it is one long word without spaces.'],
  from: () => ['Choose where your key is from.', ''],
};
const NOW = {
  included: () => 'Your team works on the AI key that is included.',
  dollar: () => 'The included AI dollar is used up. With a key of your own your team goes on.',
  own: (p) => `Your team works on your ${p} key.`,
  'no money': (p) => `There is no money left on your ${p} key. Add some there, or use another key.`,
  refused: (p) => `${p} did not accept your key when the team used it. Use another one.`,
  over: () => 'The included AI key does not work any more. With a key of your own your team goes on.',
};

function html({ own, trouble }, { said, from }, { task, home }) {
  const using = Object.keys(PROVIDERS).find((id) => connectionOf(id) === own);
  // A connection that the owner made in Paperclip has a name of its own.
  const name = using ? PROVIDERS[using].name : 'own';
  const now = own ? NOW[trouble] ?? NOW.own : trouble === 'dollar' ? NOW.dollar : trouble ? NOW.over : NOW.included;
  const works = ['works', 'works-left'].includes(said);
  const good = works || ['included', 'left'].includes(said);
  const so = works ? using && using === from : !good || !using;
  const result = so && RESULTS[said]?.(PROVIDERS[from]?.name);
  const chosen = from ?? using ?? 'anthropic';
  const toTask = `<a href="${escaped(task)}">Go to the task</a>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Use your own key</title><style>${STYLE}</style>
<main><h1>Use your own key</h1>
${result ? `<div class="said${good ? ' good' : ''}" role="status"><p>${result[0]}</p>${result[1] && `<p>${result[1]}</p>`}${good ? `<p>${toTask}</p>` : ''}</div>` : ''}
${result && good ? '' : `<p>${now(name)}</p>`}
<form method="post" action="${PATH}">
<fieldset><legend>Where is your key from?</legend>
${Object.entries(PROVIDERS).map(([id, p]) => `<div class="from"><input type="radio" name="from" id="${id}" value="${id}"${id === chosen ? ' checked' : ''}><label for="${id}">${p.name}</label><a href="${p.keys}" target="_blank" rel="noreferrer">Get a key there</a></div>`).join('\n')}
</fieldset>
<label class="label" for="key">Your key</label>
<input type="password" id="key" name="key" autocomplete="off" spellcheck="false" autofocus>
<button data-busy="Asking whether it works...">Use this key</button>
</form>
${using ? `<form class="quiet" method="post" action="${PATH}"><input type="hidden" name="included" value="yes"><button data-busy="Taking your key out...">Use the included key again</button></form>` : ''}
<ul class="notes">
<li>The key is checked once, which costs nothing. The check cannot tell whether there is money on the account.</li>
<li>Your key is kept here, with your AI team, and given to the agents for their work, so an agent that looks for it can find it. The better key is one that you have made only for this, with a limit on what it can spend.</li>
</ul>
<p>${result && good ? '' : `${toTask} &nbsp; `}<a href="${escaped(home)}">Back to the app</a></p>
</main><script>${SCRIPT}</script></html>`;
}

// db: gives scripts/team-db.js's connection. changed: called when the team has another key. notice: front.js's own page.
function page({ db, port, changed, notice }) {
  const { origin } = new URL(process.env.PAPERCLIP_PUBLIC_URL);
  const home = process.env.PAPERCLIP_TEAM_HOME;
  const toApp = home ? `</p><p><a style="color:inherit" href="${escaped(home)}">Back to the app</a>` : '';

  // The signed-in person when they own this Paperclip, else null.
  async function owner(req) {
    const owned = req.headers.cookie && await db().owner();
    if (!owned) return null;
    // 10 s is chosen, not measured.
    const answer = await fetch(`http://127.0.0.1:${port}/api/auth/get-session`, { headers: { cookie: req.headers.cookie }, signal: AbortSignal.timeout(10000) });
    if (answer.status >= 500) throw new Error(`get-session answered ${answer.status}`);
    const id = (await answer.json().catch(() => null))?.user?.id;
    return id === owned.id ? id : null;
  }

  // Answers what came of it, as in RESULTS.
  async function press(person, form) {
    const back = form.has('included');
    const key = (form.get('key') ?? '').trim();
    // What the key says of itself counts more than what was chosen.
    const from = Object.keys(PROVIDERS).find((id) => key.startsWith(PROVIDERS[id].begins)) ?? known(form.get('from'));
    if (!back) {
      if (!key) return ['empty', from];
      // Both lengths are chosen, not measured.
      if (!/^[\x21-\x7e]{8,1000}$/.test(key)) return ['shape', from];
      if (!from) return ['from'];
    }
    const was = await state(db());
    let left;
    try {
      left = await actAs({ db: db(), name: 'team key', port }, person, (ask) => change(ask, back ? undefined : from, key));
    } catch (error) {
      const said = REFUSALS[error.json?.code] ?? (back ? 'stuck' : 'failed');
      // Not Paperclip's words: they could hold what was sent.
      log(`the key was not changed: ${error.json?.code ?? error.status ?? error.name}`);
      return [said, from];
    }
    save(KEPT, { at: Date.now(), dollar: was.own ? kept().dollar : was.trouble === 'dollar', left });
    log(back ? 'works on the included key again' : `works on an own key of ${PROVIDERS[from].name}`);
    changed();
    if (back) return [left.length ? 'left' : 'included'];
    return [left.length ? 'works-left' : 'works', from];
  }

  // One at a time.
  let queue = Promise.resolve();
  async function answer(req, res) {
    if (!['GET', 'POST'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, POST' }).end();
    let text = '';
    // Longer than any key: read to its end, and not kept whole, so that it is no key.
    if (req.method === 'POST') for await (const part of req) if (text.length < 4096) text += part;
    const person = await owner(req);
    // A form on another site is sent with the owner's cookie too, but not with our origin.
    if (!person || (req.method === 'POST' && req.headers.origin !== origin)) {
      return notice(res, ['This page is for the owner', `It opens only for the person this AI team belongs to. If that is you, open it from the bar at the top of your app.${toApp}`], 403, false);
    }
    if (req.method === 'POST') {
      const pressed = queue.then(() => press(person, new URLSearchParams(text)));
      queue = pressed.catch(() => {});
      const [said, from] = await pressed;
      return res.writeHead(303, { Location: `${PATH}?said=${said}${from ? `&from=${from}` : ''}`, 'Cache-Control': 'no-store' }).end();
    }
    const asked = Object.fromEntries(new URLSearchParams(req.url.split('?')[1]));
    const from = known(asked.from);
    const said = Object.hasOwn(RESULTS, asked.said ?? '') ? asked.said : undefined;
    const body = html(await state(db()), { said, from }, { task: await db().place(), home });
    return res.writeHead(200, HEADERS).end(body);
  }

  // True when the request was for this address.
  return (req, res) => {
    if (!/^\/_stackrun\/key\/?(\?|$)/i.test(req.url)) return false;
    if (!TAKEN) {
      // A key that is sent all the same is not even read.
      notice(res, ['This trial works on its included dollar', `It takes no AI key of your own.${toApp}`], 403, false);
      return true;
    }
    answer(req, res).catch((error) => {
      log(`the page for the key failed: ${error.code || error.name}`);
      if (res.headersSent) res.destroy();
      else notice(res);
    });
    return true;
  };
}

module.exports = { PATH, TAKEN, page, state, troubleIn };
