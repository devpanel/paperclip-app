'use strict';
// Watches the budget of the AI key that came with the app, for whoever works in it and for StackRun. The gateway tells
// nobody that a key is used up, but then it refuses the list of models too, and to ask for that costs nothing. A later
// gateway may give the list all the same: then the error of a failed run says it.
// No file, log line or answer of ours holds the key or what the gateway said.
const crypto = require('crypto');
const fs = require('fs');
const { NAME: INCLUDED } = require('./ai-key.js');
const { troubleIn } = require('./own-key.js');
const save = require('./save.js');

const FILE = '.paperclip/used-up.json';
const NOTICE = "The AI work included with this app is used up, so the agents cannot go on. Everything here stays open as long as the app runs.";
// All three are chosen, not measured.
const EVERY = 15000;
const LIMIT = 5000;
const PAUSE = 5000;

const mark = (key) => crypto.createHash('sha256').update(key).digest('hex');
// The budget of the team behind the keys is not the app's dollar.
const isUsedUp = (text) => troubleIn(text) === 'dollar' && (/\bkey=/i.test(text) || !/\bteam=/i.test(text));

// What is known of this key: { key: its checksum, since: up to when runs were looked at (ms), usedUp: when it was found to
// be (ms) or null, told: the tasks that have the notice, own: whether everybody works on another key }.
function known(key, file) {
  try {
    const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
    return kept.key === mark(key) ? kept : null;
  } catch {
    return null;
  }
}

// For StackRun: "on", "used up", or nothing where that says nothing about the app's agents.
function answer(key, file = FILE) {
  const kept = key ? known(key, file) : null;
  if (!kept || kept.own) return undefined;
  return kept.usedUp ? 'used up' : 'on';
}

// Gives the function that looks once.
function watch({ sql, key, url, file = FILE, log = (line) => console.log(`[ai key] ${line}`) }) {
  let state = known(key, file) ?? { key: mark(key), since: Date.now(), usedUp: null, told: [] };
  // Agents of Claude that nobody has given a key of their own, neither as a connection nor among their variables.
  const included = sql`a.adapter_type = 'claude_local'
    and coalesce(a.adapter_config->'env'->>'ANTHROPIC_API_KEY', a.adapter_config->'env'->>'ANTHROPIC_AUTH_TOKEN', a.adapter_config->'env'->>'CLAUDE_CODE_OAUTH_TOKEN') is null
    and (a.runtime_config->'aiConnection'->>'connectionId' is null
      or exists (select 1 from tool_connections c where cast(c.id as text) = a.runtime_config->'aiConnection'->>'connectionId' and c.name = ${INCLUDED}))`;

  // Any other answer, and none, says nothing of the budget.
  async function refused() {
    try {
      const said = await fetch(`${url}/v1/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(LIMIT) });
      const text = await said.text();
      return !said.ok && isUsedUp(text);
    } catch {
      return false;
    }
  }

  function keep(change) {
    const next = { ...state, ...change };
    if (JSON.stringify(next) === JSON.stringify(state) && fs.existsSync(file)) return;
    save(file, next);
    state = next;
  }

  // Once on each task on which somebody has worked since. As a notice of Paperclip's own kind it has no person or agent for
  // its writer, and as a row it starts nobody: only Paperclip's API does. The tasks are kept, because Paperclip empties a
  // comment that its reader deletes; the row counts too, should this stop between the two.
  async function tell() {
    const tasks = await sql`select i.id, i.company_id as company,
        exists (select 1 from issue_comments c where c.issue_id = i.id and c.author_type = 'system' and c.body = ${NOTICE}) as told
      from issues i where exists (select 1 from heartbeat_runs r join agents a on a.id = r.agent_id
        where (r.issue_id = i.id or r.context_snapshot->>'issueId' = cast(i.id as text))
          and (r.status = 'running' or r.finished_at >= ${new Date(state.usedUp)}) and ${included})`;
    for (const { id, company, told } of tasks.filter((task) => !state.told.includes(task.id))) {
      if (!told) await sql`insert into issue_comments (company_id, issue_id, author_type, body) values (${company}, ${id}, 'system', ${NOTICE})`;
      keep({ told: [...state.told, id] });
    }
  }

  return async () => {
    const now = Date.now();
    const agents = await sql`select ${included} as included from agents a where a.status <> 'terminated'`;
    const own = agents.length > 0 && !agents.some((a) => a.included);
    let { since, usedUp } = state;
    if (!usedUp) {
      // At work now, or since the last look.
      const runs = await sql`select r.status, r.error, r.finished_at as ended from heartbeat_runs r join agents a on a.id = r.agent_id
        where (r.status = 'running' or r.finished_at >= ${new Date(since)}) and ${included}`;
      const failed = runs.find((r) => r.ended && isUsedUp(r.error));
      if (failed) usedUp = failed.ended.getTime();
      else if (runs.length && await refused()) usedUp = now;
      // The database counts in smaller steps than a millisecond.
      since = Math.max(since, ...runs.filter((r) => r.ended).map((r) => r.ended.getTime() + 1));
      if (usedUp) log(`the included key is used up, found at ${new Date().toISOString()}`);
    }
    keep({ since, usedUp, own });
    if (usedUp) await tell();
  };
}

async function main() {
  // Before anybody came in nobody works, and the connection to the database server is closed when nobody does.
  while (!fs.existsSync('.paperclip/entered.json')) await new Promise((ok) => setTimeout(ok, PAUSE));
  // The times are those of ai-key.js: chosen, not measured.
  const sql = require('postgres')(process.env.DATABASE_URL, { max: 1, connect_timeout: 10, idle_timeout: 5 });
  const look = watch({ sql, key: process.env.DP_AI_VIRTUAL_KEY, url: process.env.DP_AI_BASE_URL });
  let trouble;
  for (;;) {
    const began = Date.now();
    try {
      await look();
      trouble = undefined;
    } catch (error) {
      // Paperclip makes its tables at its first start. Said once: it is tried again anyway.
      const why = error.code || error.name;
      if (why !== trouble) console.log(`[ai key] the included key's budget is not looked at: ${why}`);
      trouble = why;
    }
    await new Promise((ok) => setTimeout(ok, Math.max(0, began + EVERY - Date.now())));
  }
}

if (require.main === module) main();

module.exports = { answer, watch };
