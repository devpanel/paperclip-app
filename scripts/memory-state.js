'use strict';
// What memory.js writes to .memory.json and front.js answers from it in /api/health. Anybody can call that address, so
// only these words get out, never those of Paperclip or Hindsight.
const fs = require('fs');
const os = require('os');
const path = require('path');
const save = require('./save.js');

// In this order: the first that is true for any organization is the state.
const STATE = {
  off: 'off',
  missing: 'failing: address or token missing',
  stale: 'failing: not checked for 15 minutes',
  refused: 'failing: Paperclip refused the setup',
  plugin: 'failing: plugin not running',
  unreachable: 'failing: not reachable',
  token: 'failing: token refused',
  aiKey: 'failing: AI key refused',
  save: 'failing: last save failed',
  settingUp: 'setting up',
  waiting: 'waiting for an organization',
  on: 'on',
};
const CHECK_EVERY = 5 * 60000;

// The file is there only for an app that has, or had, a memory.
function answer(file) {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') saved = { memory: STATE.off };
  }
  const memory = Object.values(STATE).includes(saved.memory) ? saved.memory : STATE.settingUp;
  const at = saved.checkedAt || null;
  // Three checks missed, or none yet: the script is gone. What the app's own values say stays true without it. A first
  // look that is waited for from `since` on has as long.
  const last = Math.max(Date.parse(at) || 0, saved.since || 0);
  const stale = memory !== STATE.off && memory !== STATE.missing && Date.now() - last > 3 * CHECK_EVERY;
  return { memory: stale ? STATE.stale : memory, memoryCheckedAt: at };
}

// The two values as somebody typed them, read in one way everywhere: spaces and line ends around a value are not part
// of it, "off" is a word, in any letters, not an address, and an address without its https:// gets it.
function values(url, token) {
  const plain = (value) => String(value || '').trim();
  // "https:/host" and "https//host" are slips too.
  let address = plain(url).replace(/^(https?)[:/]+/i, '$1://').replace(/^\/+/, '');
  if (/^off$/i.test(address)) address = 'off';
  else if (address && !/^[a-z][a-z0-9+.-]*:\/\//i.test(address)) address = `https://${address}`;
  return { url: address, token: plain(token) };
}

// What came through the door of scripts/memory-door.js last: { url, token, door }, door being the message's own random
// value, and url "off" when the memory was taken off. In Paperclip's folder, which is kept over a pause, and beside the
// folders its agents work in.
const DOOR = '.paperclip/memory-door.json';
// The door puts this file there to have memory.js read the other one now.
const NEWS = path.join(os.tmpdir(), 'memory-news');

// The memory the app is to have. Its own settings win, "off" included.
function wanted() {
  const own = values(process.env.PAPERCLIP_MEMORY_URL, process.env.PAPERCLIP_MEMORY_TOKEN);
  if (own.url || own.token) return own;
  try { return JSON.parse(fs.readFileSync(DOOR, 'utf8')); } catch { return own; }
}

// Run by memory.sh before memory.js. A script that dies before its first write would leave no file, or an old "off",
// and both read as "there is no memory" although the app has the values.
// And by run.sh with `start`, before anything answers: what was found before a restart is not said of a memory from the
// door until it was looked at again. When it was checked last stays as it is.
function expect(file, typedUrl, typedToken, door, start) {
  const { url, token } = values(typedUrl, typedToken);
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* nothing made yet */ }
  const known = saved.memory && saved.memory !== STATE.off && saved.memory !== STATE.missing;
  const again = known && door && start;
  if (!again && (known || url === 'off' || !(url || token))) return;
  // One from the door comes to an app that is running and answers: it is said to have failed only when 15 minutes are over.
  const now = door ? { memory: STATE.settingUp, since: Date.now() } : { memory: url && token ? STATE.stale : STATE.missing, checkedAt: null };
  save(file, { orgs: {}, ...saved, ...now });
}

if (require.main === module) {
  const { url, token, door } = wanted();
  expect('.memory.json', url, token, door, process.argv[2] === 'start');
}

module.exports = { STATE, CHECK_EVERY, DOOR, NEWS, answer, values, wanted, expect };
