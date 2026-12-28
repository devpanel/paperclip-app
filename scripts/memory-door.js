'use strict';
// What StackRun can do with the memory of a running app: give it one, take it off, or ask how it stands. scripts/enter.js
// takes the message and opens it, this does what it says, and scripts/memory.js, which it wakes, does the rest.
const fs = require('fs');
const net = require('net');
const { DOOR, NEWS, STATE, answer, wanted } = require('./memory-state.js');
const save = require('./save.js');

// What a message says besides what every ticket has: a what to do, and to connect, u the address and k the token.
const text = (value) => typeof value === 'string' && value.trim() !== '';
const complete = ({ a, u, k }) => a === 'off' || a === 'state' || (a === 'connect' && text(u) && text(k));

// The address as it is kept, or null when it is more than a place and a path, or could lead to a machine beside the app
// or to the app itself. A name that only a cluster knows can look like any other: such a place has no certificate for it.
function goodAddress(typed, own) {
  let url;
  try { url = new URL(typed); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) return null;
  const address = (url.origin + url.pathname).replace(/\/+$/, '');
  // An app on somebody's own PC, for tests.
  if (new URL(own).hostname === 'localhost') return address;
  // "name." is the same place as "name".
  const host = url.hostname.replace(/\.+$/, '');
  const inside = net.isIP(host.replace(/[[\]]/g, '')) || !host.includes('.') || /\.(svc|local|internal|localhost)$/.test(host);
  const itself = [new URL(own).hostname, process.env.DP_HOSTNAME].includes(host);
  return url.protocol !== 'https:' || url.port || inside || itself ? null : address;
}

// What scripts/memory.js wrote last. `old`: about the memory before, because it has not looked since the last message.
function written(door) {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync('.memory.json', 'utf8')); } catch { /* nothing looked at yet */ }
  return { saved, old: saved.door !== door };
}

// What /api/health says, and what is for StackRun alone: the address, null without a memory from the door, and the app's
// rows in that Hindsight.
function stands({ url, door }) {
  const { saved, old } = written(door);
  const address = door && url !== 'off' ? url : null;
  return { answer: 'state', memory: old ? STATE.settingUp : answer('.memory.json').memory, address, rows: old || !address ? [] : saved.rows };
}

// Does what a good message says, and returns the answer. `own` is the app's own address.
function act({ a, n, u, k }, own) {
  const log = (line) => console.log(`[starter] memory door: ${line}`);
  const no = (answer) => {
    // Asking how it stands is no message to do something, and comes all the time.
    if (a !== 'state') log(`not done: ${answer}`);
    return { answer };
  };
  const now = wanted();
  if (!now.door && (now.url || now.token)) return no('own setting');
  if (a === 'state') return stands(now);
  const next = a === 'off' ? { url: 'off', token: '' } : { url: goodAddress(u, own), token: k.trim() };
  if (!next.url) return no('address refused');
  // The same once more, as from a second press, changes nothing. It wakes a setup that has not heard of it yet.
  const same = now.url === next.url && now.token === next.token;
  if (!same) save(DOOR, { ...next, door: n });
  if (!same || written(now.door).old) fs.writeFileSync(NEWS, '');
  if (!same) log(a === 'off' ? 'the memory is to be taken off' : 'there is a memory to connect');
  return { answer: 'taken' };
}

module.exports = { complete, act };
