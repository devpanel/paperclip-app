'use strict';
// Keeps something in a file that only the app's own user can read. Written whole beside it and renamed over it, so that
// no half a file is ever read.
const fs = require('fs');
const path = require('path');

module.exports = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.new`, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(`${file}.new`, file);
};
