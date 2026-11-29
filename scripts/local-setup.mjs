// One-time local setup for `npm run start:local`: a .dev.vars with local-only values, and the D1 migrations
// applied to the local database that `wrangler dev` uses. Nothing here touches Cloudflare's servers.
//
//   - .dev.vars is written only when it does not exist yet, so a real one is never replaced. It gets a random
//     KEY_PEPPER and IP_SALT made on this machine (good for local work only), and MODEL_STUB=1, so the Worker
//     answers with the scripted stub and calls no model. Put a real ANTHROPIC_API_KEY in and remove MODEL_STUB
//     to answer with Claude.
//   - The migrations run with --local, against .wrangler/state. Both .dev.vars and .wrangler/ are git-ignored.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vars = path.join(root, '.dev.vars');

if (existsSync(vars)) {
  console.log('.dev.vars is already there: kept as it is.');
} else {
  const example = readFileSync(path.join(root, '.dev.vars.example'), 'utf8');
  const local = {
    KEY_PEPPER: randomBytes(32).toString('base64url'),
    IP_SALT: randomBytes(32).toString('base64url'),
    EMAIL_PEPPER: randomBytes(32).toString('base64url'),
    MODEL_STUB: '1'
  };
  const text = example
    .split('\n')
    .map((line) => {
      const m = /^([A-Z0-9_]+)=$/.exec(line);
      return m && local[m[1]] ? `${m[1]}=${local[m[1]]}` : line;
    })
    .join('\n');
  writeFileSync(vars, `# Made by scripts/local-setup.mjs for local work only. Never use these values on a live host.\n${text}`, { flag: 'wx' });
  console.log('Wrote .dev.vars with local-only KEY_PEPPER, IP_SALT and MODEL_STUB=1 (git-ignored).');
}

const r = spawnSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'sys-prod', '--local', '--env='], {
  cwd: root,
  stdio: ['ignore', 'inherit', 'inherit']
});
if (r.status !== 0) {
  console.error('Applying the local D1 migrations failed. Nothing on Cloudflare was touched.');
  process.exit(r.status ?? 1);
}
console.log('Local D1 is ready. Starting the site and the Worker on http://127.0.0.1:8787');
