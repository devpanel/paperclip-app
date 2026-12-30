'use strict';
// Loads the team that PAPERCLIP_TEAM_DIR holds as files into a Paperclip that nobody has opened yet, so that it is there
// when its owner comes. A technical user does it, who is an owner of this Paperclip for one call and gives that back. The
// agents come paused, or Paperclip would have each of them greet the AI in an app that nobody may ever open.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const actAs = require('./act-as.js');
const { NAME: INCLUDED } = require('./ai-key.js');
const site = require('./site.js');
const { LOADER, UNFINISHED, connect } = require('./team-db.js');

const { PORT, PAPERCLIP_PUBLIC_URL, PAPERCLIP_OWNER_TOKEN_SHA256, PAPERCLIP_TEAM_DIR, PAPERCLIP_TEAM_WORK, PAPERCLIP_TEAM_HOME } = process.env;
const PAPERCLIP = Number(PORT) + 1;
const db = connect();
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const log = (line) => console.log(`[starter] team: ${line}`);

// The team's files, with what only this app knows in the place of {{app}}, {{site}}, {{work}}, {{connection}} and {{grant}}.
function read(words) {
  const files = {};
  for (const entry of fs.readdirSync(PAPERCLIP_TEAM_DIR, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    files[path.relative(PAPERCLIP_TEAM_DIR, file).split(path.sep).join('/')] = fs.readFileSync(file, 'utf8').replace(/{{(\w+)}}/g, (as, word) => words[word] ?? as);
  }
  return files;
}
const heading = (text, name) => new RegExp(`^${name}: *(.+?) *$`, 'm').exec(text)?.[1];

async function signUp() {
  const answer = await fetch(`http://127.0.0.1:${PAPERCLIP}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: new URL(PAPERCLIP_PUBLIC_URL).origin },
    // Nobody ever signs in with it: what this user does later goes by a key.
    body: JSON.stringify({ name: 'StackRun', email: LOADER, password: crypto.randomBytes(24).toString('base64url') }),
    signal: AbortSignal.timeout(60000), // chosen, not measured
  });
  if (!answer.ok) throw new Error(`sign-up: Paperclip answered ${answer.status}`);
  return (await answer.json()).user.id;
}

// scripts/ai-key.js makes it as soon as it sees the company. A minute is chosen, not measured: it takes about a second.
async function connection(ask, company) {
  for (const end = Date.now() + 60000; Date.now() < end; await sleep(500)) {
    const { connections } = await ask('GET', `companies/${company}/ai-connections`);
    const found = connections.find((c) => c.name === INCLUDED);
    if (found) return found;
  }
  throw new Error("the company has no connection on the app's AI key");
}

async function load({ loader, admin, half }) {
  const about = read({})['COMPANY.md'];
  const name = heading(about, 'name');
  const me = loader ?? await signUp();
  await actAs({ db, name: 'team load', port: PAPERCLIP }, me, async (ask) => {
    if (!admin) {
      const token = crypto.randomBytes(24).toString('hex');
      await db.invite(crypto.createHash('sha256').update(token).digest('hex'));
      await ask('POST', `invites/${token}/accept`, { requestType: 'human' });
    }
    let company;
    try {
      if (half.length) {
        // Paperclip makes a company first and its maker a member of it later: a load cut off between the two may not delete it.
        await ask('PUT', `admin/users/${me}/company-access`, { companyIds: half });
        for (const id of half) await ask('DELETE', `companies/${id}`);
      }
      company = (await ask('POST', 'companies', { name: name + UNFINISHED, description: heading(about, 'description') })).id;
    } finally {
      await ask('POST', `admin/users/${me}/demote-instance-admin`, {});
    }
    const { id, grantId } = await connection(ask, company);
    const files = read({ app: PAPERCLIP_TEAM_HOME, site: new URL(site.pathOf(PAPERCLIP_OWNER_TOKEN_SHA256), PAPERCLIP_PUBLIC_URL).href, work: PAPERCLIP_TEAM_WORK, connection: id, grant: grantId });
    const { projects, warnings } = await ask('POST', `companies/${company}/imports/apply`, {
      source: { type: 'inline', files, expectedFileCount: Object.keys(files).length },
      include: { company: false, agents: true, projects: true, issues: true, skills: false },
      target: { mode: 'existing_company', companyId: company },
      collisionStrategy: 'rename',
      pauseAutomations: true,
    });
    for (const warning of warnings) log(`Paperclip warns: ${warning}`);
    // The import leaves the project's folder out.
    fs.mkdirSync(PAPERCLIP_TEAM_WORK, { recursive: true });
    await ask('POST', `projects/${projects[0].id}/workspaces`, { name: 'app', sourceType: 'local_path', cwd: PAPERCLIP_TEAM_WORK, isPrimary: true });
    // Last: with this name the team counts as whole.
    await ask('PATCH', `companies/${company}`, { name });
  });
  log(`loaded "${name}"`);
}

// Null when there is nothing to load. The invitation of the owner to come has to be stored first: owner-invite.js stores
// none while there is an admin.
async function ready() {
  for (let first = true; ; first = false) {
    try {
      const now = await db.load();
      if (now.loaded) return null;
      if (await db.invited(PAPERCLIP_OWNER_TOKEN_SHA256) && (await fetch(`http://127.0.0.1:${PAPERCLIP}/api/health`)).ok) return now;
    } catch { /* Paperclip is still starting, and at its first start has no tables yet */ }
    if (first) log('waits for Paperclip and for the invitation of its owner, which scripts/owner-link.sh stores');
    await sleep(1000); // chosen, not measured
  }
}

ready().then((now) => now && load(now)).catch((error) => {
  log(`not loaded: ${error.cause?.code || error.message}`);
  process.exitCode = 1;
}).finally(() => db.end());
