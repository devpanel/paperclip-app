'use strict';
// Shows the websites that the team made, which are files in the folder it works in: /_site/<key>/<folder>/. The key comes
// from the owner token, so the address opens for whoever was given it, without a sign-in: the owner can pass it on. Only
// folders with an index.html are shown: a plan or notes beside them are no website.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const TYPES = { css: 'text/css', htm: 'text/html', html: 'text/html', js: 'text/javascript', json: 'application/json', mjs: 'text/javascript', svg: 'image/svg+xml', txt: 'text/plain', gif: 'image/gif', ico: 'image/x-icon', jpeg: 'image/jpeg', jpg: 'image/jpeg', mp4: 'video/mp4', pdf: 'application/pdf', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2' };
// An agent wrote the page: it runs as a site of its own, without Paperclip's session, although the address is the same.
const APART = 'sandbox allow-downloads allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-scripts';

const pathOf = (ownerToken) => `/_site/${crypto.createHmac('sha256', ownerToken).update('paperclip-app site v1').digest('hex').slice(0, 32)}/`;

function front(root, ownerToken) {
  const base = pathOf(ownerToken);

  // The file behind an address, "folder" for one that lacks its last slash, or null.
  async function find(address) {
    let name;
    try { name = decodeURIComponent(address); } catch { return null; }
    const parts = name.split('/');
    if (!parts[0] || /[\\\0]/.test(name) || parts.some((part) => part.startsWith('.'))) return null;
    try {
      const top = await fs.promises.realpath(root);
      await fs.promises.access(path.join(top, parts[0], 'index.html'));
      // A link in the folder can lead out of it.
      let file = await fs.promises.realpath(path.join(top, ...parts));
      if ((await fs.promises.stat(file)).isDirectory()) {
        if (name && !name.endsWith('/')) return 'folder';
        file = await fs.promises.realpath(path.join(file, 'index.html'));
      }
      return file.startsWith(top + path.sep) && (await fs.promises.stat(file)).isFile() ? file : null;
    } catch {
      return null;
    }
  }

  async function answer(req, res) {
    const [address, query] = req.url.split(/\?(.*)/s);
    const asks = req.method === 'GET' || req.method === 'HEAD';
    const file = asks && address.startsWith(base) ? await find(address.slice(base.length)) : null;
    if (file === 'folder') {
      res.writeHead(302, { Location: `${address.split('/').pop()}/${query ? `?${query}` : ''}`, 'Cache-Control': 'no-store' });
      return res.end();
    }
    const type = file && (TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream');
    const headers = { 'Content-Type': /^text|json|svg/.test(type || 'text') ? `${type || 'text/plain'}; charset=utf-8` : type, 'Content-Security-Policy': APART, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };
    if (!file) {
      res.writeHead(404, headers);
      return res.end('There is no page here.');
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }

  return (req, res) => {
    if (!/^\/_site(\/|\?|$)/.test(req.url)) return false;
    answer(req, res).catch(() => res.destroy());
    return true;
  };
}

module.exports = { pathOf, front };
