'use strict';
// Work in Paperclip in a person's name, through its own calls, with a key of theirs that is gone when the work ends. `name`
// is the key's, and that of a run that was killed goes with it.
const crypto = require('crypto');

module.exports = async function actAs({ db, name, port }, person, work) {
  const { addKey, removeKeys } = db.keys(name);
  const key = `pcp_board_${crypto.randomBytes(24).toString('hex')}`;
  async function ask(method, where, body) {
    const answer = await fetch(`http://127.0.0.1:${port}/api/${where}`, {
      method,
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(60000), // chosen, not measured
    });
    const json = await answer.json().catch(() => null);
    if (!answer.ok) throw Object.assign(new Error(`${method} ${where.split('/')[0]}: Paperclip answered ${answer.status} ${json?.error ?? ''}`), { status: answer.status, json });
    return json;
  }
  await removeKeys();
  await addKey(person, crypto.createHash('sha256').update(key).digest('hex'));
  try {
    return await work(ask);
  } finally {
    await removeKeys();
  }
};
