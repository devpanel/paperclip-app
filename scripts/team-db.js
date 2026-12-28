'use strict';
// All that a team from a folder reads and writes in Paperclip's own tables. Paperclip has no call for it, and a new version
// can change them without a word: so it stands in this one file.
// Run by itself, by start.sh before Paperclip starts, it closes what was going on when the app stopped.
const { keyFrom } = require('./enter.js');
const ownerKeys = require('./owner-key.js');

// The technical user who loads the team before its owner comes. Paperclip lets everybody make an account, and the team goes
// to whoever has this address: so nobody else can know it. It is the same after a restart, for a load that was cut off, and
// says nothing of the checksum it is made from, which seals the tickets.
const LOADER = `team-loader-${keyFrom(process.env.PAPERCLIP_OWNER_TOKEN_SHA256 || '', 'stackrun team loader v1').toString('hex', 0, 16)}@stack.invalid`;
// The company's name ends with this until its load is through.
const UNFINISHED = ' (being set up)';

const queries = (sql) => ({
  // How far the load is. With an owner or a whole company there is nothing left to load.
  async load() {
    const [now] = await sql`select u.id as loader,
      exists (select 1 from instance_user_roles where role = 'instance_admin' and user_id = u.id) as admin,
      array(select id from companies where right(name, ${UNFINISHED.length}) = ${UNFINISHED}) as half,
      exists (select 1 from companies where right(name, ${UNFINISHED.length}) <> ${UNFINISHED})
        or exists (select 1 from instance_user_roles where role = 'instance_admin' and user_id is distinct from u.id) as loaded
      from (select 1) one left join "user" u on u.email = ${LOADER}`;
    return now;
  },

  // Whether the invitation of the owner to come is there and open.
  async invited(tokenHash) {
    return (await sql`select 1 from invites where token_hash = ${tokenHash} and accepted_at is null`).length > 0;
  },

  // An invitation for the technical user: only the owner of a Paperclip can make a company in it. It is used at once: the
  // 10 minutes are chosen, not measured.
  async invite(tokenHash) {
    await sql`insert into invites (invite_type, token_hash, allowed_join_types, expires_at, invited_by_user_id)
      values ('bootstrap_ceo', ${tokenHash}, 'human', now() + interval '10 minutes', 'system')`;
  },

  // The technical user's places in the company go to this person, all in one step. The second time there are none left.
  async handOver(person) {
    await sql.begin(async (tx) => {
      const loader = tx`(select id from "user" where email = ${LOADER})`;
      await tx`update company_memberships set principal_id = ${person}, updated_at = now() where principal_type = 'user' and principal_id = ${loader}`;
      await tx`update principal_permission_grants set principal_id = ${person}, updated_at = now() where principal_type = 'user' and principal_id = ${loader}`;
      await tx`update companies set default_responsible_user_id = ${person}, updated_at = now() where default_responsible_user_id = ${loader}`;
      // An agent is set going in the name of whoever asked for it, and stays off when that is no member.
      await tx`update agents set lifecycle_operation = jsonb_set(lifecycle_operation, '{responsibleUserId}', to_jsonb(${person}::text))
        where lifecycle_operation->>'responsibleUserId' = ${loader}`;
    });
  },

  // Whose Paperclip this is, and since when.
  async owner() {
    const [owner] = await sql`select r.user_id as id, r.created_at as since from instance_user_roles r join "user" u on u.id = r.user_id
      where r.role = 'instance_admin' and u.email <> ${LOADER} order by r.created_at limit 1`;
    return owner;
  },

  // The owner, and those of the team's agents that do not work yet: `call` is what each needs, if anything, `failed`
  // says that it was tried before, and `leads` that it has nobody above it. What the owner adds is younger than their
  // role, and an agent they pause has another reason.
  async asleep() {
    const owner = await this.owner();
    if (!owner) return { agents: [] };
    const agents = await sql`select id, case when pause_reason = 'import' then 'resume' when lifecycle_operation->>'retryRequired' = 'true' then 'lifecycle/retry' end as call,
        coalesce(lifecycle_operation ?| array['retryRequired', 'verificationFailures'], false) as failed,
        reports_to is null as leads
      from agents where status = 'paused' and coalesce(pause_reason, '') in ('', 'import') and created_at < ${owner.since}`;
    return { owner: owner.id, agents };
  },

  // Tasks that wait for an agent that is awake, in which a person has written, and which nobody has ever begun.
  async wishes() {
    const tasks = await sql`select id from issues i where status = 'backlog'
      and exists (select 1 from agents where id = i.assignee_agent_id and status <> 'paused')
      and exists (select 1 from issue_comments where issue_id = i.id and author_user_id is not null and deleted_at is null)
      and not exists (select 1 from heartbeat_runs where issue_id = i.id or context_snapshot->>'issueId' = i.id::text)`;
    return tasks.map((task) => task.id);
  },

  // Tasks that wait for nothing any more. Paperclip wakes such a task when the last one it waits for is done, refuses that run
  // when the helper's has not quite ended, and may then leave the task for more than ten minutes (2026.1221.0). The 20 s
  // are chosen, not measured.
  async stuck() {
    const tasks = await sql`select id from issues i where status = 'blocked' and assignee_agent_id is not null
      and not exists (select 1 from issue_relations r join issues b on b.id = r.issue_id where r.related_issue_id = i.id and r.type = 'blocks' and b.status <> 'done')
      and (select error = 'Issue is blocked by unresolved blockers' and finished_at < now() - interval '20 seconds'
        from heartbeat_runs where context_snapshot->>'issueId' = i.id::text order by created_at desc limit 1)`;
    return tasks.map((task) => task.id);
  },

  // The page of the open task: the first that is not done, else the first of all.
  async place() {
    const [task] = await sql`select c.issue_prefix as company, i.identifier as name from issues i join companies c on c.id = i.company_id
      where i.parent_id is null order by i.status in ('done', 'cancelled'), i.created_at limit 1`;
    return task ? `/${task.company}/issues/${task.name}` : '/';
  },

  // The name of a connection that agents work on and that is not this one, the app's own.
  async ownKey(included) {
    const [own] = await sql`select c.name from agents a join tool_connections c on c.id::text = a.runtime_config->'aiConnection'->>'connectionId'
      where a.status <> 'terminated' and c.name <> ${included} limit 1`;
    return own?.name ?? null;
  },

  // How the last run ended that began after this time (ms).
  async lastRun(since) {
    const [run] = await sql`select error from heartbeat_runs where status in ('succeeded', 'failed') and started_at > ${new Date(since)} order by finished_at desc limit 1`;
    return run;
  },

  // Paperclip goes on by itself with what was open when it stopped, or waits for ever for a run that was killed. The tasks
  // go back to waiting, and the next comment starts them. conversationContinuation is Paperclip's word for a run after which
  // the agent looks for itself at what is done: without it, and with the run's lease open, the task goes on after a minute or
  // two in another folder, in which the project's work is missing.
  async tidy() {
    const [{ there }] = await sql`select to_regclass('heartbeat_runs') is not null as there`;
    if (!there) return null;
    return sql.begin(async (tx) => {
      const [{ runs, tasks }] = await tx`with cut as (
          update heartbeat_runs set status = 'cancelled', error_code = 'stack_restarted', finished_at = now(), updated_at = now(),
            result_json = coalesce(result_json, '{}') || '{"conversationContinuation": "continue_conversation_v1"}',
            error = 'The app was paused or restarted. A comment starts the task again.'
          where status in ('queued', 'running', 'scheduled_retry') returning coalesce(issue_id::text, context_snapshot->>'issueId') as task
        ), back as (
          update issues set status = 'backlog', checkout_run_id = null, execution_run_id = null, execution_agent_name_key = null, execution_locked_at = null, updated_at = now()
          where assignee_agent_id is not null and (status in ('todo', 'in_progress') or (status not in ('done', 'cancelled') and id::text in (select task from cut))) returning id
        ) select (select count(*)::int from cut) as runs, (select count(*)::int from back) as tasks`;
      await tx`update environment_leases set status = 'released', released_at = now(), updated_at = now() where released_at is null`;
      await tx`update agent_wakeup_requests set status = 'cancelled', error = 'The app was paused or restarted.', finished_at = now(), updated_at = now()
        where status in ('queued', 'claimed', 'deferred_issue_execution')`;
      await tx`update agents set status = 'idle', updated_at = now() where status = 'running'`;
      return { runs, tasks };
    });
  },

  keys: (name) => ownerKeys(sql, name),
  end: () => sql.end({ timeout: 5 }),
});

// Its connection to the shared database server is closed while there is nothing to ask. Both times are chosen, not measured.
const connect = () => queries(require('postgres')(process.env.DATABASE_URL, { max: 1, connect_timeout: 10, idle_timeout: 5 }));

async function main() {
  const db = connect();
  try {
    const closed = await db.tidy();
    if (closed) console.log(`[starter] team: closed ${closed.runs} runs that were open, ${closed.tasks} tasks wait for a comment`);
  } finally {
    await db.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.log(`[starter] team: what was open could not be closed: ${error.code || error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { LOADER, UNFINISHED, connect };
