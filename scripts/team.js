'use strict';
// The front's part of a team from a folder, which scripts/team-load.js loads: nobody comes in before it is whole, the
// first person with a ticket gets it, and then its agents are set going. How it stands is said to the program beside this
// one: GET /_stackrun/team.
const actAs = require('./act-as.js');
const { NAME: INCLUDED } = require('./ai-key.js');
const { connect } = require('./team-db.js');

// Paperclip asks the AI one short question for each agent before it lets them work: five took 5 s. A person waits this long
// for it at the most.
const WAIT = 10000;
// What was refused is asked again after a minute, to spare the AI. Where Paperclip goes on asking by itself it is only
// looked at.
const AGAIN = 60000;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const log = (line) => console.log(`[starter] team: ${line}`);

// target: where Paperclip listens.
module.exports = function team(target) {
  let connected;
  // Not before it is asked for: npm may still be bringing the package that it needs.
  const db = () => { connected ??= connect(); return connected; };

  let whole = false;
  // Once it is, it stays so: the owner can do with it what they like.
  async function loaded() {
    try {
      whole ||= (await db().load()).loaded;
    } catch { /* Paperclip has no tables yet, or the database does not answer */ }
    return whole;
  }

  // One look at the agents that are off. Answers after how long to look again, 0 when there are none. `off`: some were seen;
  // `late`: and waited for in vain.
  let off = false;
  let late = false;
  async function look() {
    if (!(await loaded())) return AGAIN;
    const { owner, agents } = await db().asleep();
    const does = (work) => actAs({ db: db(), name: 'team start', port: target.port }, owner, work);
    if (!agents.length) {
      // What was written to them meanwhile started nobody, and Paperclip does not come back to it.
      const wishes = off ? await db().wishes() : [];
      if (wishes.length) await does(async (ask) => { for (const task of wishes) await ask('PATCH', `issues/${task}`, { status: 'todo' }); });
      if (off) log('the agents are ready');
      off = false;
      late = false;
      return 0;
    }
    off = true;
    const calls = agents.filter((agent) => agent.call);
    if (calls.length) await does(async (ask) => { for (const { id, call } of calls) await ask('POST', `agents/${id}/${call}`, {}); });
    let now;
    for (let left = WAIT; left > 0; left -= 250) {
      await sleep(250);
      now = (await db().asleep()).agents;
      if (!now.length) return look();
      if (now.every((agent) => agent.failed)) break;
    }
    if (!late) log('the AI did not answer the first question of each agent, it is asked again until it does');
    late = true;
    return now.some((agent) => agent.call) ? AGAIN : WAIT;
  }
  // One look at a time, until nobody is off any more.
  let looking = null;
  let next;
  const start = () => {
    clearTimeout(next);
    looking ??= look().catch((error) => {
      log(`the agents could not be set going: ${error.cause?.code || error.code || error.message}`);
      return AGAIN;
    }).then((wait) => {
      looking = null;
      if (wait) next = setTimeout(start, wait);
    });
    return looking;
  };
  start();

  // There is a team when whoever asks this front from outside hears so too: Paperclip is up, and its owner is in or can come.
  async function stands() {
    const health = await fetch(`http://127.0.0.1:${target.port - 1}/api/health`, { signal: AbortSignal.timeout(5000) });
    if (!['stored', 'owned'].includes((await health.json()).ownerInvite)) return { loaded: false, key: 'included', trouble: null };
    return { loaded: true, key: await db().ownKey(INCLUDED) ? 'own' : 'included', trouble: late ? 'not started' : null };
  }

  // True when the request was for this address. Everybody but a program in the same pod gets nothing.
  function answer(req, res) {
    if (!/^\/_stackrun\/team\/?(\?|$)/i.test(req.url)) return false;
    if (req.method !== 'GET' || req.socket.remoteAddress !== '127.0.0.1' || req.headers['x-forwarded-for'] !== undefined) {
      res.writeHead(404).end();
      return true;
    }
    stands().catch(() => ({ loaded: false, key: 'included', trouble: null })).then((state) => {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(state));
    });
    return true;
  }

  // Where a person goes who has come in: the open task, with the agents awake.
  async function open() {
    await start();
    return db().place().catch(() => '/');
  }

  return { loaded, answer, open, handOver: (person) => db().handOver(person) };
};
