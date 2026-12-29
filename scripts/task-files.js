'use strict';
// A folder in which the files of each task stand under the task's number and title, and what an agent wrote outside a task
// under the agent's name. Paperclip keeps both in folders named by ids that nobody can read. It holds only links, so
// nothing is moved or copied, and what is saved there is saved in the task's own folder.
// Run by itself, by scripts/editor.js, it makes the links anew.
const fs = require('fs');
const path = require('path');

const FILES = path.resolve('.paperclip/files-by-task');
const OWN_FOLDERS = '.paperclip/instances/default/workspaces';

// A title can hold what a file name cannot, on Linux or on the computer it is downloaded to. 60 characters stay under
// Linux's 255 bytes in every script.
const named = (text) => [...text.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '-')].slice(0, 60).join('').replace(/^[. ]+|[. ]+$/g, '');

const holds = (folder, atLeast) => {
  try { return fs.readdirSync(folder).length >= atLeast; } catch { return false; }
};

// Files and folders that somebody else put there stay. Every link there is ours: one that leads to no task goes.
async function link(sql) {
  const tasks = await sql`select i.identifier, i.title, w.cwd from issues i join execution_workspaces w on w.id = i.execution_workspace_id
    where w.cwd is not null order by i.created_at`;
  const agents = await sql`select id, name from agents order by created_at`;
  const found = [
    ...tasks.filter((t) => holds(t.cwd, 0)).map((t) => [`${t.identifier} ${t.title}`, t.cwd]),
    // Paperclip makes an agent's folder at its first run, whether or not something comes into it.
    ...agents.map((a) => [a.name, path.resolve(OWN_FOLDERS, a.id)]).filter(([, folder]) => holds(folder, 1)),
  ];

  const there = fs.readdirSync(FILES, { withFileTypes: true });
  const taken = new Set(there.filter((entry) => !entry.isSymbolicLink()).map((entry) => entry.name));
  const links = new Map();
  for (const [text, folder] of found) {
    const name = named(text) || 'Agent';
    let free = name;
    for (let n = 2; taken.has(free); n += 1) free = `${name} (${n})`;
    taken.add(free);
    links.set(free, folder);
  }
  // One that is right already stays, for whoever has the folder open.
  for (const { name } of there.filter((entry) => entry.isSymbolicLink())) {
    if (links.get(name) === fs.readlinkSync(path.join(FILES, name))) links.delete(name);
    else fs.unlinkSync(path.join(FILES, name));
  }
  for (const [name, folder] of links) fs.symlinkSync(folder, path.join(FILES, name), 'dir');
}

async function main() {
  // Its two times are chosen, not measured: together they stay within the 5 s that editor.js waits.
  const sql = require('postgres')(process.env.DATABASE_URL, { max: 1, connect_timeout: 3 });
  try {
    await link(sql);
  } catch (error) {
    // Not its message, which can hold a title.
    console.log(error.code || error.name);
    process.exitCode = 1;
  }
  await sql.end({ timeout: 1 });
}

if (require.main === module) main();

module.exports = { FILES };
