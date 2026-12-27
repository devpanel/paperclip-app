'use strict';
// What StackRun can do with the memory of a running app: give it one, take it off, or ask how it stands. scripts/enter.js
// takes the message and opens it, this does what it says, and scripts/memory.js, which it wakes, does the rest.
const fs = require('fs');
const net = require('net');
const { DOOR, NEWS, STATE, answer, wanted } = require('./memory-state.js');
const save = require('./save.js');

// What a message says besides what every ticket has: a what to do, and to connect, u the address and k the token.
const complete = ({ a, u, k }) => a === 'off' || a === 'state' || (a === 'connect' && [u, k].every((value) => typeof value === 'string' && value !== ''));

// The address as it is kept, or null when it could lead to a machine beside the app, or to the app itself.
function goodAddress(typed, own) {
  let url;
  try { url = new URL(typed); } catch { return null; }
  const address = url.href.replace(/\/+$/, '');
  // An app on somebody's own PC, for tests.
  if (new URL(own).hostname === 'localhost') return address;
  // "name." is the same place as "name".
  const host = url.hostname.replace(/\.+$/, '');
  const inside = net.isIP(host.replace(/[[\]]/g, '')) || !host.includes('.') || /\.(svc|local|internal)$/.test(host);
  const itself = [new URL(own).hostname, process.env.DP_HOSTNAME].includes(host);
  return url.protocol !== 'https:' || url.port || inside || itself ? null : address;
}

// What /api/health says, and what is for StackRun alone: the address, null without a memory from the door, and the app's
// rows in that Hindsight. Until scripts/memory.js has looked since the last message, what it wrote is about the memory
// before.
function stands({ url, door }) {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync('.memory.json', 'utf8')); } catch { /* nothing looked at yet */ }
  const old = saved.door !== door;
  const address = door && url !== 'off' ? url : null;
  return { answer: 'state', memory: old ? STATE.settingUp : answer('.memory.json').memory, address, rows: old || !address ? [] : saved.rows };
}

// Does what a good message says, and returns the answer. `own` is the app's own address.
function act({ a, n, u, k }, own) {
  const now = wanted();
  if (!now.door && (now.url || now.token)) return { answer: 'own setting' };
  if (a === 'state') return stands(now);
  const next = a === 'off' ? { url: 'off', token: '' } : { url: goodAddress(u, own), token: k };
  if (!next.url) return { answer: 'address refused' };
  // The same once more, as from a second press, changes nothing.
  if (now.url !== next.url || now.token !== next.token) {
    save(DOOR, { ...next, door: n });
    fs.writeFileSync(NEWS, '');
    console.log(`[starter] memory door: ${a === 'off' ? 'the memory is to be taken off' : 'there is a memory to connect'}`);
  }
  return { answer: 'taken' };
}

module.exports = { complete, act };
