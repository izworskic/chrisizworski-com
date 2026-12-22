'use strict';
// Public text/html composition. X-Robots-Tag on direct /api/ and preview URLs belongs to vercel.json.
const fs = require('node:fs');
const path = require('node:path');
const {createHandler} = require('../lib/tool-snapshot');

module.exports = createHandler(page =>
  fs.readFileSync(path.join(process.cwd(), 'public', page, 'index.html'), 'utf8'));
