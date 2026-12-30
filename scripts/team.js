'use strict';
// The front's part of a team from a folder, which scripts/team-load.js loads: nobody comes in before it is whole, the
// first person with a ticket gets it, and then its agents are set going. How it stands is said to the program beside this
// one: GET /_stackrun/team. The page for an AI key of the owner's own is scripts/own-key.js.
const fs = require('fs');
const actAs = require('./act-as.js');
const ownKey = require('./own-key.js');
const { connect } = require('./team-db.js');

// Paperclip asks the AI one short question for each agent before it lets them work: five took 5 to 23 s on a busy
// PC with an AI that answers at once. After this long it is said that they are not started: chosen, not measured.
const WAIT = 60000;
// The agent that leads the others hands work on as soon as it is awake, and Paperclip refuses work for one that is off:
// so it is asked last. One that stays off holds it up for this long at the most: chosen, not measured.
const LEAD = 10000;
// What was refused is asked again after a minute, to spare the AI. Where Paperclip goes on asking by itself it is only
// looked at.
const AGAIN = 60000;
// How often it looks whether they are awake: often while somebody has just come and waits for them, then less and less,
// since each look is a question to the shared database. Chosen, not measured.
const pause = (since, late) => (late ? 5000 : since < LEAD ? 250 : 1000);
// How often it looks for tasks that Paperclip left lying. As the minute above: chosen, not measured.
const STUCK = 30000;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const log = (line) => console.log(`[starter] team: ${line}`);

// target: where Paperclip listens. notice: front.js's own page.
module.exports = function team(target, notice) {
  let connected;
  // Not before npm is through (see .installed in scripts/start.sh): a package that is asked for while npm has only half
  // of it on the disk is never found again by the same program, seen with Node 24.24.0, and this one goes on running.
  const db = () => {
    if (!connected && !fs.existsSync('.installed')) throw new Error('npm is still installing');
    connected ??= connect();
    return connected;
  };

  // What stays true once it is. A no is kept for a second, so that the shared database is not asked by each request of
  // whoever knocks here: chosen, not measured. No tables yet, or no answer from the database, is a no too.
  const known = {};
  const once = (what, ask) => () => {
    known[what] ??= ask().catch(() => false).then((is) => {
      if (!is) setTimeout(() => { delete known[what]; }, 1000);
      return is;
    });
    return known[what];
  };
  // The team is whole: from then on the owner can do with it what they like.
  const loaded = once('loaded', async () => (await db().load()).loaded);
  // It has its owner: somebody has come in with a ticket.
  const owned = once('owned', async () => Boolean(await db().owner()));

  const as = (person, name, work) => actAs({ db: db(), name, port: target.port }, person, work);
  const begin = (tasks) => async (ask) => { for (const task of tasks) await ask('PATCH', `issues/${task}`, { status: 'todo' }); };

  // Who is off. `off`: how many were it at the last look. `idle`: the leading agent, to whom a person writes, is one of
  // them, and was waited for in vain. Without one of the others the team works.
  let off = 0;
  let idle = false;
  async function look(owner) {
    const agents = await db().asleep(owner);
    if (agents.length < off) {
      // What was written to them meanwhile started nobody, and Paperclip does not come back to it.
      const wishes = await db().wishes();
      if (wishes.length) await as(owner.id, 'team start', begin(wishes));
      if (!agents.length) log('the agents are ready');
    }
    off = agents.length;
    if (!agents.some((agent) => agent.leads)) idle = false;
    return agents;
  }
  // Sets those going that are off, the leading one last. Answers after how long to do it again, 0 when nobody is off.
  // `late`: some were waited for in vain.
  let late = false;
  async function wake() {
    if (!(await loaded())) return AGAIN;
    const owner = await db().owner();
    if (!owner) return 0;
    let agents = await look(owner);
    const ask = async (leads) => {
      const calls = agents.filter((agent) => agent.call && agent.leads === leads);
      if (calls.length) await as(owner.id, 'team start', async (send) => { for (const { id, call } of calls) await send('POST', `agents/${id}/${call}`, {}); });
    };
    await ask(false);
    let led = false;
    for (let since = 0; agents.length && since < WAIT;) {
      const ms = pause(since, late);
      await sleep(ms);
      agents = await look(owner);
      if (led && agents.every((agent) => agent.failed)) break;
      if (!led && (since >= LEAD || agents.every((agent) => agent.leads || agent.failed))) {
        await ask(true);
        led = true;
      }
      since += ms;
    }
    if (agents.length && !late) log('the AI did not answer the first question of each agent, it is asked again until it does');
    late = agents.length > 0;
    idle = agents.some((agent) => agent.leads);
    if (!late) return 0;
    return agents.some((agent) => agent.call) ? AGAIN : LEAD;
  }
  // Once at a time, until nobody is off any more.
  let waking = null;
  let next;
  const start = () => {
    clearTimeout(next);
    waking ??= wake().catch((error) => {
      log(`the agents could not be set going: ${error.cause?.code || error.code || error.message}`);
      return AGAIN;
    }).then((wait) => {
      waking = null;
      if (wait) next = setTimeout(start, wait);
    });
    return waking;
  };
  // Somebody has come, or has given another key: what was in vain before counts no more.
  const anew = () => { late = false; start(); };
  start();

  async function free() {
    const tasks = await loaded() ? await db().stuck() : [];
    if (!tasks.length) return;
    await as((await db().owner()).id, 'team free', begin(tasks));
    log(`${tasks.length} task${tasks.length > 1 ? 's go' : ' goes'} on that Paperclip had refused too early`);
  }
  const watch = () => setTimeout(() => free().catch((error) => log(`could not look for tasks that are stuck: ${error.code || error.message}`)).then(watch), STUCK);
  watch();

  // There is a team when whoever asks this front from outside hears so too: Paperclip is up, and its owner is in or can come.
  async function stands() {
    const health = await fetch(`http://127.0.0.1:${target.port - 1}/api/health`, { signal: AbortSignal.timeout(5000) }); // chosen, not measured
    if (!['stored', 'owned'].includes((await health.json()).ownerInvite)) return { loaded: false, key: 'included', trouble: null };
    const { own, trouble } = await ownKey.state(db());
    return { loaded: true, key: own ? 'own' : 'included', trouble: idle ? 'not started' : trouble };
  }

  // True when the request was for one of the two addresses. How the team stands is said to a program in the same pod only.
  const keyPage = ownKey.page({ db, port: target.port, changed: anew, notice });
  function answer(req, res) {
    if (keyPage(req, res)) return true;
    if (!/^\/_stackrun\/team\/?(\?|$)/i.test(req.url)) return false;
    if (req.method !== 'GET' || req.socket.remoteAddress !== '127.0.0.1' || req.headers['x-forwarded-for'] !== undefined) {
      res.writeHead(404).end();
      return true;
    }
    stands().catch(() => ({ loaded: false, key: 'included', trouble: null })).then((state) => {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ...state, ownKey: ownKey.TAKEN }));
    });
    return true;
  }

  // Where a person goes who has come in: the open task, or the page for a key, `what` = 'key', where one is taken. They do
  // not wait for the agents: what they write before these are awake is started then.
  async function open(what) {
    known.owned = Promise.resolve(true);
    anew();
    return what === 'key' && ownKey.TAKEN ? ownKey.PATH : db().place().catch(() => '/');
  }

  return { loaded, owned, answer, open, handOver: (person) => db().handOver(person) };
};
