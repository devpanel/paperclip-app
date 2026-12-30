'use strict';
// The way from StackRun into the app's VS Code. DevPanel runs it at an address of its own beside the app's, behind a
// password that the app's owner was not told. A page of ours, for whoever has a ticket, holds that password in a form that
// sends itself to the editor's sign-in and goes on to the files of the tasks.
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { escaped } = require('./enter.js');
const { FILES } = require('./task-files.js');

const SCRIPT = 'document.forms[0].submit()';
// It is seen for a second, until VS Code answers: a wheel, nothing to read. The button comes after 8 s, chosen, not measured,
// for a browser in which the form does not send itself.
const page = (form) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Opening VS Code</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:1.5rem;font:18px/1.5 system-ui,sans-serif;color:#1c2430;background:#fff}
i{width:40px;height:40px;box-sizing:border-box;border:4px solid #8c959f55;border-top-color:currentColor;border-radius:50%;animation:turn .9s linear infinite}
form{margin:0;visibility:hidden;animation:late 0s 8s forwards}button{font:inherit;min-height:44px;padding:0 1.2rem}
@keyframes turn{to{transform:rotate(1turn)}}@keyframes late{to{visibility:visible}}
@media(prefers-color-scheme:dark){body{color:#e8ecf2;background:#14181f}}@media(prefers-reduced-motion:reduce){i{animation-duration:4s}}</style>
<i role="progressbar" aria-label="Opening VS Code"></i>${form}<script>${SCRIPT}</script></html>`;
const log = (line) => console.log(`[starter] editor: ${line}`);

// A file that is there is its owner's.
function set(settings, ...folder) {
  try {
    const file = path.join(...folder, 'settings.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') log(`its settings could not be written: ${error.code}`);
  }
}

// By a program of its own, because the front has no address of the database. Without an answer in 5 s the folder opens as it
// was: chosen, not measured.
function linkFiles() {
  fs.mkdirSync(FILES, { recursive: true });
  return new Promise((ok) => {
    execFile('bash', ['-c', '. scripts/env.sh; exec node scripts/task-files.js'], { timeout: 5000 }, (error, said) => {
      if (error) log(`the files by task stay as they were: ${error.killed ? 'no answer in 5 s' : said.trim() || error.code}`);
      ok();
    });
  });
}

// address: the editor's. Null for an app without an editor, or with one that asks for no password.
module.exports = ({ address }) => {
  const { CODES_ENABLE, CODES_AUTH, CODES_PORT, PASSWORD } = process.env;
  if (CODES_ENABLE !== 'yes' || CODES_AUTH !== 'yes' || !PASSWORD) return null;
  // Without a welcome page. A folder's own setting for that, workbench.startupEditor, changed nothing in 4.99.4 and 4.151.0.
  const sign = `${address}/login?folder=${encodeURIComponent(FILES)}&payload=${encodeURIComponent('[["skipWelcome","true"]]')}`;
  const policy = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${crypto.createHash('sha256').update(SCRIPT).digest('base64')}'; form-action ${address}; base-uri 'none'; frame-ancestors 'none'`;
  return {
    // Whether it runs. It is in this container: 1 s is chosen, not measured.
    answers: () => fetch(`http://127.0.0.1:${CODES_PORT}/healthz`, { method: 'HEAD', signal: AbortSignal.timeout(1000) }).then((said) => said.ok, () => false),

    // The one answer that holds the password. Whoever calls this has checked the ticket.
    async open(res) {
      // Without this VS Code distrusts the folder: it asks, or opens it with a warning and half of what it can do.
      set({ 'security.workspace.trust.enabled': false }, process.env.CODES_USER_DATA_DIR, 'User');
      // In this folder alone: no chat that asks for a sign-in, and no sight of these settings among the tasks.
      set({ 'chat.disableAIFeatures': true, 'files.exclude': { '.vscode': true } }, FILES, '.vscode');
      await linkFiles();
      res.setHeader('Content-Security-Policy', policy);
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(page(`<form method="post" action="${escaped(sign)}"><input type="hidden" name="password" value="${escaped(PASSWORD)}"><button>Open VS Code</button></form>`));
    },
  };
};
